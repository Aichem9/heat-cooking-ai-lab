// 수업 코드 입장(동의 포함) · 교사 체험 모드 · 모둠 자료실 · 진행 상황 저장 (Vercel API ↔ Supabase)
(function () {
  const App = window.HCApp, H = window.HC;
  const LS_T = 'hclab_token', LS_S = 'hclab_who', LS_SCH = 'hclab_school';
  const qs = new URLSearchParams(location.search);
  const DEMO = qs.get('demo') === '1';
  // 익명 모드: 학교·학번을 받지 않고, 서버·AI로 아무것도 보내지 않는다. 기록은 이 기기 브라우저(localStorage)에만 남는다.
  const ANON = !DEMO && qs.get('anon') === '1';
  const LOCAL = DEMO || ANON;
  let token = LOCAL ? null : localStorage.getItem(LS_T), who = null;
  try { who = LOCAL ? null : JSON.parse(localStorage.getItem(LS_S) || 'null'); } catch (_) {}
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (t) => new Date(t).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  let work = { mode: 'individual', lock: false, groups: [] }, myGroup = null;

  async function api(path, body) {
    const res = await fetch(`/api/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, token }) });
    let data = {};
    try { data = await res.json(); } catch (_) {}
    if (res.status === 401) { logout(data.error); throw new Error(data.error || '다시 들어와 주세요.'); }
    if (!res.ok) throw new Error(data.error || `요청 실패 (${res.status})`);
    return data;
  }

  // ================= 교사 체험 모드: 서버에 아무것도 저장하지 않는다 =================
  const demo = {
    progress: {}, runs: [], reports: [], posts: [], events: [], seq: 1,
    steps: (qs.get('steps') || '').split(',').filter(x => H.STEP_IDS.includes(x)),
    goal: H.GOALS[qs.get('goal')] ? qs.get('goal') : 'ramen',
    mode: !ANON && qs.get('mode') === 'group' ? 'group' : 'individual',
    ai: !ANON && qs.get('ai') !== '0'          // ai=0: API 키가 없는 수업을 미리 보기 / 익명 모드는 늘 AI 없음
  };
  if (!demo.steps.length) demo.steps = H.STEP_IDS.slice();
  const ANON_KEY = `hclab_anon_${demo.steps.join(',')}_${demo.goal}`, ANON_LABEL = 'hclab_anon_label';
  function anonLoad() {
    try { const d = JSON.parse(localStorage.getItem(ANON_KEY) || 'null'); if (d) Object.assign(demo, { progress: d.progress || {}, runs: d.runs || [], reports: d.reports || [], events: d.events || [], seq: d.seq || 1 }); } catch (_) {}
  }
  function anonSave() {
    try { localStorage.setItem(ANON_KEY, JSON.stringify({ progress: demo.progress, runs: demo.runs, reports: demo.reports, events: demo.events.slice(0, 30), seq: demo.seq })); }
    catch (_) { /* 저장 공간이 모자라도 활동은 계속한다 */ }
  }
  function anonClear() {
    Object.keys(localStorage).filter(k => k.startsWith('hclab_anon_')).forEach(k => localStorage.removeItem(k));
  }
  if (ANON) anonLoad();
  if (DEMO) {                                   // 다른 조가 저장한 것처럼 보이는 예시 측정값
    [[10, 20], [10, 50], [15, 30], [15, 60], [20, 40], [20, 80], [25, 50], [25, 120], [30, 60], [35, 150]].forEach(([m, w], i) => demo.runs.push({ id: i + 1, source: i % 2 ? 'sim' : 'real', cao_g: m, water_g: w, series: H.simulate(m, w, { seed: 50 + i }), mine: false, mygroup: i < 2, created_at: new Date().toISOString() }));
  }
  async function demoApi(path, b) {
    const r = await demoCore(path, b);
    if (ANON && ['progress', 'run', 'run_delete', 'event', 'report'].includes(b.action)) anonSave();
    return r;
  }
  async function demoCore(path, b) {
    await new Promise(r => setTimeout(r, ANON ? 30 : 120));
    const now = new Date().toISOString();
    switch (b.action) {
      case 'state': return { title: ANON ? '익명 모드' : '교사 체험 모드', steps: demo.steps, goal: demo.goal, progress: Object.entries(demo.progress).map(([step, status]) => ({ step, status })), reports: demo.reports, events: demo.events, review: null, group: demo.mode === 'group' ? { id: 1, name: '체험 모둠' } : null, work: { mode: demo.mode, lock: false, groups: [{ id: 1, name: '체험 모둠', n: 1 }] }, ai: { ready: demo.ai, enabled: demo.ai, review: false, remaining: 99, limit: 99 } };
      case 'progress': if (demo.progress[b.step] !== 'done') demo.progress[b.step] = b.status; return { ok: true };
      case 'run': demo.runs.push({ id: 100 + demo.seq++, source: b.source, cao_g: b.cao, water_g: b.water, series: b.series, mine: true, mygroup: true, created_at: now }); return { id: demo.seq };
      case 'runs': return { runs: demo.runs };
      case 'event': demo.events.unshift({ id: demo.seq, step: b.step, data: b.data, created_at: now }); return { id: demo.seq++ };
      case 'run_delete': demo.runs = demo.runs.filter(r => !(r.mine && r.id === b.id)); return { ok: true };
      case 'report': {
        const q = b.ask && demo.ai ? '[체험 모드 예시 질문] 근거를 잘 정리했습니다. 그런데 물을 지금보다 두 배로 넣으면 최고 온도와 유지 시간은 어떻게 달라질까? 그 까닭을 반응열과 물의 열용량으로 설명할 수 있을까?' : null;
        demo.reports.unshift({ id: demo.seq++, body: b.report, q_status: q ? 'approved' : 'none', ai_question: q, created_at: now });
        return { status: q ? 'approved' : 'none', question: q, noAi: !demo.ai || undefined };
      }
      case 'set_group': return { ok: true };
      case 'gboard': return { group: { id: 1, name: '체험 모둠' }, posts: demo.posts };
      case 'gpost': demo.posts.unshift({ id: demo.seq++, kind: b.kind, title: b.title, body: b.body, mine: true, who: '체험', created_at: now }); return { id: demo.seq };
      case 'gpost_delete': demo.posts = demo.posts.filter(p => p.id !== b.id); return { ok: true };
    }
    return {};
  }
  App.demo = DEMO; App.anon = ANON;
  App.pdfWho = () => ANON ? { title: '익명 모드', label: localStorage.getItem(ANON_LABEL) || '' } : null;
  App.api = (path, body) => {
    if (LOCAL) return demoApi(path, body);
    if (!token) return Promise.reject(new Error('수업 코드로 들어와야 저장됩니다.'));
    return api(path, body);
  };

  // ================= 개인정보 안내(학생 화면 상시) =================
  function privacyBar() {
    const bar = document.createElement('div');
    bar.id = 'pv-bar';
    bar.className = 'bg-amber-50 border-b border-amber-200 text-amber-900 text-[12px]';
    if (ANON) {   // 익명 모드: 위쪽 '🔒 익명 모드' 표시로 충분하다. 서버로 모으지 않으므로 '선생님이 모은다' 류 문장은 숨긴다
      document.querySelectorAll('[data-online]').forEach(el => el.classList.add('hidden'));
      return;
    }
    bar.innerHTML = `<div class="max-w-7xl mx-auto px-4 py-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
      <b>🔒 이름·연락처 등 개인정보는 쓰지 않습니다.</b>
      <span id="pv-ai" class="text-amber-700">AI에는 학번 없이 글만 갑니다.</span>
      <a href="privacy.html" target="_blank" class="ml-auto underline">개인정보 안내</a></div>`;
    document.querySelector('header').after(bar);
  }

  App.setAiMode = (on) => {
    const el = document.getElementById('pv-ai');
    if (el) el.textContent = on ? 'AI에는 학번 없이 글만 갑니다.' : 'AI는 쓰지 않습니다.';
  };

  // ================= 입장 화면 =================
  function buildOverlay() {
    const urlCode = (qs.get('code') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    const o = document.createElement('div');
    o.id = 'pl-overlay';
    o.className = 'fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto';
    o.innerHTML = `
      <form id="pl-login" class="w-full max-w-md bg-white rounded-2xl shadow-2xl p-6 space-y-3 my-auto">
        <div>
          <div class="text-xs font-bold" style="color:#c2410c">AI 발열 설계자 × AI 회귀·역설계</div>
          <h2 class="text-lg font-bold text-slate-900 mt-1">수업에 들어가기</h2>
          <p class="text-xs text-slate-500 mt-1 leading-relaxed">선생님이 알려 준 수업 코드와 내 학교, 학번을 입력합니다. <b>이름은 쓰지 않습니다.</b> 다른 사람의 학번으로 들어가지 않습니다.</p>
        </div>
        <label class="block text-[11px] font-bold text-slate-600">수업 코드 (6자리)
          <input id="pl-code" maxlength="6" autocomplete="off" value="${esc(urlCode)}" placeholder="예: K7P2QX" class="mt-1 w-full px-3 py-2.5 rounded-xl border border-slate-300 text-base mono uppercase tracking-[0.3em]"></label>
        <div class="grid grid-cols-2 gap-2">
          <label class="block text-[11px] font-bold text-slate-600">학교
            <input id="pl-school" maxlength="40" autocomplete="off" value="${esc(localStorage.getItem(LS_SCH) || '')}" placeholder="예: 인창고등학교" class="mt-1 w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"></label>
          <label class="block text-[11px] font-bold text-slate-600">학번(숫자만)
            <input id="pl-no" inputmode="numeric" maxlength="20" autocomplete="off" placeholder="예: 10105" class="mt-1 w-full px-3 py-2.5 rounded-xl border border-slate-300 text-base mono"></label>
        </div>
        <details class="rounded-xl border border-slate-200 bg-slate-50 p-3 text-[11px] text-slate-700 leading-relaxed" open>
          <summary class="font-bold cursor-pointer">개인정보 수집·이용 안내 (필수)</summary>
          <table class="w-full mt-2 border-collapse">
            <tr><th class="text-left align-top w-20 py-0.5">수집 항목</th><td>학교 이름, 학번, 활동 기록(측정값, 답변, 보고서), 접속 시각</td></tr>
            <tr><th class="text-left align-top py-0.5">목적</th><td>수업 활동 저장, 선생님의 진행 확인과 피드백</td></tr>
            <tr><th class="text-left align-top py-0.5">보유 기간</th><td>선생님이 삭제할 때까지, 늦어도 마지막 활동 후 1년이 지나면 자동 파기</td></tr>
            <tr><th class="text-left align-top py-0.5">AI 전송</th><td>보고서·답변 글만 학교·학번 없이 AI(Anthropic, 미국)로 보냅니다. 선생님이 AI를 켠 수업에서만</td></tr>
          </table>
          <p class="mt-1.5">동의하지 않아도 됩니다. 동의하지 않으면 기록이 저장되지 않는 <b>체험 모드</b>로 활동할 수 있습니다. 만 14세 미만 학생은 보호자 동의가 필요합니다(학교 절차를 따릅니다). <a href="privacy.html" target="_blank" class="underline">자세히 보기</a></p>
        </details>
        <label class="flex items-start gap-2 text-xs"><input type="checkbox" id="pl-agree" class="mt-0.5 w-4 h-4"><span>위 안내를 읽었고, 개인정보 수집·이용에 동의합니다.</span></label>
        <p id="pl-err" class="text-xs text-rose-700 min-h-[1rem]"></p>
        <button class="w-full py-2.5 rounded-xl bg-slate-900 text-white text-sm font-bold">들어가기</button>
        <div class="flex items-center justify-between text-[11px] text-slate-500">
          <span class="space-x-3"><a href="?demo=1" class="underline">동의하지 않고 체험 모드로 둘러보기</a><a href="?anon=1" class="underline" title="학번 없이 이 기기에만 저장">익명 모드</a></span>
          <a href="teacher.html" class="underline">선생님 화면</a>
        </div>
      </form>`;
    document.body.appendChild(o);
    $('pl-login').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = e.submitter; btn.disabled = true; $('pl-err').textContent = '';
      try {
        if (!$('pl-agree').checked) throw new Error('개인정보 수집·이용 안내에 동의해야 기록이 저장됩니다. 동의하지 않으려면 아래 체험 모드를 씁니다.');
        const d = await api('join', { code: $('pl-code').value, school: $('pl-school').value, no: $('pl-no').value, consent: true });
        token = d.token; who = { code: d.code, school: d.school, no: d.no, title: d.title };
        localStorage.setItem(LS_T, token); localStorage.setItem(LS_S, JSON.stringify(who)); localStorage.setItem(LS_SCH, d.school);
        o.remove(); onIn();
      } catch (err) { $('pl-err').textContent = err.message; }
      btn.disabled = false;
    });
    setTimeout(() => (urlCode ? (localStorage.getItem(LS_SCH) ? $('pl-no') : $('pl-school')) : $('pl-code'))?.focus(), 50);
  }

  function logout(msg) {
    localStorage.removeItem(LS_T); localStorage.removeItem(LS_S);
    token = null; who = null;
    $('pl-user')?.remove(); $('gb-fab')?.remove(); $('gb-panel')?.remove(); $('qa-fab')?.remove(); $('qa-panel')?.remove();
    if (msgTimer) { clearInterval(msgTimer); msgTimer = null; }
    localStorage.removeItem(LS_SEEN);
    if (!$('pl-overlay')) buildOverlay();
    if (msg) $('pl-err').textContent = msg;
  }

  App.loadRuns = async () => {
    // 발열팩 실험 기록만 쓴다(예전 산화 칼슘 실험 기록: 산화 칼슘 g이 들어 있어 발열팩 수로 읽을 수 없다)
    const isPack = (r) => Number.isInteger(Number(r.cao_g)) && r.cao_g >= 1 && r.cao_g <= 5 && r.water_g >= 50;
    try { App.runs = ((await App.api('student', { action: 'runs' })).runs || []).filter(isPack); } catch (e) { console.warn(e); }
    App.redrawRuns();
  };
  App.loadState = async () => {
    const st = await App.api('student', { action: 'state' });
    App.steps = st.steps || [];
    App.goal = st.goal || 'ramen';
    App.progress = {};
    (st.progress || []).forEach(p => { App.progress[p.step] = p.status; });
    work = st.work || work; myGroup = st.group || null;
    App.group = myGroup; App.workMode = work.mode;
    App.renderReports(st.reports || [], st.review, st.ai);
    App.restoreEvents?.(st.events);
    if (who && st.title && who.title !== st.title) { who.title = st.title; localStorage.setItem(LS_S, JSON.stringify(who)); $('pl-title') && ($('pl-title').textContent = st.title); }
    renderGroupUi();
    return st;
  };
  App.onStepChange = (id) => {
    if (!token && !DEMO) return;
    if (!App.progress[id]) App.progress[id] = 'started';
    App.api('student', { action: 'progress', step: id, status: 'started' }).catch(() => {});
  };

  // ================= 모둠 자료실 =================
  const KIND = { note: '메모', link: '링크', run: '측정 데이터', model: 'AI 모델 결과', design: '추천 배합·재현', report: '보고서 초안' };
  App.share = async (kind, title, body) => {
    if (work.mode !== 'group') throw new Error('이 수업은 개인 활동으로 운영됩니다.');
    if (!myGroup) { openPanel(); throw new Error('먼저 모둠 자료실에서 모둠을 고릅니다.'); }
    const d = await App.api('student', { action: 'gpost', kind, title, body });
    loadBoard();
    return d;
  };
  function renderGroupUi() {
    const on = work.mode === 'group';
    document.querySelectorAll('[data-share]').forEach(b => b.classList.toggle('hidden', !on));
    if (!on) { $('gb-fab')?.remove(); $('gb-panel')?.remove(); return; }
    if (!$('gb-fab')) {
      const fab = document.createElement('button');
      fab.id = 'gb-fab';
      fab.className = 'fixed bottom-5 right-5 z-40 px-4 py-3 rounded-full shadow-xl text-white text-sm font-bold';
      fab.style.background = '#1F2D4D';
      fab.onclick = openPanel;
      document.body.appendChild(fab);
      const p = document.createElement('aside');
      p.id = 'gb-panel';
      p.className = 'hidden fixed top-0 right-0 bottom-0 z-50 w-full max-w-md bg-white shadow-2xl border-l border-slate-200 flex flex-col';
      p.innerHTML = `<div class="px-4 py-3 bg-[#1F2D4D] text-white flex items-center gap-2"><b>모둠 자료실</b><span id="gb-name" class="text-xs text-amber-200"></span><button id="gb-close" class="ml-auto text-xs px-2 py-1 rounded bg-white/10">닫기</button></div>
        <div class="p-4 space-y-3 overflow-y-auto flex-1">
          <div id="gb-pick" class="text-xs space-y-1"></div>
          <div class="rounded-xl border border-slate-200 p-3 space-y-2 text-xs">
            <div class="font-bold text-slate-600">모둠원과 나누기 <span class="font-normal text-slate-400">(측정값·모델·배합·보고서는 각 활동 화면의 '모둠에 공유' 버튼으로)</span></div>
            <input id="gb-title" maxlength="80" placeholder="제목" class="w-full px-2 py-1.5 rounded-lg border border-slate-300">
            <textarea id="gb-text" rows="3" maxlength="2000" placeholder="메모 (개인정보는 쓰지 않습니다)" class="w-full px-2 py-1.5 rounded-lg border border-slate-300"></textarea>
            <input id="gb-url" placeholder="링크(선택): https://…" class="w-full px-2 py-1.5 rounded-lg border border-slate-300 mono">
            <div class="flex items-center gap-2"><button id="gb-send" class="px-3 py-1.5 rounded-lg bg-[#1F2D4D] text-white font-bold">올리기</button><span id="gb-msg" class="text-slate-600"></span></div>
          </div>
          <div id="gb-list" class="space-y-2"></div>
        </div>`;
      document.body.appendChild(p);
      $('gb-close').onclick = () => p.classList.add('hidden');
      $('gb-send').onclick = async () => {
        const title = $('gb-title').value.trim(), text = $('gb-text').value.trim(), url = $('gb-url').value.trim();
        if (!title && !text && !url) return;
        try {
          const d = url ? await App.share('link', title || url, { url, text }) : await App.share('note', title || '메모', { text });
          $('gb-title').value = $('gb-text').value = $('gb-url').value = '';
          $('gb-msg').textContent = d.masked ? '올렸습니다. 개인정보로 보이는 글은 가렸습니다.' : '올렸습니다.';
        } catch (e) { $('gb-msg').textContent = e.message; }
      };
    }
    $('gb-fab').textContent = myGroup ? `👥 ${myGroup.name} 자료실` : '👥 모둠 고르기';
    $('gb-name').textContent = myGroup ? myGroup.name : '모둠 없음';
    $('gb-pick').innerHTML = work.lock
      ? `<p class="text-slate-600">나의 모둠: <b>${myGroup ? esc(myGroup.name) : '아직 배정되지 않음'}</b></p>`
      : `<div class="font-bold text-slate-600">내 모둠 고르기</div><div class="flex flex-wrap gap-1">${work.groups.map(g => `<button data-g="${g.id}" class="px-2 py-1 rounded-lg border ${myGroup?.id === g.id ? 'bg-[#1F2D4D] text-white border-[#1F2D4D]' : 'border-slate-300'}">${esc(g.name)} <span class="opacity-60">${g.n}명</span></button>`).join('') || '<span class="text-slate-400">선생님이 아직 모둠을 만들지 않았습니다.</span>'}${myGroup ? '<button data-g="" class="px-2 py-1 rounded-lg border border-slate-300 text-slate-500">개인으로</button>' : ''}</div>`;
    $('gb-pick').querySelectorAll('[data-g]').forEach(b => b.onclick = async () => {
      try { await App.api('student', { action: 'set_group', groupId: b.dataset.g ? Number(b.dataset.g) : null }); await App.loadState(); await App.loadRuns(); loadBoard(); }
      catch (e) { $('gb-msg').textContent = e.message; }
    });
  }
  function openPanel() { $('gb-panel')?.classList.remove('hidden'); loadBoard(); }
  function postBody(p) {
    const b = p.body || {};
    if (p.kind === 'link') return `<a href="${esc(b.url)}" target="_blank" rel="noopener noreferrer" class="text-blue-700 underline break-all">${esc(b.url)}</a>${b.text ? `<p class="mt-1 whitespace-pre-line">${esc(b.text)}</p>` : ''}`;
    if (p.kind === 'run') return `발열팩 ${esc(b.cao)}개 · 데울 물 ${esc(b.water)} g → 최고 ${esc(b.tmax)} ℃, 목표 온도 이상 ${esc(b.hold)}분 (${b.source === 'real' ? '실측' : '가상'})`;
    if (p.kind === 'model') return `${esc(b.deg)} 모델 · 데이터 ${esc(b.n)}개(실측 ${esc(b.n_real)}) · 평균 오차 최고 온도 ${esc(b.mae_tmax)} ℃, 유지 ${esc(b.mae_hold)}분`;
    if (p.kind === 'design') return `발열팩 ${esc(b.m)}개 · 데울 물 ${esc(b.w)} g · 예측 ${esc(b.pred)}${b.actual ? ` → 재현 ${esc(b.actual)} · <b>${b.success ? '목표 달성' : '목표 미달'}</b>` : ''}`;
    if (p.kind === 'report') return `<p class="whitespace-pre-line">${esc(b.text)}</p>`;
    return `<p class="whitespace-pre-line">${esc(b.text)}</p>`;
  }
  async function loadBoard() {
    if (!$('gb-list')) return;
    try {
      const d = await App.api('student', { action: 'gboard' });
      $('gb-list').innerHTML = !d.group ? '<p class="text-xs text-slate-400">모둠을 고르면 자료실이 열립니다.</p>'
        : (d.posts || []).map(p => `<div class="rounded-xl border border-slate-200 p-3 text-xs"><div class="flex items-center gap-2"><span class="px-1.5 py-0.5 rounded bg-slate-100 font-bold">${KIND[p.kind] || p.kind}</span><b>${esc(p.title)}</b><span class="ml-auto text-slate-400">${p.mine ? '나' : `학번 끝 ${esc(p.who)}`} · ${fmt(p.created_at)}</span>${p.mine ? `<button data-del="${p.id}" class="text-rose-600">지우기</button>` : ''}</div><div class="mt-1">${postBody(p)}</div></div>`).join('') || '<p class="text-xs text-slate-400">아직 올린 자료가 없습니다.</p>';
      $('gb-list').querySelectorAll('[data-del]').forEach(b => b.onclick = async () => { await App.api('student', { action: 'gpost_delete', id: Number(b.dataset.del) }); loadBoard(); });
    } catch (e) { $('gb-list').textContent = e.message; }
  }

  // ================= 선생님께 질문(수업 모드만) =================
  const LS_SEEN = 'hclab_msg_seen';
  let msgTimer = null;
  function msgUi() {
    if (LOCAL || $('qa-fab')) return;
    const fab = document.createElement('button');
    fab.id = 'qa-fab';
    fab.className = 'fixed bottom-20 right-5 z-40 px-4 py-3 rounded-full shadow-xl bg-white border-2 border-[#c2410c] text-[#c2410c] text-sm font-bold';
    fab.innerHTML = '🙋 선생님께 질문 <span id="qa-badge" class="hidden ml-1 px-1.5 rounded-full bg-[#c2410c] text-white text-xs">0</span>';
    document.body.appendChild(fab);
    const p = document.createElement('aside');
    p.id = 'qa-panel';
    p.className = 'hidden fixed top-0 right-0 bottom-0 z-50 w-full max-w-md bg-white shadow-2xl border-l border-slate-200 flex flex-col';
    p.innerHTML = `<div class="px-4 py-3 bg-[#c2410c] text-white flex items-center gap-2"><b>🙋 선생님께 질문</b><button id="qa-close" class="ml-auto text-xs px-2 py-1 rounded bg-white/15">닫기</button></div>
      <div class="p-4 space-y-3 overflow-y-auto flex-1 text-sm">
        <p class="text-xs text-slate-500">어려운 곳을 적어 보내면 선생님이 답해 줍니다. 이름·연락처는 쓰지 않습니다.</p>
        <textarea id="qa-text" rows="3" maxlength="1000" class="w-full px-3 py-2 rounded-xl border border-slate-300" placeholder="예: 미션 3 그래프에서 주황 점이 무엇인지 모르겠어요."></textarea>
        <label class="flex items-center gap-2 text-xs"><input type="checkbox" id="qa-shot" checked> 지금 보고 있는 미션 화면을 함께 보냅니다</label>
        <div class="flex items-center gap-2"><button id="qa-send" class="px-4 py-2 rounded-xl bg-[#c2410c] text-white font-bold">보내기</button><span id="qa-msg" class="text-xs text-slate-600"></span></div>
        <div class="text-xs font-bold text-slate-500 pt-2">내 질문과 선생님 답</div>
        <div id="qa-list" class="space-y-2"></div>
      </div>`;
    document.body.appendChild(p);
    fab.onclick = () => { p.classList.remove('hidden'); loadMsgs(true); };
    $('qa-close').onclick = () => p.classList.add('hidden');
    $('qa-send').onclick = async () => {
      const text = $('qa-text').value.trim();
      if (!text) { $('qa-msg').textContent = '질문을 적어 주세요.'; return; }
      $('qa-send').disabled = true; $('qa-msg').textContent = '보내는 중입니다…';
      try {
        let image = null;
        if ($('qa-shot').checked) { p.classList.add('hidden'); try { image = await App.capture?.(); } catch (_) {} p.classList.remove('hidden'); }
        const cur = [...document.querySelectorAll('section[data-step]')].find(x => !x.classList.contains('hidden'))?.dataset.step;
        const d = await App.api('student', { action: 'msg_send', body: text, image, step: cur });
        $('qa-text').value = ''; $('qa-msg').textContent = '보냈습니다. 답이 오면 버튼에 숫자가 뜹니다.' + (d.masked ? ' (개인정보로 보이는 글은 가렸습니다.)' : '');
        loadMsgs(true);
      } catch (e) { $('qa-msg').textContent = e.message; }
      finally { $('qa-send').disabled = false; }
    };
    msgTimer = setInterval(() => loadMsgs(false), 30000);
    loadMsgs(false);
  }
  async function loadMsgs(open) {
    if (!token) return;
    try {
      const { messages = [] } = await App.api('student', { action: 'msg_mine' });
      let seen = []; try { seen = JSON.parse(localStorage.getItem(LS_SEEN) || '[]'); } catch (_) {}
      const unread = messages.filter(m => m.reply && !seen.includes(m.id));
      if (open) { localStorage.setItem(LS_SEEN, JSON.stringify(messages.filter(m => m.reply).map(m => m.id).slice(0, 100))); }
      const n = open ? 0 : unread.length;
      $('qa-badge').textContent = n; $('qa-badge').classList.toggle('hidden', !n);
      $('qa-list').innerHTML = messages.map(m => `<div class="rounded-xl border border-slate-200 p-3 text-xs"><div class="text-slate-400">${fmt(m.created_at)}${m.step ? ` · 미션 ${H.STEPS.find(s => s.id === m.step)?.no || ''}` : ''}${m.has_image ? ' · 📷 화면 함께 보냄' : ''}</div><p class="mt-1 whitespace-pre-line">${esc(m.body)}</p>${m.reply ? `<p class="mt-2 p-2 rounded-lg bg-amber-50 text-amber-900 whitespace-pre-line"><b>선생님</b> ${esc(m.reply)}</p>` : '<p class="mt-1 text-slate-400">답을 기다리는 중입니다.</p>'}</div>`).join('') || '<p class="text-xs text-slate-400">아직 보낸 질문이 없습니다.</p>';
    } catch (_) {}
  }

  async function onIn() {
    if (!$('pl-user')) {
      const u = document.createElement('div');
      u.id = 'pl-user';
      u.className = 'mt-2 flex flex-wrap items-center gap-2 text-xs';
      u.innerHTML = ANON
        ? `<span class="px-2.5 py-1 rounded-full bg-emerald-400/25 border border-emerald-300/50 text-emerald-50 font-bold" title="기록은 이 기기에만 남고 서버·AI로 보내지 않습니다">🔒 익명 모드</span>
           <label class="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 border border-white/20">PDF 이름표<input id="an-label" maxlength="30" placeholder="예: 3반 5번(선택)" class="w-40 bg-transparent border-b border-white/40 text-white placeholder:text-white/50 outline-none"></label>
           <button id="an-clear" class="ml-auto px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 border border-white/20">이 기기 기록 지우기</button>`
        : DEMO
        ? `<span class="px-2.5 py-1 rounded-full bg-fuchsia-400/25 border border-fuchsia-300/50 text-fuchsia-100 font-bold">교사 체험 모드 · 아무것도 저장되지 않습니다</span>
           <span class="px-2.5 py-1 rounded-full bg-white/10 border border-white/20">학급 데이터 10개는 예시 · AI 질문은 예시 문장</span>
           <a href="${location.pathname}" class="ml-auto px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 border border-white/20">체험 끝내기</a>`
        : `<span class="px-2.5 py-1 rounded-full bg-amber-400/20 border border-amber-300/40 text-amber-100"><span id="pl-title">${esc(who.title || '')}</span> <span class="mono">${esc(who.code)}</span></span>
           <span class="px-2.5 py-1 rounded-full bg-white/10 border border-white/20">${esc(who.school)} · <span class="mono">${esc(who.no)}</span></span>
           <button id="pl-out" class="ml-auto px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 border border-white/20">나가기</button>`;
      $('head-box').appendChild(u);
      $('pl-out') && ($('pl-out').onclick = () => logout());
      if (ANON) {
        $('an-label').value = localStorage.getItem(ANON_LABEL) || '';
        $('an-label').onchange = () => { const v = $('an-label').value.trim().slice(0, 30); v ? localStorage.setItem(ANON_LABEL, v) : localStorage.removeItem(ANON_LABEL); };
        $('an-clear').onclick = () => {
          if (!confirm('이 기기에 남은 활동 기록과 이름표를 모두 지웁니다. 내려받은 PDF는 지워지지 않습니다. 지울까요?')) return;
          anonClear(); localStorage.removeItem(ANON_LABEL); location.reload();
        };
      }
    }
    try { await App.loadState(); await App.loadRuns(); } catch (e) { console.warn(e); }
    App.render();
    msgUi();
  }

  privacyBar();
  if (LOCAL || (token && who)) onIn(); else buildOverlay();
})();
