// AI 발열 설계자 — 모듈 활동을 마치면 그 활동 화면을 PDF로 내려받기
// 화면에 보이는 활동(입력값, 그래프, 결과)을 그대로 그림으로 찍어 A4 PDF로 묶는다. 한글 글꼴을 따로 넣지 않아도 된다.
(function () {
  const App = window.HCApp, H = window.HC;
  const STEP = Object.fromEntries(H.STEPS.map(s => [s.id, s]));
  let libs = null;

  function loadScript(src) {
    return new Promise((ok, no) => {
      const s = document.createElement('script');
      s.src = src; s.onload = ok; s.onerror = () => no(new Error('PDF 도구를 불러오지 못했습니다. 인터넷 연결을 확인합니다.'));
      document.head.appendChild(s);
    });
  }
  function loadLibs() {
    if (!libs) libs = Promise.all([loadScript('vendor/html2canvas.min.js'), loadScript('vendor/jspdf.umd.min.js')]);
    return libs;
  }
  const who = () => { try { return JSON.parse(localStorage.getItem('hclab_who') || 'null'); } catch (_) { return null; } };
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const safeName = (s) => String(s).replace(/[\\/:*?"<>|#&'()]/g, '').replace(/\s+/g, '_').slice(0, 60);

  // 각 단계 화면 아래에 '활동 기록 PDF 받기' 줄을 붙인다(그 단계를 마쳤을 때만 보임)
  function addBars() {
    document.querySelectorAll('section[data-step]').forEach(sec => {
      if (sec.querySelector('[data-pdf-bar]')) return;
      const id = sec.dataset.step;
      const bar = document.createElement('div');
      bar.setAttribute('data-pdf-bar', '');
      bar.setAttribute('data-pdf-skip', '');
      bar.className = 'hidden border-t border-emerald-200 bg-emerald-50 px-4 py-2.5 flex flex-wrap items-center gap-2 text-xs';
      bar.innerHTML = `<span class="font-bold text-emerald-800">✓ 이 미션을 마쳤습니다. 답을 다 고친 뒤 PDF를 받아 선생님께 냅니다.</span>
        <button type="button" data-pdf-go class="ml-auto px-3 py-1.5 rounded-lg bg-emerald-700 text-white font-bold">📄 활동 기록 PDF 받기</button>
        <button type="button" data-next class="hidden px-3 py-1.5 rounded-lg bg-emerald-700 text-white font-bold"></button>
        <span data-pdf-msg class="w-full text-emerald-800"></span>`;
      bar.querySelector('[data-pdf-go]').onclick = () => download(id, bar);
      bar.querySelector('[data-next]').onclick = () => { const n = nextOf(id); if (n) App.go(n); };
      sec.appendChild(bar);
    });
  }
  // 이 수업에서 다음에 할 활동(교사가 고른 모듈 조합 순서)
  function nextOf(id) { const i = App.steps.indexOf(id); return i >= 0 ? App.steps[i + 1] || null : null; }
  function refresh() {
    document.querySelectorAll('section[data-step]').forEach(sec => {
      const id = sec.dataset.step, bar = sec.querySelector('[data-pdf-bar]');
      if (!bar) return;
      bar.classList.toggle('hidden', App.progress?.[id] !== 'done');
      const n = nextOf(id), nb = bar.querySelector('[data-next]');
      nb.classList.toggle('hidden', !n);
      if (n) { nb.textContent = `다음: 미션 ${STEP[n].no} ${STEP[n].title} →`; nb.className = 'px-3 py-1.5 rounded-lg border border-emerald-700 text-emerald-800 bg-white font-bold'; }
    });
  }

  // html2canvas는 textarea 줄바꿈과 select 글자를 제대로 못 그린다 → 찍는 동안만 같은 내용의 글 상자로 바꿔 끼운다
  function swapFields(sec) {
    const undo = [];
    const box = (el, text, extra = '') => {
      const cs = getComputedStyle(el), d = document.createElement('div');
      d.textContent = text;
      d.style.cssText = `box-sizing:border-box;white-space:pre-wrap;word-break:break-word;border:${cs.border};border-radius:${cs.borderRadius};padding:${cs.padding};font-size:${cs.fontSize};font-family:${cs.fontFamily};font-weight:400;line-height:1.5;background:#fff;color:#111;margin-top:${cs.marginTop};min-height:${el.tagName === 'TEXTAREA' ? '2.2em' : 'auto'};${extra}`;
      el.after(d); el.style.display = 'none';
      undo.push(() => { d.remove(); el.style.display = ''; });
    };
    sec.querySelectorAll('textarea').forEach(t => { if (t.offsetParent !== null) box(t, t.value || ' '); });
    sec.querySelectorAll('select').forEach(x => { if (x.offsetParent !== null) box(x, x.selectedOptions[0]?.textContent || ''); });
    // 숫자·글 입력 칸도 html2canvas가 글자 아래쪽을 잘라 그리므로 같은 크기의 글 상자로 바꾼다
    sec.querySelectorAll('input[type=number],input[type=text],input:not([type])').forEach(x => { if (x.offsetParent !== null) box(x, x.value || ' ', `width:${x.offsetWidth}px;font-family:ui-monospace,monospace;`); });
    // 그래프 제목과 그래프가 겹쳐 보이지 않게 잠시 간격을 둔다
    sec.querySelectorAll('canvas').forEach(c => { const m = c.style.marginTop; c.style.marginTop = '6px'; undo.push(() => { c.style.marginTop = m; }); });
    sec.querySelectorAll('details').forEach(d => {
      if (d.querySelector('#f-hist') || d.closest('#f-hist')) { const o = d.open; d.open = true; undo.push(() => { d.open = o; }); }
    });
    return () => undo.reverse().forEach(f => f());
  }

  async function download(id, bar, auto = false) {
    const msg = bar.querySelector('[data-pdf-msg]'), btn = bar.querySelector('[data-pdf-go]');
    btn.disabled = true; msg.textContent = 'PDF를 만드는 중입니다…';
    const sec = document.querySelector(`section[data-step="${id}"]`), s = STEP[id];
    const w = App.pdfWho?.() || who() || {};
    const head = document.createElement('div');
    head.setAttribute('data-pdf-head', '');
    head.style.cssText = 'padding:14px 18px;border-bottom:2px solid #1F2D4D;background:#fff;font-size:12px;color:#1F2D4D';
    const now = new Date();
    head.innerHTML = `<div style="font-size:16px;font-weight:800">AI 발열 설계자 — 활동 기록</div>
      <div style="margin-top:4px">미션 ${s.no} · ${esc(s.period)} · 모듈 ${s.mods.map(m => `${m} ${esc(H.MODULES[m].name)}`).join(' → ')} · ${esc(s.title)}</div>
      <div style="margin-top:2px;color:#475569">${w.title ? `수업: ${esc(w.title)} · ` : ''}${w.school ? `${esc(w.school)} · ` : ''}${w.no ? `학번 ${esc(w.no)} · ` : ''}${w.label ? `이름표: ${esc(w.label)} · ` : ''}내려받은 때: ${now.toLocaleString('ko-KR')}</div>`;
    sec.prepend(head);
    const oldW = sec.style.width, oldMax = sec.style.maxWidth;
    sec.style.width = '800px'; sec.style.maxWidth = '800px';   // A4 폭에서 글자가 읽히도록 찍는 동안만 좁힌다
    const restore0 = swapFields(sec);
    const restore = () => { restore0(); sec.style.width = oldW; sec.style.maxWidth = oldMax; };
    try {
      await loadLibs();
      if (document.fonts?.ready) await document.fonts.ready;
      App.redraw?.(id);                                         // 800px 폭에 맞춰 그래프를 다시 그려 잘리지 않게
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      const canvas = await window.html2canvas(sec, {
        scale: 2, backgroundColor: '#ffffff', useCORS: true, logging: false,
        ignoreElements: el => el.hasAttribute && (el.hasAttribute('data-pdf-skip') || el.id === 'a-guide')
      });
      const { jsPDF } = window.jspdf;
      const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
      const M = 10, PW = 210 - 2 * M, PH = 297 - 2 * M - 6;
      const pxPerMm = canvas.width / PW, sliceH = Math.floor(PH * pxPerMm);
      const pages = Math.max(1, Math.ceil(canvas.height / sliceH));
      for (let p = 0; p < pages; p++) {
        const h = Math.min(sliceH, canvas.height - p * sliceH);
        const c = document.createElement('canvas');
        c.width = canvas.width; c.height = h;
        const g = c.getContext('2d');
        g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, h);
        g.drawImage(canvas, 0, p * sliceH, canvas.width, h, 0, 0, canvas.width, h);
        if (p) pdf.addPage();
        pdf.addImage(c.toDataURL('image/jpeg', 0.92), 'JPEG', M, M, PW, h / pxPerMm);
        pdf.setFontSize(8); pdf.setTextColor(120);
        pdf.text(`${p + 1} / ${pages}`, 210 - M, 297 - 6, { align: 'right' });
      }
      const tag = w.no || w.label;
      const name = `AI발열설계자_미션${s.no}_${safeName(s.title)}${tag ? '_' + safeName(tag) : ''}.pdf`;
      pdf.save(name);
      msg.textContent = `PDF 저장: ${name}`;
    } catch (e) {
      console.error(e);
      msg.textContent = e.message || 'PDF를 만들지 못했습니다.';
    } finally {
      head.remove(); restore(); btn.disabled = false;
      requestAnimationFrame(() => App.redraw?.(id));          // 화면 폭으로 되돌린 그래프
    }
  }

  addBars();
  // 미션을 마치면 PDF 받기 줄을 보여 준다. 답을 고친 뒤의 화면을 받도록 학생이 직접 누른다(검토 의견 반영)
  App.onStepDone = (id) => {
    refresh();
    const bar = document.querySelector(`section[data-step="${id}"] [data-pdf-bar]`);
    if (bar) { bar.querySelector('[data-pdf-msg]').textContent = ''; bar.animate?.([{ background: '#a7f3d0' }, { background: '#ecfdf5' }], 900); }
  };
  App.pdfRefresh = refresh; // hc-app.js의 renderNav가 단계 상태를 그릴 때마다 부른다
  refresh();
  // 선생님께 질문할 때 지금 보고 있는 미션 화면을 작은 그림(JPEG)으로 찍는다
  App.capture = async () => {
    const sec = [...document.querySelectorAll('section[data-step]')].find(x => !x.classList.contains('hidden'));
    if (!sec) return null;
    await loadLibs();
    const restore = swapFields(sec);
    try {
      const c = await window.html2canvas(sec, { scale: 1, backgroundColor: '#ffffff', logging: false, ignoreElements: el => el.hasAttribute && el.hasAttribute('data-pdf-skip') });
      const k = Math.min(1, 900 / c.width), maxH = 1600;
      const out = document.createElement('canvas');
      out.width = Math.round(c.width * k); out.height = Math.min(maxH, Math.round(c.height * k));
      out.getContext('2d').drawImage(c, 0, 0, c.width, out.height / k, 0, 0, out.width, out.height);
      let q = 0.6, url = out.toDataURL('image/jpeg', q);
      while (url.length > 550000 && q > 0.25) { q -= 0.1; url = out.toDataURL('image/jpeg', q); }
      return url;
    } finally { restore(); }
  };
  App.pdfStep = (id) => download(id, document.querySelector(`section[data-step="${id}"] [data-pdf-bar]`));
})();
