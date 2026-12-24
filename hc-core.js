// AI 발열 설계자 — 발열 도시락(발열팩) 시뮬레이터와 AI 모델(다중 출력 회귀·조건 찾기) (브라우저·Node 공용)
(function (root) {
  // ---------- 모듈(제안서 색) ----------
  const MODULES = {
    A: { name: '직접탐구', color: '#3D8B6E', light: '#E6F2EC' },
    B: { name: 'AI 학습 실험', color: '#4F3D8F', light: '#ECE9F6' },
    C: { name: '분석·검증', color: '#E39B2E', light: '#FCF1DE' },
    D: { name: '공공데이터', color: '#3567A8', light: '#E5EDF7' },
    E: { name: '진단평가', color: '#2E6DB4', light: '#E3EDF8' },
    F: { name: '형성평가', color: '#1F2D4D', light: '#E4E7EE' }
  };
  // 개발 우선순위 문서(1순위 AI 발열 설계자)의 차시 구성 그대로
  // 5차시 구성은 그대로 두고, 학생에게는 '미션'으로 보여 준다(라면 미션 하나로 이어지는 이야기)
  const STEPS = [
    { id: 'e',  mods: ['E'],      no: 1, period: '1차시', title: '흡열과 발열, 내 생각은?', emoji: '🤔', concept: '사전 개념 확인',
      goal: '발열팩에 물을 부으면 왜 뜨거워지는지 지금 내 생각을 적습니다.', next: '내 생각은 미션 5에서 다시 확인합니다.' },
    { id: 'a',  mods: ['A'],      no: 2, period: '1차시',      title: '직접 실험하고 온도 측정하기', emoji: '🌡️', concept: '변인과 측정',
      goal: '발열팩 1개로 데울 물의 양을 바꾸어 그 물의 온도가 어떻게 변하는지 측정합니다.', next: '측정한 값은 미션 3에서 AI를 가르치는 데이터가 됩니다.' },
    { id: 'b',  mods: ['B'],      no: 3, period: '2차시',      title: 'AI에게 최고 온도와 유지 시간 예측시키기', emoji: '🤖', concept: '다중 출력 회귀(두 값을 한꺼번에 예측)',
      goal: '우리 반 실험 데이터로 AI를 학습시켜 최고 온도와 유지 시간을 예측하게 합니다.', next: '학습한 AI는 미션 4에서 목표에 맞는 조건을 찾는 데 씁니다.' },
    { id: 'bc', mods: ['B', 'C'], no: 4, period: '3차시',      title: 'AI로 목표에 맞는 발열팩과 물의 양 찾기', emoji: '🍜', concept: '목표로 조건 찾기',
      goal: 'AI가 추천한 조건으로 실험해 정말 목표 온도를 유지하는지 확인합니다.', next: '찾은 조건은 미션 6의 발열 도시락 설계에 씁니다.' },
    { id: 'c',  mods: ['C'],      no: 5, period: '4차시',      title: '두 AI의 예측과 실제 결과 비교하기', emoji: '⚖️', concept: '데이터 편향, 배우지 않은 조건의 예측',
      goal: '다른 데이터를 배운 두 AI의 예측을 비교하고 AI가 틀리는 까닭을 설명합니다.', next: '알게 된 AI의 한계를 미션 6 보고서에 씁니다.' },
    { id: 'f',  mods: ['F'],      no: 6, period: '5차시',      title: '나만의 발열 도시락 설계하기', emoji: '🍱', concept: 'AI 결과 해석과 한계',
      goal: '찾은 발열팩 질량과 물의 양, 근거, 안전 수칙을 담아 발열 도시락 설계 보고서를 씁니다.', next: '' }
  ];
  const STEP_IDS = STEPS.map(s => s.id);

  // 조리 목표(교사가 수업마다 고름). 수치는 수업용 예시이며 출처 확인 후 바꿔 쓴다.
  const GOALS = {
    ramen: { id: 'ramen', label: '라면 익히기', thr: 80, minHold: 5, maxT: null, text: '80 ℃ 이상 5분', emoji: '🍜', ask: '라면을 익히려면', story: '불 없이 데운 물로 라면을 익히려면 물이 80 ℃ 이상인 채로 5분이 지나야 합니다(수업용 기준).' },
    egg:   { id: 'egg',   label: '반숙란 익히기', thr: 70, minHold: 10, maxT: 85, text: '70 ℃ 이상 10분, 최고 85 ℃ 이하(완숙 방지)', emoji: '🥚', ask: '반숙란을 익히려면', story: '반숙란을 만들려면 70 ℃ 이상을 10분 동안 유지하되 85 ℃를 넘으면 안 됩니다.' },
    warm:  { id: 'warm',  label: '도시락 데우기', thr: 60, minHold: 10, maxT: null, text: '60 ℃ 이상 10분', emoji: '🍱', ask: '도시락을 데우려면', story: '도시락을 데우려면 60 ℃ 이상을 10분 동안 유지해야 합니다.' }
  };

  // ---------- 발열 시뮬레이터(발열 도시락 용기) ----------
  // 바깥 용기: 발열팩 1개를 놓고 포장에 적힌 권장 양의 물을 붓는다.
  //   알려진 제품: 20 g 발열팩 → 물 40 g, 80 g 발열팩 → 물 250 g. 그 사이·바깥은 이 두 점을 잇는 직선으로 어림한다.
  //   → 반응열로 바깥 물이 데워지고 100 ℃에서 끓는다.
  // 안쪽 스테인리스 용기: 음식 대신 '데울 물'을 담는다 → 용기 벽을 통해 열을 받는다(이 물의 온도를 잰다).
  // m = 발열팩 질량(g, 제품마다 다름), w = 데울 물의 질량(g).
  // 2026-12-24 실측(80 g 발열팩 + 물 250 g, 데울 물 100 g, 60 → 84.6 ℃를 5분 30초)에 맞춤: 60 ℃ 이후 구간 평균 오차 약 1.9 ℃.
  // 60 ℃까지 오르는 시간과 최고점 이후는 아직 실측이 없어 어림값이다.
  const P = { Q80: 250000, k: 0.1, ref: 80, PRODUCTS: [[20, 40], [80, 250]], cs: 0.9, box: 150, cin: 110, UA: 130, lossB: 60, lossI: 12, L: 2260, cw: 4.18, T0: 20, Tair: 20 };
  // 발열팩 질량(g) → 포장 권장 물(g)
  const actWater = (g) => { const [[g1, w1], [g2, w2]] = P.PRODUCTS; return Math.max(10, w1 + (w2 - w1) * (g - g1) / (g2 - g1)); };
  const VAR = { m: { name: '발열팩 질량', unit: 'g', min: 20, max: 120, step: 5 }, w: { name: '데울 물의 질량', unit: 'g', min: 50, max: 600, step: 10 } };
  function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

  function simulate(packG, water, opt = {}) {
    const dt = 0.02, tEnd = opt.tEnd ?? 30, out = [];
    const r = opt.seed != null ? rng(opt.seed) : null;
    const rate = P.k * (r ? 0.85 + 0.3 * r() : 1);           // 발열팩마다 반응 빠르기 차이
    const n = Math.max(0, packG) / P.ref, sq = Math.sqrt(Math.max(0.3, n));   // 80 g 발열팩 몇 개 몫인지
    let Tb = P.T0, Ti = P.T0, wb = actWater(Math.max(0, packG)), rel = 0, t = 0, step = 0;
    const every = Math.round(0.5 / dt);
    while (t <= tEnd + 1e-9) {
      if (step % every === 0) {
        const noise = r ? (r() + r() + r() - 1.5) * 0.5 : 0;
        out.push({ t: +t.toFixed(2), T: +(Ti + noise).toFixed(1) });
      }
      const dq = (P.Q80 * n - rel) * (1 - Math.exp(-rate * dt)); rel += dq;   // 이번 동안 나온 반응열
      const x = P.UA * sq * (Tb - Ti) * dt;                                 // 바깥 물 → 안쪽 물로 전달되는 열
      const Cb = wb * P.cw + packG * P.cs + P.box;
      let Tbn = Tb + (dq - x - P.lossB * sq * (Tb - P.Tair) * dt) / Cb;
      if (Tbn > 100) { const ex = (Tbn - 100) * Cb; wb -= Math.min(wb, ex / P.L); Tbn = 100; }   // 100 ℃에서 끓어 수증기로
      Ti += (x - P.lossI * (Ti - P.Tair) * dt) / (water * P.cw + P.cin);
      Tb = Tbn; t += dt; step++;
    }
    return out;
  }
  function summarize(series, thr) {
    let tmax = -1e9, hold = 0;
    for (let i = 0; i < series.length; i++) {
      tmax = Math.max(tmax, series[i].T);
      if (series[i].T >= thr && i > 0) hold += series[i].t - series[i - 1].t;
    }
    return { tmax: +tmax.toFixed(1), hold: +hold.toFixed(1) };
  }
  // 학생이 붙여 넣은 온도 목록(30초 간격) → 시계열
  function parseSeries(text, interval = 0.5) {
    // 빈칸(끝에 남은 쉼표 등)은 0 ℃로 읽지 않고 뺀다
    const nums = String(text).split(/[\s,;\t]+/).filter(x => x !== '').map(Number).filter(Number.isFinite);
    return nums.slice(0, 120).map((T, i) => ({ t: +(i * interval).toFixed(2), T }));
  }

  // ---------- 센서 CSV 읽기 ----------
  // PASCO SPARKvue, Vernier Graphical Analysis, 학교 MBL 프로그램, 엑셀에서 내보낸 CSV를 받아
  // [시간, 온도] 열을 찾고 0.5분 간격 기록으로 바꾼다.
  function splitLine(line, d) {
    const out = []; let cur = '', q = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (c === '"') { if (q && line[i + 1] === '"') { cur += '"'; i++; } else q = !q; }
      else if (c === d && !q) { out.push(cur); cur = ''; }
      else cur += c;
    }
    out.push(cur);
    return out.map(s => s.trim());
  }
  function cellNum(s, decComma) {
    s = String(s ?? '').trim();
    if (!s) return NaN;
    const hms = s.match(/^(\d{1,2}):(\d{2})(?::(\d{2}(?:[.,]\d+)?))?$/);   // 00:01:30, 01:30 → 초
    if (hms) return hms[3] !== undefined ? (+hms[1]) * 3600 + (+hms[2]) * 60 + parseFloat(hms[3].replace(',', '.')) : (+hms[1]) * 60 + (+hms[2]);
    if (decComma) s = s.replace(',', '.');
    s = s.replace(/[^\d.eE+\-]/g, m => (m === ' ' ? '' : m));
    return /^[+\-]?(\d+\.?\d*|\.\d+)([eE][+\-]?\d+)?$/.test(s) ? Number(s) : NaN;
  }
  function parseTable(text) {
    const lines = String(text).replace(/^﻿/, '').split(/\r\n|\r|\n/).filter(l => l.trim());
    if (!lines.length) return { headers: [], rows: [], nCols: 0 };
    const sample = lines.slice(0, 40);
    let best = ',', bestScore = -1;
    for (const d of [',', ';', '\t']) {                     // 줄마다 칸 수가 가장 고르게 나오는 구분자
      const counts = sample.map(l => splitLine(l, d).length).filter(n => n > 1);
      if (!counts.length) continue;
      const mode = counts.sort((a, b) => counts.filter(x => x === a).length - counts.filter(x => x === b).length).pop();
      const score = counts.filter(n => n === mode).length * Math.min(mode, 6);
      if (score > bestScore) { best = d; bestScore = score; }
    }
    const decComma = best === ';' || best === '\t';
    const cells = lines.map(l => splitLine(l, best));
    const isData = (r) => r.filter(c => Number.isFinite(cellNum(c, decComma))).length >= 2;
    const first = cells.findIndex(isData);
    if (first < 0) return { headers: [], rows: [], nCols: 0, delimiter: best };
    const nCols = Math.max(...cells.slice(first, first + 30).map(r => r.length));
    let headers = [];
    for (let i = first - 1; i >= 0; i--) { if (!isData(cells[i]) && cells[i].length >= 2) { headers = cells[i]; break; } }
    headers = Array.from({ length: nCols }, (_, i) => headers[i] || `${i + 1}열`);
    const rows = cells.slice(first).filter(isData).map(r => Array.from({ length: nCols }, (_, i) => cellNum(r[i], decComma)));
    return { headers, rows, nCols, delimiter: best };
  }
  // 시간 단위 → 분으로 바꾸는 배수
  const TIME_UNITS = { s: 1 / 60, min: 1, ms: 1 / 60000, h: 60 };
  function guessColumns(tab) {
    const { headers, rows, nCols } = tab;
    const col = (i) => rows.map(r => r[i]).filter(Number.isFinite);
    const rising = (v) => v.length > 3 && v.every((x, k) => k === 0 || x >= v[k - 1]);
    const idx = (h) => /^(no\.?|번호|순번|index|#|row|data ?point|점)$/i.test(String(h).trim());
    let t = headers.findIndex((h, i) => /시간|시각|time|^t\b|\(s\)|초|elapsed|경과/i.test(h) && rising(col(i)));
    if (t < 0) t = [...Array(nCols).keys()].find(i => !idx(headers[i]) && rising(col(i)) && new Set(col(i)).size > 3) ?? 0;
    let T = headers.findIndex((h, i) => i !== t && /온도|temp|℃|°c|°\s*c|\(c\)|deg/i.test(h));
    if (T < 0) T = [...Array(nCols).keys()].find(i => i !== t && col(i).length > 3 && col(i).every(x => x > -20 && x < 150)) ?? (t === 0 ? 1 : 0);
    const h = String(headers[t] || '');
    let unit = /\bms\b|밀리/i.test(h) ? 'ms' : /min|분/i.test(h) ? 'min' : /\bh\b|hour/i.test(h) ? 'h' : /\bs\b|\(s\)|sec|초/i.test(h) ? 's' : null;
    if (!unit) {                                            // 단위 표시가 없으면 간격과 길이로 짐작
      const v = col(t), span = v[v.length - 1] - v[0], step = span / Math.max(1, v.length - 1);
      unit = span <= 120 && step <= 1.01 ? 'min' : 's';
    }
    return { t, T, unit };
  }
  // 물을 부은 시각 찾기: 처음 온도보다 1.5 ℃ 넘게 오르기 직전
  function detectStart(pts) {
    if (pts.length < 3) return 0;
    const base = Math.min(...pts.slice(0, Math.max(2, Math.min(5, pts.length))).map(p => p.T));
    const k = pts.findIndex(p => p.T > base + 1.5);
    return k > 0 ? pts[k - 1].t : pts[0].t;
  }
  // 표 → 0.5분 간격 [{t(분), T(℃)}] (0~maxMin분, 기록이 있는 구간만, 사이는 직선 보간)
  function tableToSeries(tab, opt = {}) {
    const { t: tc, T: Tc } = opt.cols || guessColumns(tab);
    const unit = opt.unit || (opt.cols && opt.cols.unit) || guessColumns(tab).unit;
    const f = TIME_UNITS[unit] || 1 / 60, maxMin = opt.maxMin ?? 30, step = opt.step ?? 0.5;
    let pts = tab.rows.map(r => ({ t: r[tc] * f, T: r[Tc] })).filter(p => Number.isFinite(p.t) && Number.isFinite(p.T)).sort((a, b) => a.t - b.t);
    const warn = [];
    if (pts.length < 4) return { series: [], start: 0, warn: ['시간과 온도가 함께 있는 줄이 4줄보다 적습니다.'], raw: pts.length };
    const start = opt.start ?? (opt.autoStart === false ? pts[0].t : detectStart(pts));
    pts = pts.map(p => ({ t: p.t - start, T: p.T })).filter(p => p.t >= -1e-9);
    const series = [];
    for (let x = 0, j = 0; x <= maxMin + 1e-9 && pts.length > 1; x = +(x + step).toFixed(4)) {
      while (j < pts.length - 2 && pts[j + 1].t < x) j++;
      const a = pts[j], b = pts[j + 1];
      if (x < a.t - 1e-9 || x > pts[pts.length - 1].t + 1e-9) { if (x > pts[pts.length - 1].t) break; continue; }
      const T = b.t === a.t ? a.T : a.T + (b.T - a.T) * (x - a.t) / (b.t - a.t);
      series.push({ t: +x.toFixed(2), T: +T.toFixed(1) });
    }
    const dur = pts.length ? pts[pts.length - 1].t : 0, Ts = series.map(p => p.T);
    const rise = Ts.length ? Math.max(...Ts) - Ts[0] : 0;
    if (dur > 120) warn.push(`기록 길이가 ${Math.round(dur)}분으로 계산되었습니다. 시간 단위(초·분)를 잘못 고르지 않았는지 확인합니다.`);
    if (dur < 10) warn.push(`물을 부은 뒤 기록이 ${dur.toFixed(1)}분뿐입니다. 유지 시간을 재려면 15분 이상, 되도록 30분을 기록합니다.`);
    if (Ts.length && rise < 10) warn.push('온도가 10 ℃도 오르지 않았습니다. 발열팩에 설명서만큼 물을 부었는지, 센서 끝이 데울 물에 잠겼는지 확인합니다.');
    if (Ts.some(T => T > 105)) warn.push('105 ℃를 넘는 값이 있습니다. 센서 끝이 반응 중인 덩어리 속이나 컵 바닥에 박혔을 수 있습니다.');
    const gaps = pts.slice(1).map((p, i) => p.t - pts[i].t);
    if (gaps.some(g => g > 3)) warn.push('3분 넘게 기록이 끊긴 구간이 있습니다. 그 구간은 앞뒤 값을 이어서 채웠습니다.');
    return { series, start, warn, raw: pts.length, duration: dur };
  }

  // ---------- 다중 출력 회귀 ----------
  // 입력: 발열팩 질량 m, 데울 물의 질량 w → 출력 2개: 최고 온도, 목표 온도 이상 유지 시간
  function feats(m, w, deg) {
    const a = m / 80, b = w / 300;                       // 단위를 비슷하게 맞춤
    if (deg === 1) return [1, a, b];                      // 평면(1차)
    if (deg === 2) return [1, a, b, a * a, a * b, b * b]; // 곡면(2차)
    return [1, a, b, a * a, a * b, b * b, a * a * a, a * a * b, a * b * b, b * b * b]; // 곡면(3차)
  }
  function solve(A, y) {                                  // 가우스 소거
    const n = A.length, M = A.map((r, i) => [...r, y[i]]);
    for (let i = 0; i < n; i++) {
      let p = i; for (let j = i + 1; j < n; j++) if (Math.abs(M[j][i]) > Math.abs(M[p][i])) p = j;
      [M[i], M[p]] = [M[p], M[i]];
      const d = M[i][i] || 1e-12;
      for (let j = i; j <= n; j++) M[i][j] /= d;
      for (let k = 0; k < n; k++) if (k !== i) { const f = M[k][i]; for (let j = i; j <= n; j++) M[k][j] -= f * M[i][j]; }
    }
    return M.map(r => r[n]);
  }
  function fit(rows, deg = 2, lambda = 0.01) {            // rows: {m, w, tmax, hold}
    const X = rows.map(r => feats(r.m, r.w, deg)), p = X[0].length;
    const XtX = Array.from({ length: p }, (_, i) => Array.from({ length: p }, (_, j) => X.reduce((s, x) => s + x[i] * x[j], 0) + (i === j && i > 0 ? lambda : 0)));
    const wt = (key) => solve(XtX, Array.from({ length: p }, (_, i) => X.reduce((s, x, k) => s + x[i] * rows[k][key], 0)));
    return { deg, wTmax: wt('tmax'), wHold: wt('hold'), n: rows.length,
      lo: { m: Math.min(...rows.map(r => r.m)), w: Math.min(...rows.map(r => r.w)) },
      hi: { m: Math.max(...rows.map(r => r.m)), w: Math.max(...rows.map(r => r.w)) } };
  }
  // thr를 주면 최고 온도가 목표 온도보다 낮을 때 유지 시간을 0분으로 맞춘다(두 출력이 서로 어긋나지 않게)
  function predict(model, m, w, thr) {
    const x = feats(m, w, model.deg), dot = (wv) => wv.reduce((s, v, i) => s + v * x[i], 0);
    const tmax = dot(model.wTmax);
    let hold = Math.max(0, dot(model.wHold));
    if (thr != null && tmax < thr) hold = 0;
    return { tmax, hold };
  }
  function mae(model, rows) {
    if (!rows.length) return { tmax: null, hold: null };
    let a = 0, b = 0;
    rows.forEach(r => { const p = predict(model, r.m, r.w); a += Math.abs(p.tmax - r.tmax); b += Math.abs(p.hold - r.hold); });
    return { tmax: a / rows.length, hold: b / rows.length };
  }

  // ---------- 역설계: 목표 조건을 만족하는 배합비 찾기 ----------
  const GRID = { m0: 20, m1: 120, dm: 5, w0: 50, w1: 600, dw: 10 };
  // 학습 자료가 주변에 있는 조건에서만 추천한다(학습 범위 밖 예측 금지).
  function nearData(rows, m, w, rad = 0.2, need = 2) {   // 발열팩 약 18 g, 데울 물 약 100 g 안쪽에 실험이 2개 이상
    let c = 0;
    for (const r of rows) if (Math.hypot((r.m - m) / 100, (r.w - w) / 500) < rad && ++c >= need) return true;
    return false;
  }
  function inverse(model, goal, rows, count = 3) {
    const cand = [];
    for (let m = GRID.m0; m <= GRID.m1; m += GRID.dm) for (let w = GRID.w0; w <= GRID.w1; w += GRID.dw) {
      if (rows && !nearData(rows, m, w)) continue;
      const p = predict(model, m, w, goal.thr);
      const okHold = p.hold >= goal.minHold + 0.5 && p.tmax >= goal.thr + 2, okMax = goal.maxT == null || p.tmax <= goal.maxT - 1;
      if (okHold && okMax) cand.push({ m, w, ...p, margin: Math.min(p.hold - goal.minHold, goal.maxT == null ? 99 : goal.maxT - p.tmax) });
    }
    // 1순위: 가장 가벼운 발열팩으로 물을 가장 많이 데우는 조건, 나머지: 목표까지 여유가 큰 조건
    cand.sort((x, y) => x.m - y.m || y.w - x.w);
    const out = [];
    if (cand[0]) out.push({ ...cand[0], why: '가장 가벼운 발열팩' });
    cand.slice().sort((x, y) => y.margin - x.margin).forEach(c => {
      if (out.length < count && !out.some(o => Math.abs(o.m - c.m) < 15 && Math.abs(o.w - c.w) < 80)) out.push({ ...c, why: '목표까지 여유가 큼' });
    });
    return out;
  }
  function ok(goal, s) { return s.hold >= goal.minHold && (goal.maxT == null || s.tmax <= goal.maxT); }

  // 가상 실험으로 학습 자료 보태기(무작위 조건, 잡음 포함)
  function simRows(n, goal, seed = 7, filter = null) {
    const r = rng(seed), rows = [];
    let tries = 0;
    while (rows.length < n && tries < n * 50) {
      tries++;
      const m = Math.round((20 + r() * 100) / 5) * 5, w = Math.round((50 + r() * 550) / 10) * 10;
      if (filter && !filter(m, w)) continue;
      const s = summarize(simulate(m, w, { seed: Math.floor(r() * 1e9) }), goal.thr);
      rows.push({ m, w, ...s, source: 'sim' });
    }
    return rows;
  }

  root.HC = { MODULES, STEPS, STEP_IDS, GOALS, P, VAR, actWater, simulate, summarize, parseSeries, parseTable, guessColumns, tableToSeries, detectStart, TIME_UNITS, fit, predict, mae, inverse, nearData, ok, simRows, GRID };
})(typeof window !== 'undefined' ? window : globalThis);
