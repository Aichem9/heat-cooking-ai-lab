// 온도 센서 실험 안내 — 학생 화면(A 단계)과 인쇄용 guide.html이 함께 쓴다.
// 학생이 한눈에 따라 하도록 7단계·한 줄씩으로 줄이고, 문제 해결과 CSV 내보내기는 접어 둔다.
(function (root) {
  const steps = [
    ['준비', '보안경·장갑을 끼고, 스타이로폼 컵 2개를 겹친 뒤 뚜껑에 센서 구멍을 냅니다.'],
    ['재기', '산화 칼슘과 물을 조마다 정한 양만큼 저울로 잽니다. 실제로 잰 값을 적어 둡니다.'],
    ['센서', '산화 칼슘 컵에 뚜껑을 덮고 센서를 꽂은 뒤(바닥에서 1 cm 위) 기록을 시작합니다.'],
    ['물 붓기', '30초 뒤 물을 한 번에 붓고 2~3번 저은 다음 바로 뚜껑을 덮습니다.'],
    ['기다리기', '30분(적어도 15분) 동안 흔들거나 열지 않고 그래프를 지켜봅니다.'],
    ['올리기', '측정 파일을 CSV로 내보내 이 화면에 올리고, 잰 질량을 넣어 저장합니다.'],
    ['정리', '식힌 뒤 선생님이 정한 통에 모으고 손을 씻습니다. 싱크대에 버리지 않습니다.']
  ];
  const programs = [
    ['PASCO SPARKvue', '내보내기(Export) → CSV'],
    ['Vernier Graphical Analysis', '파일 → 내보내기 → CSV'],
    ['학교 MBL 프로그램', '저장(내보내기) → CSV'],
    ['온도계로 직접 잰 경우', '빈 양식(CSV)에 30초마다 온도를 적어 올립니다']
  ];
  const trouble = [
    ['온도가 거의 안 오릅니다', '산화 칼슘이 오래되었을 수 있습니다. 새로 뜯은 것을 씁니다.'],
    ['그래프가 들쭉날쭉합니다', '센서 끝이 컵 벽이나 공기 중에 있습니다. 위치를 고정합니다.'],
    ['곡선 시작이 이상합니다', "'물 부은 시각' 값을 고칩니다."]
  ];
  root.HC_GUIDE = {
    steps, programs, trouble,
    html(opts = {}) {
      const box = opts.check !== false;
      return `
      <div class="space-y-3 text-[13px] leading-relaxed">
        <ol class="space-y-1.5">${steps.map((s, i) => `<li class="flex gap-2 items-start"><span class="shrink-0 w-6 h-6 rounded-full bg-[#3D8B6E] text-white text-xs font-bold flex items-center justify-center">${i + 1}</span><label class="flex-1">${box ? '<input type="checkbox" class="mr-1 align-middle">' : ''}<b>${s[0]}</b> ${s[1]}</label></li>`).join('')}</ol>
        <div class="rounded-lg border-2 border-rose-200 bg-rose-50 px-3 py-2 text-rose-900"><b>⚠ 안전</b> 산화 칼슘은 강한 염기성입니다. 눈에 들어가면 바로 물로 15분 이상 씻고 선생님께 알립니다. 25 g이 넘는 실험은 선생님이 시연합니다.</div>
        <div class="text-[12px] text-slate-600"><b>준비물(조마다)</b> 산화 칼슘 10~20 g(새로 뜯은 것) · 물 20~80 g · 스타이로폼 컵 2개와 뚜껑 · 온도 센서 · 전자저울 · 유리 막대 · 보안경·장갑</div>
        <details class="text-[12px]"><summary class="cursor-pointer font-bold text-slate-600">CSV 내보내기 · 이럴 땐 이렇게</summary>
          <div class="grid md:grid-cols-2 gap-3 mt-2">
            <table class="w-full">${programs.map(p => `<tr><td class="pr-2 py-0.5 font-bold align-top whitespace-nowrap">${p[0]}</td><td>${p[1]}</td></tr>`).join('')}</table>
            <table class="w-full">${trouble.map(t => `<tr class="border-t border-slate-200"><td class="pr-2 py-1 font-bold align-top">${t[0]}</td><td class="py-1">${t[1]}</td></tr>`).join('')}</table>
          </div></details>
      </div>`;
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
