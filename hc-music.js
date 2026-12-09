// 단계별 배경 음악 — 파일 없이 브라우저(Web Audio)가 직접 연주하는 경쾌한 음악(드럼·베이스·멜로디).
// 학생이 켜고 끄고 크기를 조절한다. 기본은 꺼짐, 최대 음량은 MAX_GAIN으로 묶어 둔다.
(function () {
  const App = window.HCApp;
  const KEY = 'hclab_music';
  const MAX_GAIN = 0.24;   // 슬라이더 100일 때의 전체 음량. 이때 출력 최고값 약 -18 dBFS·평균 약 -38 dBFS(일반 동영상보다 작은 배경음)로, 더 크게 나지 않는다.
  // 모듈(단계)마다 분위기: 으뜸음(MIDI), 장·단조, 빠르기, 화음 진행(으뜸음 기준 반음 수, 단화음 여부)
  const MAJ = [[0, 0], [9, 1], [5, 0], [7, 0]], MIN = [[0, 1], [8, 0], [3, 0], [10, 0]];
  const MOODS = {
    e:  { name: '생각 열기',     root: 60, minor: false, bpm: 108, prog: MAJ, drums: 0.7 },
    a:  { name: '실험실 리듬',   root: 62, minor: false, bpm: 124, prog: MAJ, drums: 1 },
    b:  { name: '데이터 학습',   root: 57, minor: true,  bpm: 118, prog: MIN, drums: 1 },
    bc: { name: '설계하기',      root: 55, minor: false, bpm: 122, prog: [[0, 0], [5, 0], [9, 1], [7, 0]], drums: 1 },
    c:  { name: '되짚어 보기',   root: 64, minor: true,  bpm: 110, prog: MIN, drums: 0.8 },
    d:  { name: '데이터 탐색',   root: 59, minor: true,  bpm: 116, prog: MIN, drums: 0.9 },
    f:  { name: '정리하는 시간', root: 65, minor: false, bpm: 104, prog: [[0, 0], [5, 0], [2, 1], [7, 0]], drums: 0.7 }
  };
  const PENTA_MAJ = [0, 2, 4, 7, 9], PENTA_MIN = [0, 3, 5, 7, 10];
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);

  let st = { on: false, vol: 40 };
  try { Object.assign(st, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (_) {}
  st.on = false;   // 새로 열면 늘 꺼진 상태로 시작한다(브라우저 자동 재생 제한, 교실 소음)
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ vol: st.vol })); } catch (_) {} };

  let ctx = null, master = null, bus = null, echo = null, timer = null;
  let mood = MOODS.e, moodId = 'e', nextT = 0, step = 0, seed = 1;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

  function build() {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.ratio.value = 6;
    master = ctx.createGain(); master.gain.value = 0;
    bus = ctx.createBiquadFilter(); bus.type = 'lowpass'; bus.frequency.value = 5200;
    echo = ctx.createDelay(1); echo.delayTime.value = 0.24;
    const fb = ctx.createGain(); fb.gain.value = 0.22;
    const wet = ctx.createGain(); wet.gain.value = 0.25;
    echo.connect(fb); fb.connect(echo); echo.connect(wet); wet.connect(bus);
    bus.connect(master); master.connect(comp); comp.connect(ctx.destination);
  }
  const level = () => (st.vol / 100) * MAX_GAIN;

  function tone(midi, t, dur, { type = 'sine', gain = 0.2, attack = 0.02, toEcho = false } = {}) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = hz(midi);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(bus); if (toEcho) g.connect(echo);
    o.start(t); o.stop(t + dur + 0.05);
  }

  let noise = null, motif = [];
  function noiseBuf() {
    if (noise) return noise;
    noise = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return noise;
  }
  function kick(t, v) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    g.gain.setValueAtTime(0.4 * v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.3);
  }
  function hiss(t, v, dur, type, freq, q = 1) {
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = noiseBuf(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(master); src.start(t); src.stop(t + dur + 0.02);
  }
  // 곡마다 한 마디짜리 멜로디(8칸, 빈칸 포함)를 정해 두고 되풀이한다
  function makeMotif() {
    motif = Array.from({ length: 8 }, (_, i) => (i === 0 || rnd() < 0.62) ? Math.floor(rnd() * 5) : null);
  }

  // 8분음표 하나씩 미리 예약한다(0.25초 앞까지)
  function schedule() {
    const eighth = 30 / mood.bpm, dr = mood.drums;
    if (!motif.length) makeMotif();
    while (nextT < ctx.currentTime + 0.25) {
      const bar = Math.floor(step / 8), pos = step % 8, t = nextT;
      const [off, mn] = mood.prog[bar % mood.prog.length];
      const r = mood.root + off, third = mn ? 3 : 4;
      const sc = mood.minor ? PENTA_MIN : PENTA_MAJ;
      if (pos === 0) {   // 마디 첫 박: 화음을 짧게 깔아 준다
        [r, r + third, r + 7].forEach(n => tone(n - 12, t, eighth * 7, { type: 'triangle', gain: 0.03, attack: 0.05 }));
      }
      // 드럼: 1·3박 킥(마지막 칸에 한 번 더), 2·4박 스네어, 8분 하이햇(뒷박 강하게)
      if (pos === 0 || pos === 4 || (pos === 7 && bar % 2 === 1)) kick(t, dr);
      if (pos === 2 || pos === 6) hiss(t, 0.22 * dr, 0.16, 'bandpass', 1800, 0.8);
      hiss(t, (pos % 2 ? 0.07 : 0.035) * dr, 0.045, 'highpass', 7500);
      // 통통 튀는 베이스(8분음표, 으뜸음과 5도를 오가며)
      const bn = [0, 0, 12, 0, 7, 0, 12, 7][pos];
      tone(r - 24 + bn, t, eighth * 0.9, { type: 'sawtooth', gain: 0.07, attack: 0.005 });
      // 멜로디: 정해 둔 모양을 되풀이하고, 4마디째는 한 옥타브 위로
      const m = motif[pos];
      if (m !== null && m !== undefined) {
        const n = mood.root + sc[(m + (bar % 4 === 2 ? 1 : 0)) % sc.length] + (bar % 4 === 3 ? 12 : 0);
        tone(n, t, eighth * 1.6, { type: 'square', gain: 0.035, attack: 0.005, toEcho: true });
      }
      nextT += eighth; step++;
    }
  }

  function start() {
    if (!ctx) build();
    ctx.resume();
    nextT = ctx.currentTime + 0.1;
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setTargetAtTime(level(), ctx.currentTime, 0.4);
    if (!timer) timer = setInterval(schedule, 50);
  }
  function stop() {
    if (!ctx) return;
    master.gain.setTargetAtTime(0, ctx.currentTime, 0.15);
    clearInterval(timer); timer = null;
    setTimeout(() => { if (!st.on && ctx) ctx.suspend(); }, 700);
  }
  function setMood(id) {
    const m = MOODS[id] || MOODS.e;
    if (m === mood) return;
    moodId = id; seed = [...String(id)].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) >>> 0; motif = [];
    if (!st.on || !ctx) { mood = m; step = 0; render(); return; }
    master.gain.setTargetAtTime(0, ctx.currentTime, 0.2);   // 잠깐 줄였다가 새 곡으로
    setTimeout(() => { mood = m; step = 0; nextT = ctx.currentTime + 0.05; if (st.on) master.gain.setTargetAtTime(level(), ctx.currentTime, 0.5); render(); }, 700);
  }

  // ---------- 화면(왼쪽 아래) ----------
  const ui = document.createElement('div');
  ui.id = 'hc-music';
  ui.setAttribute('data-pdf-skip', '');
  ui.className = 'fixed left-3 bottom-3 z-40 flex items-center gap-2 rounded-full bg-[#1F2D4D]/90 text-white text-xs shadow-lg pl-1 pr-3 py-1';
  document.body.appendChild(ui);
  function render() {
    ui.innerHTML = `<button id="mu-btn" type="button" class="w-8 h-8 rounded-full ${st.on ? 'bg-emerald-500' : 'bg-white/15'} flex items-center justify-center text-base" title="${st.on ? '음악 끄기' : '음악 켜기'}" aria-label="${st.on ? '음악 끄기' : '음악 켜기'}">${st.on ? '♪' : '🔇'}</button>
      ${st.on ? `<span class="hidden sm:inline whitespace-nowrap">${mood.name}</span>
      <input id="mu-vol" type="range" min="0" max="100" value="${st.vol}" class="w-20 sm:w-24 accent-emerald-400" aria-label="음악 크기">` : `<span class="whitespace-nowrap opacity-80">음악</span>`}`;
    ui.querySelector('#mu-btn').onclick = () => { st.on = !st.on; st.on ? start() : stop(); render(); };
    const v = ui.querySelector('#mu-vol');
    if (v) v.oninput = () => { st.vol = Number(v.value); save(); if (ctx && st.on) master.gain.setTargetAtTime(level(), ctx.currentTime, 0.1); };
  }
  render();

  // 다른 탭으로 가면 멈추고, 돌아오면 이어서
  document.addEventListener('visibilitychange', () => {
    if (!ctx || !st.on) return;
    document.hidden ? ctx.suspend() : ctx.resume();
  });

  App.onNav = (id) => setMood(id);
  App.music = { MAX_GAIN, state: () => ({ ...st, mood: moodId, audio: ctx ? ctx.state : 'none', gain: master ? Number(master.gain.value.toFixed(4)) : 0 }) };
})();
