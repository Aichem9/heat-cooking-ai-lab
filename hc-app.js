// AI 발열 설계자 — 학생 화면
(function () {
  const H = window.HC, $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const f1 = (v) => (v == null || !Number.isFinite(v) ? '-' : (Math.round(v * 10) / 10).toFixed(1));

  // pc-online처럼 hc-online.js가 채우는 연결점
  const App = window.HCApp = {
    api: async () => { throw new Error('수업 코드로 들어와야 합니다.'); },
    steps: H.STEP_IDS.slice(), goal: 'ramen', progress: {}, runs: [],
    onStepChange: () => {}
  };
  const goal = () => H.GOALS[App.goal] || H.GOALS.ramen;

  // ================= 공용 그래프 =================
  function setupCanvas(cv) {
    const dpr = window.devicePixelRatio || 1;
    if (!cv.dataset.h) cv.dataset.h = cv.getAttribute('height') || '300';
    const h = Number(cv.dataset.h), w = cv.clientWidth || cv.parentElement.clientWidth || 600;
    if (cv._w !== w || cv._dpr !== dpr) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); cv.style.height = h + 'px'; cv._w = w; cv._dpr = dpr; }
    const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w, h };
  }
  function chart(cv, o) {
    const { ctx, w, h } = setupCanvas(cv);
    const L = 46, R = 12, B = 32;
    // 범례는 그래프 위 여백에 놓고, 폭이 모자라면 줄을 바꾼다(그래프 안 글자와 겹치지 않게)
    ctx.font = '11px Pretendard,sans-serif';
    const lrows = [];
    (o.legend || []).forEach(g => {
      const wd = 16 + ctx.measureText(g.label).width, row = lrows[lrows.length - 1];
      if (row && row.x + wd <= w - R) { row.items.push({ g, x: row.x }); row.x += wd + 14; }
      else lrows.push({ items: [{ g, x: L }], x: L + wd + 14 });
    });
    const T = lrows.length ? 8 + lrows.length * 15 : 12;
    const X = (x) => L + (x - o.xMin) / (o.xMax - o.xMin) * (w - L - R);
    const Y = (y) => T + (o.yMax - y) / (o.yMax - o.yMin) * (h - T - B);
    ctx.clearRect(0, 0, w, h); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
    (o.bands || []).forEach(b => { ctx.fillStyle = b.color; ctx.fillRect(L, Y(b.y1), w - L - R, Y(b.y0) - Y(b.y1)); if (b.label) { ctx.fillStyle = b.text || '#9a3412'; ctx.font = 'bold 10px Pretendard,sans-serif'; ctx.textAlign = 'right'; ctx.fillText(b.label, w - R - 4, Y(b.y1) + 12); } });
    (o.xbands || []).forEach(b => { ctx.fillStyle = b.color; ctx.fillRect(X(b.x0), T, X(b.x1) - X(b.x0), h - T - B); if (b.label) { ctx.fillStyle = b.text || '#334155'; ctx.font = 'bold 10px Pretendard,sans-serif'; ctx.textAlign = 'left'; ctx.fillText(b.label, X(b.x0) + 4, T + 12); } });
    ctx.strokeStyle = '#e5e7eb'; ctx.fillStyle = '#64748b'; ctx.font = '10px ui-monospace,monospace'; ctx.lineWidth = 1;
    const step = (a, b, n) => { const raw = (b - a) / n, m = Math.pow(10, Math.floor(Math.log10(raw))); return [1, 2, 5, 10].map(k => k * m).find(k => k >= raw); };
    const ys = step(o.yMin, o.yMax, 6), xs = step(o.xMin, o.xMax, 8);
    for (let y = Math.ceil(o.yMin / ys) * ys; y <= o.yMax + 1e-9; y += ys) { ctx.beginPath(); ctx.moveTo(L, Y(y)); ctx.lineTo(w - R, Y(y)); ctx.stroke(); ctx.textAlign = 'right'; ctx.fillText(String(+y.toFixed(2)), L - 5, Y(y) + 3); }
    for (let x = Math.ceil(o.xMin / xs) * xs; x <= o.xMax + 1e-9; x += xs) { ctx.beginPath(); ctx.moveTo(X(x), T); ctx.lineTo(X(x), h - B); ctx.stroke(); ctx.textAlign = 'center'; ctx.fillText(String(+x.toFixed(2)), X(x), h - B + 13); }
    ctx.fillStyle = '#475569'; ctx.font = 'bold 10px Pretendard,sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(o.xLabel || '', (L + w - R) / 2, h - 3);
    ctx.save(); ctx.translate(11, (T + h - B) / 2); ctx.rotate(-Math.PI / 2); ctx.fillText(o.yLabel || '', 0, 0); ctx.restore();
    (o.hlines || []).forEach(v => { ctx.strokeStyle = v.color; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.moveTo(L, Y(v.y)); ctx.lineTo(w - R, Y(v.y)); ctx.stroke(); ctx.setLineDash([]); if (v.label) { ctx.fillStyle = v.color; ctx.textAlign = 'right'; ctx.fillText(v.label, w - R - 4, Y(v.y) - 4); } });
    ctx.save(); ctx.beginPath(); ctx.rect(L, T, w - L - R, h - T - B); ctx.clip();
    (o.series || []).forEach(s => {
      if (s.type === 'line') { ctx.strokeStyle = s.color; ctx.lineWidth = s.width || 2; ctx.setLineDash(s.dash || []); ctx.beginPath(); s.pts.forEach((p, i) => (i ? ctx.lineTo(X(p.x), Y(p.y)) : ctx.moveTo(X(p.x), Y(p.y)))); ctx.stroke(); ctx.setLineDash([]); }
      else { ctx.fillStyle = s.color; s.pts.forEach(p => { ctx.beginPath(); ctx.arc(X(p.x), Y(p.y), s.r || 3, 0, 7); ctx.fill(); }); }
    });
    ctx.restore();
    ctx.font = '11px Pretendard,sans-serif'; ctx.textAlign = 'left';
    lrows.forEach((row, i) => row.items.forEach(({ g, x }) => { const y = 6 + i * 15; ctx.strokeStyle = g.color; ctx.lineWidth = 2.5; ctx.setLineDash(g.dash || []); ctx.beginPath(); ctx.moveTo(x, y + 6.5); ctx.lineTo(x + 13, y + 6.5); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = '#334155'; ctx.fillText(g.label, x + 16, y + 10); }));
  }

  // ================= 단계 이동 =================
  const STEP = Object.fromEntries(H.STEPS.map(s => [s.id, s]));
  let cur = null;
  const chips = (mods) => mods.map(m => `<span class="mchip" style="background:${H.MODULES[m].color}">${m}</span>`).join('<span class="text-slate-400 text-xs">→</span>');
  function legend() {}
  const COLOR = (s) => H.MODULES[s.mods[s.mods.length - 1]].color;
  function renderNav() {
    const steps = App.steps;
    $('steps-empty').classList.toggle('hidden', steps.length > 0);
    $('steps-nav').innerHTML = steps.map(id => {
      const s = STEP[id], st = App.progress[id];
      const badge = st === 'done' ? '<span class="text-[10px] font-bold text-emerald-700">✓ 완료</span>' : st === 'started' ? '<span class="text-[10px] font-bold text-amber-700">진행 중</span>' : '<span class="text-[10px] text-slate-400">시작 전</span>';
      return `<button data-go="${id}" class="step-btn ${cur === id ? 'on' : ''} text-left bg-white rounded-xl border border-[#e2ddd2] p-2.5" style="--c:${COLOR(s)}">
        <div class="flex items-center gap-1">${chips(s.mods)}<span class="text-[11px] font-extrabold ml-0.5" style="color:${COLOR(s)}">미션 ${s.no}</span><span class="text-[10px] text-slate-400">${s.period}</span><span class="ml-auto">${badge}</span></div>
        <div class="text-sm font-bold leading-snug mt-1">${s.emoji} ${s.title}</div></button>`;
    }).join('');
    $('steps-nav').querySelectorAll('[data-go]').forEach(b => b.onclick = () => go(b.dataset.go));
    const g = goal();
    $('goal-label').textContent = g.label; $('goal-text').textContent = g.text;
    $('goal-ask').textContent = g.ask; $('goal-story').textContent = g.story; $('goal-emoji').textContent = g.emoji;
    App.pdfRefresh?.();
    App.onNav?.(cur);   // 단계별 배경 음악
  }
  function go(id) {
    if (!App.steps.includes(id)) return;
    cur = id;
    document.querySelectorAll('[data-step]').forEach(s => s.classList.toggle('hidden', s.dataset.step !== id));
    const sec = document.querySelector(`[data-step="${id}"]`), s = STEP[id];
    sec.querySelector('[data-head-meta]').innerHTML = `<div class="text-xs font-bold opacity-90 flex flex-wrap items-center gap-1">미션 ${s.no} · ${s.period} · 모듈 ${s.mods.map(m => `<span class="mchip" style="background:rgba(255,255,255,.22);border:1px solid rgba(255,255,255,.5)">${m}</span> ${H.MODULES[m].name}`).join(' → ')} · AI 개념: ${s.concept}</div><h2 class="text-lg md:text-xl font-extrabold">${s.emoji} ${s.title}</h2><p class="text-sm mt-1 opacity-95">🎯 ${s.goal}</p>${s.next ? `<p class="text-xs mt-0.5 opacity-80">➡️ ${s.next}</p>` : ''}`;
    renderNav();
    App.onStepChange(id);
    requestAnimationFrame(() => ({ a: drawA, b: drawB, bc: drawBC, c: drawC, f: fillF }[id] || (() => {}))());
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  App.render = () => {
    legend(); renderNav();
    const first = App.steps.find(id => App.progress[id] !== 'done') || App.steps[0];
    if (!cur || !App.steps.includes(cur)) { if (first) go(first); } else go(cur);
  };
  async function done(id) {
    const first = App.progress[id] !== 'done';   // 처음 마칠 때만 PDF를 자동으로 내려받는다
    App.progress[id] = 'done';
    try { await App.api('student', { action: 'progress', step: id, status: 'done' }); } catch (_) {}
    renderNav();
    if (first) App.onStepDone?.(id);
  }
  App.done = done;
  // PDF로 찍기 전에 바뀐 폭에 맞춰 그래프를 다시 그린다
  App.redraw = (id) => { if (id === cur) ({ a: drawA, b: () => drawB(lastB), bc: drawBC, c: drawC }[id] || (() => {}))(); };
  App.go = (id) => go(id);

  // ================= E 진단 =================
  const EQ = {
    q1: ['발열팩 속 물질이 물과 반응하면서 에너지를 내놓아서', '물이 원래 가지고 있던 열이 모여서', '주변 공기의 열을 빨아들여서', '잘 모르겠다'],
    q2: ['더 높이 오른다', '덜 오른다', '변하지 않는다', '잘 모르겠다']
  };
  Object.entries(EQ).forEach(([q, opts]) => {
    document.querySelector(`[data-q="${q}"]`).innerHTML = opts.map((o, i) => `<label class="flex items-start gap-2 rounded-lg border border-slate-200 px-3 py-2"><input type="radio" name="${q}" value="${i}" class="mt-1"><span>${o}</span></label>`).join('');
  });
  $('e-send').onclick = async () => {
    const pick = (q) => { const r = document.querySelector(`input[name=${q}]:checked`); return r ? EQ[q][Number(r.value)] : null; };
    const data = { q1: pick('q1'), q1why: $('e-q1why').value.trim(), q2: pick('q2'), q2why: $('e-q2why').value.trim(), q3: $('e-q3').value.trim() };
    if (!data.q1 || !data.q2 || !data.q3) { $('e-msg').textContent = '세 문항 모두 답해 주세요.'; return; }
    if (!data.q1why || !data.q2why) { $('e-msg').textContent = '1, 2번의 \'그렇게 생각한 까닭\'도 적어 주세요. 잘 모르겠으면 떠오르는 생각을 그대로 적습니다.'; return; }
    try { const d = await App.api('student', { action: 'event', step: 'e', data }); await done('e'); $('e-msg').textContent = '✅ 저장되었습니다. 정답은 수업에서 함께 확인합니다.' + (d.masked ? ' (개인정보로 보이는 글은 가렸습니다.)' : ''); }
    catch (e) { $('e-msg').textContent = e.message; }
  };
  // 새로고침해도 마지막으로 낸 답을 다시 보여 준다
  App.restoreEvents = (events) => {
    const ev = events || [];
    const ai = ev.find(x => x.step === 'a' && x.data?.kind === 'interpret');
    if (ai && !$('a-why').value) { $('a-why').value = ai.data.text || ''; aWhySaved = true; }
    const bc = ev.find(x => x.step === 'bc' && x.data?.kind === 'compare');
    if (bc && !$('bc-diff').value) $('bc-diff').value = bc.data.text || '';
    const ce = ev.find(x => x.step === 'c' && x.data?.explanation);
    if (ce && !$('c-exp').value) $('c-exp').value = ce.data.explanation;
    const e = ev.find(x => x.step === 'e');
    if (!e || !e.data || $('e-q3').value) return;
    const d = e.data;
    ['q1', 'q2'].forEach(q => { const i = EQ[q].indexOf(d[q]); const r = document.querySelector(`input[name=${q}][value="${i}"]`); if (r) r.checked = true; });
    $('e-q1why').value = d.q1why || ''; $('e-q2why').value = d.q2why || ''; $('e-q3').value = d.q3 || '';
    $('e-msg').textContent = '✅ 저장되었습니다. 답을 고쳐 다시 제출할 수 있습니다.';
  };

  // ================= A 발열 측정 =================
  const SUGGEST = [[1, 150], [1, 300], [2, 200], [2, 400], [3, 300], [3, 500]];
  $('a-suggest').innerHTML = SUGGEST.map((s, i) => `${i + 1}조 발열팩 ${s[0]}개 / 데울 물 ${s[1]} g`).join(', ');
  const cond = (m, w) => `발열팩 ${m}개, 데울 물 ${w} g`;
  let aTab = 'real', aSeries = null, aBad = false;
  document.querySelectorAll('[data-atab]').forEach(b => b.onclick = () => {
    aTab = b.dataset.atab; aSeries = null; $('a-save').disabled = true; $('a-sum').innerHTML = '';
    document.querySelectorAll('[data-atab]').forEach(x => x.classList.toggle('on', x === b));
    document.querySelectorAll('[data-apane]').forEach(p => p.classList.toggle('hidden', p.dataset.apane !== aTab));
    $('a-guide').classList.toggle('hidden', aTab !== 'real');
    if (aTab === 'real' && csv?.res?.series.length >= 4) showA(csv.res.series); else drawA();
  });
  const runRow = (r) => { const s = H.summarize(r.series, goal().thr); return { m: Number(r.cao_g), w: Number(r.water_g), ...s, source: r.source, mine: r.mine, mygroup: r.mygroup }; };
  App.classRows = () => App.runs.filter(r => r.source !== 'verify').map(runRow);
  function showA(series) {
    aSeries = series;
    const s = H.summarize(series, goal().thr);
    const bad = series.filter(p => p.T > 110 || p.T < -10);
    $('a-sum').innerHTML = `최고 온도 <b class="mono">${f1(s.tmax)} ℃</b> · ${goal().thr} ℃ 유지 시간 <b class="mono">${f1(s.hold)}분</b>`
      + (bad.length ? `<div class="mt-1 text-rose-700 text-xs font-bold">⚠ ${bad.length}개 값이 110 ℃보다 높거나 -10 ℃보다 낮습니다(예: ${bad[0].T} ℃). 입력한 온도를 다시 확인해 주세요. 이대로는 저장되지 않습니다.</div>` : '')
      + (!bad.length && s.tmax >= 92 ? '<div class="mt-1 text-[11px] text-slate-500">바깥 물이 약 100 ℃에서 끓으므로 데울 물은 100 ℃를 넘기 어렵습니다. 이때는 최고 온도보다 유지 시간을 비교합니다.</div>' : '');
    if (bad.length) { aBad = true; $('a-save').disabled = true; drawA(); return; }
    aBad = false;
    $('a-save').disabled = false; drawA();
  }
  // ---------- 센서 CSV ----------
  if (window.HC_GUIDE) $('a-guide-body').innerHTML = window.HC_GUIDE.html();
  async function readText(file) {
    if (/\.xlsx?$/i.test(file.name)) throw new Error('엑셀 파일(.xlsx)은 엑셀에서 "다른 이름으로 저장 → CSV(쉼표로 분리)"로 저장한 뒤 올립니다.');
    if (file.size > 5e6) throw new Error('파일이 너무 큽니다(5 MB 이하만 올립니다).');
    const buf = await file.arrayBuffer();
    try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); }    // 한글 엑셀 CSV(EUC-KR)도 읽는다
    catch (_) { return new TextDecoder('euc-kr').decode(buf); }
  }
  async function readCsv(file) {
    const tab = H.parseTable(await readText(file));
    if (tab.rows.length < 4 || tab.nCols < 2) throw new Error('파일에서 시간과 온도 숫자 표를 찾지 못했습니다. 센서 프로그램에서 CSV로 내보냈는지 확인합니다.');
    return tab;
  }
  let csv = null;
  const UNIT_NAME = { s: '초', min: '분', ms: '밀리초', h: '시간' };
  function csvApply(auto) {
    if (!csv) return;
    const opt = { cols: { t: Number($('a-tcol').value), T: Number($('a-Tcol').value) }, unit: $('a-unit').value };
    if (!auto && $('a-start').value !== '') opt.start = Number($('a-start').value) * (H.TIME_UNITS.s);   // 입력은 초
    const r = H.tableToSeries(csv.tab, opt);
    csv.res = r; csv.opt = opt;
    $('a-start').value = Math.round(r.start / H.TIME_UNITS.s);
    $('a-csv-info').innerHTML = r.series.length
      ? `원자료 ${csv.tab.rows.length}줄 · 물 부은 뒤 <b>${r.duration.toFixed(1)}분</b> 기록 → 30초 간격 ${r.series.length}개 값으로 바꾸었습니다${r.duration > 30 ? ' (30분까지만 씁니다)' : ''}.`
      : '물 부은 시각 뒤의 기록이 없습니다. 시간 열과 물 부은 시각을 확인합니다.';
    $('a-csv-warn').innerHTML = r.warn.map(w => `<li>${esc(w)}</li>`).join('');
    if (r.series.length >= 4) { $('a-msg').textContent = ''; showA(r.series); }
    else { aSeries = null; $('a-save').disabled = true; $('a-sum').innerHTML = ''; drawA(); }
  }
  async function loadCsv(file) {
    if (!file) return;
    try {
      const tab = await readCsv(file), g = H.guessColumns(tab);
      csv = { name: file.name, tab };
      const opts = tab.headers.map((h, i) => `<option value="${i}">${esc(h)}</option>`).join('');
      $('a-tcol').innerHTML = opts; $('a-Tcol').innerHTML = opts;
      $('a-tcol').value = g.t; $('a-Tcol').value = g.T; $('a-unit').value = g.unit; $('a-start').value = '';
      $('a-csv-name').textContent = `📄 ${file.name} — 시간: ${tab.headers[g.t]} (${UNIT_NAME[g.unit]}), 온도: ${tab.headers[g.T]}`;
      $('a-drop-title').textContent = `✅ 업로드 완료: ${file.name}`;
      $('a-drop-sub').textContent = '다른 파일을 올리려면 다시 누릅니다.';
      $('a-csv').classList.remove('hidden');
      csvApply(true);
    } catch (e) { $('a-msg').textContent = e.message; }
  }
  $('a-file').onchange = (e) => { loadCsv(e.target.files[0]); e.target.value = ''; };
  const drop = $('a-drop');
  ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('bg-[#E6F2EC]'); }));
  ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('bg-[#E6F2EC]'); }));
  drop.addEventListener('drop', (e) => loadCsv(e.dataTransfer.files[0]));
  // 시간 열과 온도 열을 같은 열로 고르면 서로 바꿔 준다
  let colPrev = { t: 0, T: 1 };
  ['a-tcol', 'a-Tcol'].forEach(id => $(id).onfocus = () => { colPrev = { t: $('a-tcol').value, T: $('a-Tcol').value }; });
  $('a-tcol').onchange = () => { if ($('a-tcol').value === $('a-Tcol').value) $('a-Tcol').value = colPrev.t; csvApply(true); };
  $('a-Tcol').onchange = () => { if ($('a-Tcol').value === $('a-tcol').value) $('a-tcol').value = colPrev.T; csvApply(true); };
  $('a-unit').onchange = () => csvApply(true);
  $('a-start').onchange = () => csvApply(false);
  $('a-auto').onclick = () => csvApply(true);

  $('a-plot').onclick = () => {
    csv = null; $('a-csv').classList.add('hidden');
    const s = H.parseSeries($('a-temps').value);
    if (s.length < 4) { $('a-msg').textContent = '온도를 4개 이상 입력해 주세요.'; return; }
    $('a-msg').textContent = ''; showA(s);
  };
  $('a-sim').onclick = () => {
    const m = Number($('a-cao').value), w = Number($('a-water').value);
    if (!(m >= 1 && m <= 80 && w >= 1 && w <= 400)) { $('a-msg').textContent = '질량을 확인해 주세요.'; return; }
    $('a-msg').textContent = ''; showA(H.simulate(m, w, { seed: Math.floor(Math.random() * 1e9) }));
  };
  $('a-save').onclick = async () => {
    if (!aSeries || aBad) return;
    const pk = Number($('a-cao').value), wv = Number($('a-water').value);
    if (!(Number.isInteger(pk) && pk >= 1 && pk <= 3)) { $('a-msg').textContent = '발열팩 수는 1~3개 사이의 정수로 넣어 주세요.'; return; }
    if (!(wv >= 50 && wv <= 600)) { $('a-msg').textContent = '데울 물의 질량은 50~600 g 사이로 넣어 주세요.'; return; }
    try {
      await App.api('student', { action: 'run', source: aTab === 'real' ? 'real' : 'sim', cao: Number($('a-cao').value), water: Number($('a-water').value), series: aSeries });
      $('a-msg').textContent = '💾 우리 반 데이터로 저장했습니다. 잘못 저장했으면 오른쪽 표의 [지우기]를 누릅니다.'; $('a-save').disabled = true;
      // 모둠 활동이면 내 측정을 모둠 자료실에도 바로 올린다
      if (App.workMode === 'group' && App.group) {
        const s = H.summarize(aSeries, goal().thr), m = Number($('a-cao').value), w = Number($('a-water').value);
        App.share('run', `측정: ${cond(m, w)}`, { cao: m, water: w, tmax: f1(s.tmax), hold: f1(s.hold), source: aTab === 'real' ? 'real' : 'sim' }).then(() => { $('a-msg').textContent += ' 모둠 자료실에도 올렸습니다.'; }).catch(() => {});
      }
      await App.loadRuns(); aCheckDone();
    } catch (e) { $('a-msg').textContent = e.message; }
  };
  $('a-reload').onclick = () => App.loadRuns();
  // 미션 2는 측정 저장 + 그래프 해석을 모두 해야 끝난다
  let aWhySaved = false;
  function aCheckDone() {
    const hasRun = App.runs.some(r => r.mine && r.source !== 'verify');
    if (hasRun && aWhySaved) { done('a'); $('a-why-msg').textContent = '✅ 미션 2를 마쳤습니다.'; }
    else if (!hasRun) $('a-why-msg').textContent = aWhySaved ? '해석을 저장했습니다. 측정을 1번 이상 저장하면 미션이 끝납니다.' : '측정을 1번 이상 저장하고 해석을 적으면 미션이 끝납니다.';
    else $('a-why-msg').textContent = '측정을 저장했습니다. 그래프 해석을 적고 [해석 저장]을 누릅니다.';
  }
  $('a-why-save').onclick = async () => {
    const t = $('a-why').value.trim();
    if (t.length < 10) { $('a-why-msg').textContent = '해석을 10자 이상 적어 주세요.'; return; }
    try { await App.api('student', { action: 'event', step: 'a', data: { kind: 'interpret', text: t } }); aWhySaved = true; aCheckDone(); }
    catch (e) { $('a-why-msg').textContent = e.message; }
  };
  function drawA() {
    if (cur !== 'a') return;
    const g = goal(), series = [];
    App.runs.filter(r => r.mine).slice(-4).forEach(r => series.push({ type: 'line', pts: r.series.map(p => ({ x: p.t, y: p.T })), color: '#94a3b8', width: 1.2 }));
    let xMin = 0, xb = [];
    if (aTab === 'real' && csv?.res) {                     // CSV 원자료(점)와 물 부은 시각(세로선)
      const { t, T } = csv.opt.cols, f = H.TIME_UNITS[csv.opt.unit];
      const raw = csv.tab.rows.map(r => ({ x: r[t] * f - csv.res.start, y: r[T] })).filter(p => Number.isFinite(p.x) && Number.isFinite(p.y) && p.x <= 30);
      const step = Math.max(1, Math.ceil(raw.length / 400));
      series.push({ pts: raw.filter((_, i) => i % step === 0), color: 'rgba(61,139,110,.35)', r: 1.6 });
      xMin = Math.max(-3, Math.floor(Math.min(0, ...raw.map(p => p.x))));
      if (xMin < 0) xb = [{ x0: xMin, x1: 0, color: 'rgba(148,163,184,.12)' }, { x0: -0.06, x1: 0.06, color: '#c2410c' }];
    }
    if (aSeries) series.push({ type: 'line', pts: aSeries.map(p => ({ x: p.t, y: p.T })), color: '#3D8B6E', width: 2.5 });
    chart($('a-chart'), { xMin, xMax: 30, xbands: xb, yMin: 0, yMax: 110, xLabel: '시간(분)', yLabel: '온도(℃)', series, hlines: [{ y: g.thr, color: '#c2410c', label: `목표 ${g.thr} ℃` }], legend: [{ color: '#3D8B6E', label: '지금 측정' }, ...(aTab === 'real' && csv?.res ? [{ color: 'rgba(61,139,110,.45)', label: '센서 원자료(점)' }] : []), { color: '#94a3b8', label: '내가 저장한 측정' }] });
    const rows = App.runs.filter(r => r.source !== 'verify');
    $('a-count').textContent = `실측 ${rows.filter(r => r.source === 'real').length}개 · 가상 ${rows.filter(r => r.source === 'sim').length}개`;
    $('a-runs').innerHTML = rows.slice().reverse().map(r => { const s = H.summarize(r.series, g.thr); return `<tr class="${r.mine ? 'bg-emerald-50' : r.mygroup ? 'bg-indigo-50' : ''}"><td class="py-1">${r.source === 'real' ? '실측' : '가상'}${r.mine ? ' (나)' : r.mygroup ? ' (모둠)' : ''}</td><td class="mono">${r.cao_g}</td><td class="mono">${r.water_g}</td><td class="mono">${f1(s.tmax)}</td><td class="mono">${f1(s.hold)}분</td><td>${r.mine ? `<button data-delrun="${r.id}" class="px-1.5 py-0.5 rounded border border-rose-300 text-rose-700 text-[10px]">지우기</button>` : ''}</td></tr>`; }).join('') || '<tr><td colspan="6" class="py-3 text-slate-400">아직 데이터가 없습니다.</td></tr>';
    $('a-runs').querySelectorAll('[data-delrun]').forEach(b => b.onclick = async () => {
      if (!confirm('이 측정을 학급 데이터에서 지울까요?')) return;
      try { await App.api('student', { action: 'run_delete', id: Number(b.dataset.delrun) }); $('a-msg').textContent = '측정을 지웠습니다.'; await App.loadRuns(); }
      catch (e) { $('a-msg').textContent = e.message; }
    });
  }
  App.redrawRuns = () => { drawA(); if (cur === 'b') drawB(); };

  // ================= B 회귀 학습 =================
  let aug = [], augSeed = 101, lastB = null;
  App.model = null; App.modelRows = null;
  const bScope = () => (App.workMode === 'group' && App.group && document.querySelector('input[name=b-scope]:checked')?.value === 'group') ? 'group' : 'class';
  function bData() { const rows = App.classRows(); return (bScope() === 'group' ? rows.filter(r => r.mygroup) : rows).concat(aug); }
  // 데이터나 모델 모양이 바뀌면 앞의 학습 결과와 예측을 지우고 다시 학습하라고 알린다
  function bStale(why) {
    if (!App.model && !$('b-res').textContent) { drawB(); return; }
    App.model = null; lastB = null; $('b-pout').innerHTML = '';
    $('b-res').innerHTML = `<span class="text-amber-800 font-bold">${why} 'AI 학습시키기'를 다시 눌러 주세요.</span>`;
    drawB();
  }
  document.querySelectorAll('input[name=b-scope]').forEach(r => r.onchange = () => bStale('학습 데이터가 바뀌었습니다.'));
  $('b-hold').onchange = () => bStale('평가용 데이터 설정이 바뀌었습니다.');
  // 가상 데이터는 실측을 거드는 정도로만: 한 번에 10개, 모두 30개까지
  const AUG_STEP = 10, AUG_MAX = 30;
  $('b-aug').onclick = () => { if (aug.length >= AUG_MAX) return; aug = aug.concat(H.simRows(Math.min(AUG_STEP, AUG_MAX - aug.length), goal(), augSeed++)); bStale(`데이터가 ${bData().length}개로 바뀌었습니다.`); };
  $('b-unaug').onclick = () => { aug = []; bStale('보탠 가상 데이터를 지웠습니다.'); };
  function trainModel(deg, holdOut) {
    const rows = bData();
    if (rows.length < 8) throw new Error(`학습 데이터가 8개 이상 필요합니다(지금 ${rows.length}개). 가상 실험 데이터를 보태 8개 이상으로 만들어 주세요.`);
    let train = rows, test = [];
    if (holdOut) {                           // 측정값 일부를 평가용으로 남김(같은 결과가 나오도록 순서대로 5개마다 1개)
      train = rows.filter((_, i) => i % 5 !== 2); test = rows.filter((_, i) => i % 5 === 2);
    }
    const model = H.fit(train, deg);
    return { model, train, test, rows, mTrain: H.mae(model, train), mTest: H.mae(model, test) };
  }
  $('b-train').onclick = async () => {
    const deg = 3;
    try {
      const r = trainModel(deg, $('b-hold').checked);
      App.model = r.model; App.modelRows = r.rows; App.modelInfo = { deg, auto: false };
      const nReal = r.rows.filter(x => x.source === 'real').length;
      App.lastModel = { deg: ['', '평면(1차)', '곡면(2차)', '곡면(3차)'][deg], n: r.rows.length, n_real: nReal, mae_tmax: f1((r.test.length ? r.mTest : r.mTrain).tmax), mae_hold: f1((r.test.length ? r.mTest : r.mTrain).hold), scope: bScope() };
      $('b-share').disabled = false; $('b-pout').innerHTML = '';
      const E = r.test.length ? r.mTest : r.mTrain;
      $('b-res').innerHTML = `<div class="font-bold" style="color:#4F3D8F">✅ 학습 완료 · 데이터 ${r.rows.length}개(직접 측정 ${nReal}개, 가상 ${r.rows.length - nReal}개)</div>
        <div class="grid grid-cols-2 gap-2 mt-2"><div class="tile">🔥 처음 보는 실험에서 최고 온도는 평균<br><b class="mono">${f1(E.tmax)} ℃</b> 틀렸습니다</div><div class="tile">⏱️ 유지 시간은 평균<br><b class="mono">${f1(E.hold)}분</b> 틀렸습니다</div></div>`;
      lastB = r; drawB(r);
      await App.api('student', { action: 'event', step: 'b', data: { goal: App.goal, deg, n: r.rows.length, n_real: nReal, mae_train: r.mTrain, mae_test: r.test.length ? r.mTest : null } }).catch(() => {});
      $('b-pout').innerHTML = '<span class="text-[#4F3D8F] font-bold">이제 4번에서 발열팩 수와 데울 물의 양을 넣고 AI에게 예측시켜 봅니다.</span>';
    } catch (e) { $('b-res').textContent = e.message; }
  };
  $('b-share').onclick = async () => {
    if (!App.lastModel) return;
    try { await App.share('model', `AI 모델: ${App.lastModel.deg}`, App.lastModel); $('b-share').disabled = true; $('b-share').textContent = '👥 공유했습니다'; }
    catch (e) { $('b-res').insertAdjacentHTML('beforeend', `<div class="text-rose-700 text-xs">${esc(e.message)}</div>`); }
  };
  $('b-pred').onclick = () => {
    if (!App.model) { $('b-pout').textContent = $('b-res').textContent ? 'AI를 다시 학습시킨 뒤 예측합니다.' : '먼저 AI를 학습시켜 주세요.'; return; }
    const m = Number($('b-pm').value), w = Number($('b-pw').value), p = H.predict(App.model, m, w, goal().thr);
    const inRange = H.nearData(App.modelRows, m, w);
    const R = App.model.lo && App.model.hi ? `발열팩 ${Math.round(App.model.lo.m)}~${Math.round(App.model.hi.m)}개, 데울 물 ${Math.round(App.model.lo.w)}~${Math.round(App.model.hi.w)} g` : '';
    const okGoal = H.ok(goal(), p);
    $('b-pout').innerHTML = `<div class="grid grid-cols-2 gap-2"><div class="tile">🔥 예측 최고 온도<br><b class="mono">${f1(p.tmax)} ℃</b></div><div class="tile">⏱️ ${goal().thr} ℃ 이상 유지 시간<br><b class="mono">${f1(p.hold)}분</b></div></div>`
      + (inRange ? `<div class="text-xs mt-1 ${okGoal ? 'text-emerald-700' : 'text-slate-600'}">${okGoal ? `${goal().emoji} 이 양이면 목표(${goal().text})를 달성할 것으로 예측합니다.` : `목표(${goal().text})에는 못 미칠 것으로 예측합니다.`}</div>`
        : `<div class="text-rose-700 text-xs font-bold mt-1">AI가 배운 데이터가 거의 없는 조건이라 예측을 믿기 어렵습니다. 데이터가 있는 범위(${R}) 안에서 골라 보세요.</div>`);
    if (inRange) {
      App.api('student', { action: 'event', step: 'b', data: { kind: 'predict', m, w, tmax: +f1(p.tmax), hold: +f1(p.hold) } }).catch(() => {});
      if (App.progress.b !== 'done') done('b');
    }
  };
  function drawB(r = lastB) {
    if (cur !== 'b') return;
    const rows = bData(), nReal = rows.filter(x => x.source === 'real').length;
    $('b-range').textContent = rows.length ? `예측을 믿을 수 있는 범위: 발열팩 ${Math.min(...rows.map(x => x.m))}~${Math.max(...rows.map(x => x.m))}개, 데울 물 ${Math.min(...rows.map(x => x.w))}~${Math.max(...rows.map(x => x.w))} g 안에서 데이터가 있는 곳` : '';
    const wantGroup = document.querySelector('input[name=b-scope]:checked')?.value === 'group';
    $('b-data').innerHTML = (bScope() === 'group' ? `<div class="text-[11px] font-bold text-indigo-700">${esc(App.group.name)} 측정만 쓰는 중</div>` : wantGroup ? '<div class="text-[11px] font-bold text-amber-700">아직 모둠이 정해지지 않아 학급 전체 데이터를 씁니다.</div>' : '') + `직접 측정 <b>${nReal}</b>개 · 우리 반 가상 실험 <b>${rows.filter(x => x.source === 'sim' && !aug.includes(x)).length}</b>개 · 보탠 가상 실험 <b>${aug.length}</b>개`;
    $('b-warn').textContent = nReal ? '' : '직접 측정한 데이터가 아직 없습니다. 직접 측정한 값이 있으면 앞 활동(온도 측정)에서 넣어 주세요.';
    $('b-aug').disabled = aug.length >= AUG_MAX;
    $('b-aug').textContent = aug.length >= AUG_MAX ? `가상 데이터는 ${AUG_MAX}개까지 보탤 수 있습니다. 직접 측정한 데이터를 더 모아 주세요.` : `가상 실험 데이터 ${AUG_STEP}개 보태기 (${aug.length}/${AUG_MAX})`;
    $('b-unaug').classList.toggle('hidden', !aug.length);
    const sc = (key, max) => {
      const pts = (r?.train || []).map(x => ({ x: x[key], y: H.predict(r.model, x.m, x.w, goal().thr)[key] }));
      const tp = (r?.test || []).map(x => ({ x: x[key], y: H.predict(r.model, x.m, x.w, goal().thr)[key] }));
      const ex = tp[0] ? [{ pts: [tp[0]], color: '#c2410c', r: 7 }] : [];
      return { xMin: 0, xMax: max, yMin: 0, yMax: max, xLabel: '실제 결과', yLabel: 'AI 예측', series: [{ type: 'line', pts: [{ x: 0, y: 0 }, { x: max, y: max }], color: '#cbd5e1', width: 1 }, { pts, color: '#4F3D8F', r: 3 }, ...ex, { pts: tp, color: '#E39B2E', r: 4 }], legend: [{ color: '#4F3D8F', label: '학습에 쓴 실험' }, { color: '#E39B2E', label: '처음 보는 실험' }] };
    };
    // 유지 시간 눈금은 데이터에 맞춰(대부분 10분 안쪽) 점이 한쪽에 몰리지 않게 한다
    const holdMax = Math.max(10, Math.ceil(Math.max(0, ...rows.map(x => x.hold)) / 5) * 5);
    chart($('b-c1'), sc('tmax', 110)); chart($('b-c2'), sc('hold', Math.min(30, holdMax)));
    // 점 하나를 예로 들어 읽는 법
    const t0 = r?.test?.[0];
    if (t0) {
      const p0 = H.predict(r.model, t0.m, t0.w, goal().thr);
      $('b-read').classList.remove('hidden');
      $('b-read').innerHTML = `🔎 <b>큰 주황 점 읽기</b>: ${cond(t0.m, t0.w)} 실험입니다. 실제 최고 온도는 <b>${f1(t0.tmax)} ℃</b>(가로), AI 예측은 <b>${f1(p0.tmax)} ℃</b>(세로)로 ${f1(Math.abs(p0.tmax - t0.tmax))} ℃ 차이가 납니다.`;
    } else $('b-read').classList.add('hidden');
  }

  // ================= B→C 역설계·재현 =================
  let pick = null, vTab = 'sim', lastVerify = null;
  function ensureModel() {
    if (App.model) return true;
    try {
      const lack = 15 - bData().length;          // 15개가 될 만큼만(최대 10개) 보탠다
      if (lack > 0) aug = aug.concat(H.simRows(Math.min(AUG_STEP, lack), goal(), augSeed++));
      const r = trainModel(3, false);
      App.model = r.model; App.modelRows = r.rows; App.modelInfo = { deg: 3, auto: true };
      return true;
    } catch (_) { return false; }
  }
  function drawBC() {
    if (cur !== 'bc') return;
    const ok = ensureModel();
    $('bc-model').innerHTML = !ok ? 'AI를 학습시킬 데이터가 없습니다.' : App.modelInfo.auto
      ? `우리 반 데이터와 가상 실험 데이터 ${App.modelRows.length}개로 AI를 학습시켜 두었습니다. 미션 3에서 학습시키면 그 AI를 씁니다.`
      : `미션 3에서 학습시킨 AI(데이터 ${App.modelRows.length}개)를 씁니다.`;
    if (!ok) return;
    const cv = $('bc-map'), { ctx, w, h } = setupCanvas(cv), g = goal(), G = H.GRID;
    const L = 46, R = 86, T = 10, B = 32, pw = w - L - R, ph = h - T - B;
    const nx = Math.round((G.m1 - G.m0) / G.dm) + 1, ny = Math.round((G.w1 - G.w0) / G.dw) + 1;   // 칸이 지도 안에 꼭 들어가게 칸 가운데에 놓는다
    const X = (m) => L + ((m - G.m0) / G.dm + 0.5) * pw / nx, Y = (wt) => T + ((G.w1 - wt) / G.dw + 0.5) * ph / ny;
    ctx.clearRect(0, 0, w, h); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
    const cw = pw / nx + 0.6, chh = ph / ny + 0.6;
    const maxHold = 25;
    for (let m = G.m0; m <= G.m1; m += G.dm) for (let wt = G.w0; wt <= G.w1; wt += G.dw) {
      const near = H.nearData(App.modelRows, m, wt), p = H.predict(App.model, m, wt, g.thr);
      let col;
      if (!near) col = '#e5e7eb';
      else { const t = Math.min(1, p.hold / maxHold); col = `rgba(79,61,143,${0.08 + 0.85 * t})`; }
      ctx.fillStyle = col; ctx.fillRect(X(m) - cw / 2, Y(wt) - chh / 2, cw, chh);
      if (near && p.hold >= g.minHold && (g.maxT == null || p.tmax <= g.maxT)) { ctx.strokeStyle = '#E39B2E'; ctx.lineWidth = 1; ctx.strokeRect(X(m) - cw / 2 + 0.5, Y(wt) - chh / 2 + 0.5, cw - 1, chh - 1); }
    }
    App.modelRows.forEach(r => { ctx.fillStyle = r.source === 'real' ? '#3D8B6E' : '#fff'; ctx.strokeStyle = '#1e2a3a'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(X(r.m), Y(r.w), 3, 0, 7); ctx.fill(); ctx.stroke(); });
    (App.cands || []).forEach((c, i) => { ctx.fillStyle = '#E39B2E'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(X(c.m), Y(c.w), 9, 0, 7); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#fff'; ctx.font = 'bold 11px Pretendard'; ctx.textAlign = 'center'; ctx.fillText(String(i + 1), X(c.m), Y(c.w) + 4); });
    if (pick) { ctx.strokeStyle = '#c2410c'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(X(pick.m), Y(pick.w), 13, 0, 7); ctx.stroke(); }
    ctx.fillStyle = '#475569'; ctx.font = '10px ui-monospace'; ctx.textAlign = 'center';
    for (let m = G.m0; m <= G.m1; m += G.dm) ctx.fillText(`${m}개`, X(m), h - B + 13);
    ctx.textAlign = 'right'; for (let wt = 100; wt <= G.w1; wt += 100) ctx.fillText(String(wt), L - 5, Y(wt) + 3);
    ctx.font = 'bold 10px Pretendard'; ctx.textAlign = 'center'; ctx.fillText('발열팩 수(개)', L + pw / 2, h - 3);
    ctx.save(); ctx.translate(11, T + ph / 2); ctx.rotate(-Math.PI / 2); ctx.fillText('데울 물(g)', 0, 0); ctx.restore();
    // 범례
    const lx = w - R + 10; ctx.textAlign = 'left'; ctx.font = '10px Pretendard';
    for (let i = 0; i <= 5; i++) { ctx.fillStyle = `rgba(79,61,143,${0.08 + 0.85 * i / 5})`; ctx.fillRect(lx, T + 10 + i * 16, 14, 14); ctx.fillStyle = '#334155'; ctx.fillText(`${Math.round(maxHold * i / 5)}분`, lx + 18, T + 21 + i * 16); }
    ctx.strokeStyle = '#E39B2E'; ctx.strokeRect(lx, T + 120, 14, 14); ctx.fillStyle = '#334155'; ctx.fillText('목표 달성', lx + 18, T + 131);
    ctx.fillStyle = '#e5e7eb'; ctx.fillRect(lx, T + 142, 14, 14); ctx.fillStyle = '#334155'; ctx.fillText('데이터 부족', lx + 18, T + 153);
    ctx.fillStyle = '#3D8B6E'; ctx.beginPath(); ctx.arc(lx + 7, T + 171, 4, 0, 7); ctx.fill(); ctx.fillStyle = '#334155'; ctx.fillText('직접 측정', lx + 18, T + 175);
    ctx.fillStyle = '#334155'; ctx.fillText('유지 시간', lx, T + 4);
    // 지도 한 칸 읽는 예(목표를 달성하는 칸 하나)
    let exCell = null;
    for (let m = G.m0; m <= G.m1 && !exCell; m += G.dm) for (let wt = G.w1; wt >= G.w0; wt -= G.dw) { const p = H.predict(App.model, m, wt, g.thr); if (H.nearData(App.modelRows, m, wt) && H.ok(g, p)) { exCell = { m, wt, p }; break; } }
    $('bc-read').innerHTML = exCell ? `🔎 <b>한 칸 읽기</b>: 가로 ${exCell.m}개, 세로 ${exCell.wt} g 칸은 '${cond(exCell.m, exCell.wt)}'입니다. AI는 이 조건이면 최고 ${f1(exCell.p.tmax)} ℃, ${g.thr} ℃ 이상을 ${f1(exCell.p.hold)}분 유지한다고 예측합니다.` : '🔎 가로축은 발열팩 수, 세로축은 데울 물의 질량입니다. 한 칸이 하나의 조건입니다.';
    const clampI = (v, n) => Math.max(0, Math.min(n - 1, v));
    cv._inv = (px, py) => ({ m: G.m0 + clampI(Math.floor((px - L) / (pw / nx)), nx) * G.dm, w: G.w1 - clampI(Math.floor((py - T) / (ph / ny)), ny) * G.dw });
    drawVerify();
  }
  function setPick(p, why) {
    pick = { m: Math.max(H.GRID.m0, Math.min(H.GRID.m1, p.m)), w: Math.max(H.GRID.w0, Math.min(H.GRID.w1, p.w)) };
    const pr = H.predict(App.model, pick.m, pick.w, goal().thr), near = H.nearData(App.modelRows, pick.m, pick.w);
    pick.pred = pr; pick.why = why;
    $('bc-pick').innerHTML = `<div class="rounded-xl bg-[#ECE9F6] p-3">고른 조건: 🔥 발열팩 <b class="mono">${pick.m}개</b>, 💧 데울 물 <b class="mono">${pick.w} g</b><div class="grid grid-cols-2 gap-2 mt-2"><div class="tile">🤖 AI 예측 최고 온도<br><b class="mono">${f1(pr.tmax)} ℃</b></div><div class="tile">🤖 ${goal().thr} ℃ 유지 시간<br><b class="mono">${f1(pr.hold)}분</b></div></div>${near ? '' : '<div class="text-rose-700 text-xs font-bold mt-1">학습 데이터가 부족한 곳이라 예측을 믿기 어렵습니다.</div>'}</div>`;
    $('bc-verify').disabled = false; lastVerify = null; $('bc-vres').innerHTML = ''; $('bc-anim').classList.add('hidden'); $('bc-save').disabled = true;
    drawBC();
  }
  $('bc-map').addEventListener('click', (e) => {
    if (!App.model) return;
    const r = e.currentTarget.getBoundingClientRect(), p = e.currentTarget._inv(e.clientX - r.left, e.clientY - r.top);
    if (p.m < H.GRID.m0 - 1 || p.m > H.GRID.m1 + 1) return;
    setPick(p, '지도에서 직접 고름');
  });
  $('bc-find').onclick = () => {
    if (!ensureModel()) return;
    App.cands = H.inverse(App.model, goal(), App.modelRows);
    $('bc-cands').innerHTML = App.cands.length ? App.cands.map((c, i) => `<button data-cand="${i}" class="w-full text-left rounded-lg border border-slate-200 hover:border-[#E39B2E] px-3 py-2"><span class="num" style="background:#E39B2E">${i + 1}</span> 발열팩 <b class="mono">${c.m}개</b> · 데울 물 <b class="mono">${c.w} g</b> → 최고 ${f1(c.tmax)} ℃, ${goal().thr} ℃ 이상 ${f1(c.hold)}분 <span class="text-[11px] text-slate-500">(${c.why})</span></button>`).join('')
      : '<p class="text-sm text-rose-700">학습 데이터가 있는 범위 안에서는 목표를 달성하는 양을 찾지 못했습니다. 미션 3에서 데이터를 보태 다시 학습시켜 주세요.</p>';
    $('bc-cands').querySelectorAll('[data-cand]').forEach(b => b.onclick = () => setPick(App.cands[Number(b.dataset.cand)], `AI 추천 ${Number(b.dataset.cand) + 1}번`));
    if (App.cands[0]) setPick(App.cands[0], 'AI 추천 1번'); else drawBC();
  };
  document.querySelectorAll('[data-vtab]').forEach(b => b.onclick = () => {
    vTab = b.dataset.vtab;
    document.querySelectorAll('[data-vtab]').forEach(x => x.classList.toggle('on', x === b));
    $('bc-real').classList.toggle('hidden', vTab !== 'real');
  });
  let bcCsv = null;
  $('bc-file').onchange = async (e) => {
    const file = e.target.files[0]; e.target.value = '';
    if (!file) return;
    try {
      const tab = await readCsv(file), g = H.guessColumns(tab), r = H.tableToSeries(tab, { cols: g, unit: g.unit });
      if (r.series.length < 4) throw new Error('물 부은 뒤의 기록을 찾지 못했습니다.');
      bcCsv = r.series;
      $('bc-csv-info').innerHTML = `📄 ${esc(file.name)} — 시간: ${esc(tab.headers[g.t])}(${UNIT_NAME[g.unit]}), 온도: ${esc(tab.headers[g.T])}, 물 부은 시각 ${Math.round(r.start / H.TIME_UNITS.s)}초, ${r.duration.toFixed(1)}분 기록${r.warn.length ? `<br><span class="text-amber-800">${r.warn.map(esc).join('<br>')}</span>` : ''}`;
    } catch (err) { bcCsv = null; $('bc-csv-info').textContent = err.message; }
  };
  $('bc-temps').oninput = () => { bcCsv = null; $('bc-csv-info').textContent = ''; };
  $('bc-verify').onclick = async () => {
    if (!pick) return;
    const g = goal();
    const series = vTab === 'sim' ? H.simulate(pick.m, pick.w, { seed: Math.floor(Math.random() * 1e9) }) : (bcCsv || H.parseSeries($('bc-temps').value));
    if (series.length < 4) { $('bc-vres').textContent = '온도를 4개 이상 입력해 주세요.'; return; }
    const s = H.summarize(series, g.thr), success = H.ok(g, s);
    lastVerify = { series, s, success };
    const why = success ? `${g.thr} ℃ 이상을 ${f1(s.hold)}분 유지해 목표(${g.minHold}분)를 넘었습니다.` : s.hold < g.minHold ? `${g.thr} ℃ 이상을 ${g.minHold}분 유지해야 하는데 ${f1(s.hold)}분만 유지했습니다.` : `최고 온도가 ${g.maxT} ℃를 넘었습니다.`;
    $('bc-vres').innerHTML = `<table class="w-full text-xs text-center border border-slate-200 rounded-lg overflow-hidden"><thead class="bg-slate-50"><tr><th class="py-1"></th><th>🤖 AI 예측</th><th>🧪 실험 결과</th></tr></thead><tbody><tr class="border-t"><td class="py-1 font-bold">최고 온도</td><td class="mono">${f1(pick.pred.tmax)} ℃</td><td class="mono font-bold">${f1(s.tmax)} ℃</td></tr><tr class="border-t"><td class="py-1 font-bold">${g.thr} ℃ 유지 시간</td><td class="mono">${f1(pick.pred.hold)}분</td><td class="mono font-bold">${f1(s.hold)}분</td></tr></tbody></table>
      <p class="mt-2 font-bold ${success ? 'text-emerald-700' : 'text-rose-700'}">${success ? `🎉 성공! ${why}` : `😢 아쉬워요. ${why}`}</p>${success ? '' : '<p class="text-[11px] text-slate-500">다른 후보를 고르거나, 미션 3에서 데이터를 보태 다시 학습시킨 뒤 해 봅니다.</p>'}<p class="text-[11px] text-[#b45309] mt-1">👇 4번에 AI 예측과 실험 결과가 어떻게 달랐는지 직접 적어 주세요.</p>`;
    $('bc-anim').classList.toggle('hidden', !success);
    $('bc-anim').innerHTML = success ? `<span class="ramen">${g.emoji}<i style="left:18%"></i><i style="left:45%;animation-delay:.5s"></i><i style="left:70%;animation-delay:1s"></i></span><div class="text-sm font-extrabold text-emerald-700">${g.label} 성공!</div>` : '';
    drawVerify();
    try {
      await App.api('student', { action: 'run', source: 'verify', cao: pick.m, water: pick.w, series });
      await App.api('student', { action: 'event', step: 'bc', data: { goal: App.goal, how: vTab, pick: { m: pick.m, w: pick.w, why: pick.why }, pred: pick.pred, actual: s, success } });
      App.lastDesign = { m: pick.m, w: pick.w, pred: pick.pred, actual: s, success };
      $('bc-share').disabled = false; $('bc-save').disabled = false;
      await App.loadRuns();
    } catch (e) { $('bc-vres').innerHTML += `<div class="text-rose-700 text-xs">${esc(e.message)}</div>`; }
  };
  $('bc-save').onclick = async () => {
    const t = $('bc-diff').value.trim(), d = App.lastDesign;
    if (!d) { $('bc-msg').textContent = '먼저 3번에서 실험해 확인해 주세요.'; return; }
    if (t.length < 15) { $('bc-msg').textContent = '15자 이상 적어 주세요.'; return; }
    try { await App.api('student', { action: 'event', step: 'bc', data: { kind: 'compare', m: d.m, w: d.w, success: d.success, text: t } }); await done('bc'); $('bc-msg').textContent = '✅ 저장했습니다. 미션 4를 마쳤습니다.'; }
    catch (e) { $('bc-msg').textContent = e.message; }
  };
  $('bc-share').onclick = async () => {
    const d = App.lastDesign; if (!d) return;
    try { await App.share('design', `${goal().label}: ${cond(d.m, d.w)}`, { m: d.m, w: d.w, pred: `${f1(d.pred.tmax)} ℃/${f1(d.pred.hold)}분`, actual: `${f1(d.actual.tmax)} ℃/${f1(d.actual.hold)}분`, success: d.success }); $('bc-share').disabled = true; }
    catch (e) { $('bc-vres').insertAdjacentHTML('beforeend', `<div class="text-rose-700 text-xs">${esc(e.message)}</div>`); }
  };
  function drawVerify() {
    const g = goal(), series = [];
    if (lastVerify) series.push({ type: 'line', pts: lastVerify.series.map(p => ({ x: p.t, y: p.T })), color: '#E39B2E', width: 2.5 });
    const bands = [{ y0: g.thr, y1: g.maxT ?? 105, color: 'rgba(227,155,46,.12)', label: `목표 구간: ${g.text}` }];
    chart($('bc-chart'), { xMin: 0, xMax: 30, yMin: 0, yMax: 110, xLabel: '시간(분)', yLabel: '온도(℃)', series, bands, hlines: [{ y: g.thr, color: '#c2410c' }] });
  }

  // ================= C 데이터 편향 =================
  const C_LOW = 250;                                 // 1번 AI는 데울 물이 250 g 이하인 실험만 배운다
  const C_OPTS = [
    { t: '1번 AI는 데울 물의 양이 많은 조건의 실험 결과를 학습하지 않았기 때문에', ok: true },
    { t: '1번 AI는 온도를 계산할 수 없기 때문에', ok: false },
    { t: '데울 물의 양이 많아질수록 발열팩에서 나오는 열이 무조건 많아지기 때문에', ok: false }
  ];
  $('c-opts').innerHTML = C_OPTS.map((o, i) => `<label class="flex items-start gap-2"><input type="radio" name="c-opt" value="${i}" class="mt-1"><span>${o.t}</span></label>`).join('');
  $('c-m').onchange = () => drawC();
  $('c-w').oninput = () => { $('c-wv').textContent = $('c-w').value; drawC(); };
  let cModels = null;
  $('c-run').onclick = () => {
    const g = goal();
    const pool = H.simRows(60, g, 303).concat(App.classRows());
    const low = pool.filter(r => r.w <= C_LOW);
    if (low.length < 8) { $('c-err').textContent = '데울 물이 적은 조건의 데이터가 부족합니다.'; return; }
    $('c-run').textContent = '두 AI 다시 학습시키기';
    cModels = { biased: H.fit(low, 2), full: H.fit(pool, 3), nLow: low.length, nAll: pool.length };
    drawC();
  };
  function drawC() {
    if (cur !== 'c') return;
    const m = Number($('c-m').value), wSel = Number($('c-w').value), actual = [], b1 = [], b2 = [];
    for (let w = 100; w <= 600; w += 10) {
      actual.push({ x: w, y: H.summarize(H.simulate(m, w), goal().thr).tmax });
      if (cModels) { b1.push({ x: w, y: H.predict(cModels.biased, m, w).tmax }); b2.push({ x: w, y: H.predict(cModels.full, m, w).tmax }); }
    }
    const series = [{ type: 'line', pts: actual, color: '#1e2a3a', width: 2.5 }];
    if (cModels) series.push({ type: 'line', pts: b1, color: '#dc2626', dash: [7, 4], width: 2.5 }, { type: 'line', pts: b2, color: '#4F3D8F', dash: [3, 3], width: 2 });
    chart($('c-chart'), { xMin: 100, xMax: 600, yMin: 20, yMax: 110, xLabel: `데울 물의 질량(g) — 발열팩 ${m}개`, yLabel: '데울 물의 최고 온도(℃)', series, xbands: [{ x0: 100, x1: C_LOW, color: 'rgba(220,38,38,.08)', label: '1번 AI가 배운 범위', text: '#b91c1c' }, { x0: wSel - 2, x1: wSel + 2, color: 'rgba(30,42,58,.45)' }], hlines: [{ y: goal().thr, color: '#c2410c', label: `목표 ${goal().thr} ℃` }], legend: [{ color: '#1e2a3a', label: '가상 실험 결과' }, { color: '#dc2626', dash: [5, 3], label: '1번 AI: 일부 실험 데이터 학습' }, { color: '#4F3D8F', dash: [2, 2], label: '2번 AI: 전체 실험 데이터 학습' }] });
    const a = H.summarize(H.simulate(m, wSel), goal().thr).tmax;
    $('c-err').innerHTML = !cModels ? '먼저 [두 AI 학습시키기]를 누릅니다.'
      : `<div class="grid grid-cols-3 gap-2 max-w-xl"><div class="tile">데울 물 ${wSel} g · 가상 실험<br><b class="mono">${f1(a)} ℃</b></div><div class="tile">🤖 1번 AI<br><b class="mono text-rose-700">${f1(H.predict(cModels.biased, m, wSel).tmax)} ℃</b></div><div class="tile">🤖 2번 AI<br><b class="mono" style="color:#4F3D8F">${f1(H.predict(cModels.full, m, wSel).tmax)} ℃</b></div></div>`;
  }
  $('c-save').onclick = async () => {
    const r = document.querySelector('input[name=c-opt]:checked'), exp = $('c-exp').value.trim();
    if (!cModels) { $('c-msg').textContent = '먼저 [두 AI 학습시키기]를 누르고 물의 양을 바꾸어 비교해 주세요.'; return; }
    if (!r) { $('c-msg').textContent = '까닭을 골라 주세요.'; return; }
    if (exp.length < 20) { $('c-msg').textContent = '설명을 20자 이상 써 주세요.'; return; }
    const ok = C_OPTS[Number(r.value)].ok;
    $('c-msg').innerHTML = ok ? '<b class="text-emerald-700">고른 까닭이 맞습니다.</b> 적은 설명은 저장되어 선생님이 확인합니다.' : '<b class="text-rose-700">다시 생각해 봅시다.</b> 그래프에서 1번 AI가 배운 범위(붉은 영역)와 데울 물이 많은 쪽의 예측을 비교해 봅니다.';
    if (ok) { $('c-ref').classList.remove('hidden'); $('c-ref').innerHTML = '<b>참고 설명</b> 발열팩 속 물질이 물과 반응하면서 나온 열이 바깥 물을 데우고, 이 열이 스테인리스 용기 벽을 지나 온도가 낮은 데울 물로 이동합니다. 발열팩 수가 같으면 나오는 열의 양이 같으므로, 데울 물이 많을수록 같은 열로 데워야 할 물이 많아 최고 온도가 낮아집니다. 바깥 물은 약 100 ℃에서 끓어 수증기가 되므로 데울 물은 100 ℃를 넘지 못합니다. 1번 AI는 데울 물이 적은 조건의 실험 데이터만 학습해 물이 많을 때의 변화를 예측하지 못했습니다. <span class="text-slate-500">내 설명과 비교해 보고, 빠진 부분이 있으면 고쳐서 다시 저장할 수 있습니다.</span>'; }
    try { await App.api('student', { action: 'event', step: 'c', data: { goal: App.goal, m: Number($('c-m').value), choice: C_OPTS[Number(r.value)].t, choice_ok: ok, explanation: exp } }); if (ok) await done('c'); }
    catch (e) { $('c-msg').innerHTML += ` <span class="text-rose-700">${esc(e.message)}</span>`; }
  };

  // ================= F 설계 보고서 =================
  $('f-goal').innerHTML = Object.values(H.GOALS).map(g => `<option value="${g.id}">${g.label}</option>`).join('');
  function fillF() {
    $('f-goal').value = App.goal; $('f-goal-view').textContent = `${goal().emoji} ${goal().label} (${goal().text})`;
    if (App.lastDesign && !$('f-cao').value) { $('f-cao').value = App.lastDesign.m; $('f-water').value = App.lastDesign.w; }
  }
  $('f-goal').onchange = () => { $('f-goal').dataset.touched = '1'; };
  async function sendF(ask) {
    const report = { goal: $('f-goal').value, cao: Number($('f-cao').value), water: Number($('f-water').value), evidence: $('f-evidence').value, science: $('f-science').value, safety: $('f-safety').value, limits: $('f-limits').value };
    $('f-msg').textContent = ask ? '⏳ AI가 보고서를 읽고 질문을 만들고 있습니다(10~30초). 화면을 닫지 말고 기다려 주세요.' : '저장하는 중…';
    $('f-ask').disabled = true;
    try {
      const d = await App.api('student', { action: 'report', report, ask });
      await done('f'); await App.loadState();
      if (d.question) { $('f-q').classList.remove('hidden'); $('f-q').textContent = `AI의 질문\n${d.question}`; }
      else if (d.status === 'pending') { $('f-q').classList.remove('hidden'); $('f-q').textContent = '⏳ AI 질문이 만들어졌습니다. 선생님이 확인하면 여기에 저절로 나타납니다.'; }
      if (d.status === 'pending') watchPending();
      if (d.noAi) { $('f-msg').textContent = '저장했습니다.' + (d.masked ? ' (개인정보로 보이는 글은 가렸습니다.)' : ''); return; }
      $('f-msg').textContent = (d.status === 'pending' ? '제출했습니다. AI 질문은 선생님 검토 후 공개됩니다.' : ask ? '질문을 읽고 보고서를 고쳐 다시 냅니다.' : '저장했습니다.') + (d.masked ? ' (개인정보로 보이는 글은 가려서 저장했습니다.)' : '');
    } catch (e) { $('f-msg').textContent = e.message; }
    finally { $('f-ask').disabled = !App.aiReady; }
  }
  // 선생님 검토 모드: 승인될 때까지 20초마다 확인해 질문이 오면 바로 보여 준다
  let pendTimer = null;
  function watchPending() {
    if (pendTimer || App.anon || App.demo) return;
    let n = 0;
    pendTimer = setInterval(async () => {
      if (++n > 45) { clearInterval(pendTimer); pendTimer = null; return; }
      try { const st = await App.loadState(); if (st.reports?.[0]?.q_status !== 'pending') { clearInterval(pendTimer); pendTimer = null; } } catch (_) {}
    }, 20000);
  }
  $('f-ask').onclick = () => sendF(true);
  $('f-save').onclick = () => sendF(false);
  $('f-share').onclick = async () => {
    const text = `[조리 목표] ${H.GOALS[$('f-goal').value]?.label}\n[조건] 발열팩 ${$('f-cao').value}개, 데울 물 ${$('f-water').value} g\n[근거] ${$('f-evidence').value}\n[과학적 설명] ${$('f-science').value}`;
    try { await App.share('report', '보고서 초안', { text: text.slice(0, 3000) }); $('f-msg').textContent = '모둠 자료실에 초안을 올렸습니다.'; }
    catch (e) { $('f-msg').textContent = e.message; }
  };
  const RUB = { data: '배합비 근거(데이터)', verify: 'AI 결과 검증', science: '과학 개념(반응열·기화)', safety: '안전·AI 한계' };
  App.renderReports = (reports, review, ai) => {
    const noAi = Boolean(ai && !ai.ready);
    App.aiReady = Boolean(ai?.ready);
    App.setAiMode?.(!noAi);
    $('f-ask').disabled = !ai?.ready;
    $('f-ask').classList.toggle('hidden', noAi);
    $('f-save').textContent = noAi ? '보고서 제출(저장)' : '저장만 하기';
    $('f-noai').classList.toggle('hidden', !noAi);
    if (App.anon) $('f-noai').classList.add('hidden');
    document.querySelectorAll('[data-ai]').forEach(el => el.classList.toggle('hidden', noAi));
    if (noAi) $('f-msg').textContent = '';
    else if (ai) $('f-msg').textContent = `오늘 남은 AI 질문 ${ai.remaining}번${ai.review ? ' · 선생님 검토 후 공개' : ''}`;
    const QS = { pending: '<p class="mt-2 p-2 rounded bg-amber-50 text-amber-800">AI 질문을 선생님이 확인하는 중입니다.</p>', rejected: '<p class="mt-2 p-2 rounded bg-slate-100 text-slate-600">선생님이 이번 AI 질문은 보내지 않았습니다. 수업에서 직접 이야기합니다.</p>' };
    $('f-hist').innerHTML = (reports || []).map((r, i) => `<details class="border border-slate-200 rounded-xl p-3 text-xs" ${i === 0 ? 'open' : ''}><summary class="cursor-pointer font-bold">${reports.length - i}번째 제출 · ${new Date(r.created_at).toLocaleString('ko-KR')}</summary>
      <p class="mt-1">조건: 발열팩 ${esc(r.body.cao)}개, 데울 물 ${esc(r.body.water)} g</p><p class="mt-1 whitespace-pre-line"><b>근거</b> ${esc(r.body.evidence)}</p><p class="mt-1 whitespace-pre-line"><b>과학적 설명</b> ${esc(r.body.science)}</p>
      ${r.ai_question ? `<p class="mt-2 p-2 rounded bg-[#E4E7EE] whitespace-pre-line"><b>AI 질문</b> ${esc(r.ai_question)}</p>` : (QS[r.q_status] || '')}</details>`).join('') || '<p class="text-xs text-slate-400">아직 제출하지 않았습니다.</p>';
    if (reports?.[0] && !$('f-evidence').value) {
      const b = reports[0].body;
      $('f-cao').value = b.cao ?? ''; $('f-water').value = b.water ?? ''; $('f-evidence').value = b.evidence || ''; $('f-science').value = b.science || ''; $('f-safety').value = b.safety || ''; $('f-limits').value = b.limits || '';
    }
    if (reports?.[0]) {
      if (reports[0].ai_question) { $('f-q').classList.remove('hidden'); $('f-q').textContent = `AI의 질문\n${reports[0].ai_question}`; }
      else if (reports[0].q_status === 'pending') { $('f-q').classList.remove('hidden'); $('f-q').textContent = '⏳ AI 질문을 선생님이 확인하는 중입니다. 확인이 끝나면 여기에 저절로 나타납니다.'; watchPending(); }
    }
    if (review) {
      $('f-review').classList.remove('hidden');
      $('f-review').innerHTML = `<b class="text-emerald-800">선생님 확인</b> <span class="text-[11px] text-slate-500">${new Date(review.reviewed_at).toLocaleString('ko-KR')}</span><ul class="mt-1 text-xs">${Object.entries(RUB).map(([k, v]) => `<li>${v}: <b>${['', '노력 필요', '보통', '잘함'][review.rubric?.[k]] || '-'}</b></li>`).join('')}</ul>${review.comment ? `<p class="mt-1 whitespace-pre-line">${esc(review.comment)}</p>` : ''}`;
    }
  };

  window.addEventListener('resize', () => cur && go(cur));
  legend(); renderNav();
})();
