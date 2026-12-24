// 온도 센서 실험 안내 — 학생 화면(A 단계)과 인쇄용 guide.html이 함께 쓴다.
// 학생이 한눈에 따라 하도록 7단계·한 줄씩으로 줄이고, 문제 해결과 CSV 내보내기는 접어 둔다.
(function (root) {
  const steps = [
    ['준비', '보안경·장갑·실험복을 착용하고, 발열 도시락 용기(바깥 용기), 안쪽 스테인리스 용기, 발열팩, 온도 센서를 준비합니다.'],
    ['데울 물 담기', '안쪽 스테인리스 용기에 조마다 정한 양의 물을 저울로 측정해 담고, 측정한 질량을 적어 둡니다.'],
    ['온도 센서', '온도 센서 끝을 데울 물 가운데(용기 벽과 바닥에 닿지 않게)에 고정하고 기록을 시작합니다.'],
    ['발열팩 넣기', '바깥 용기 바닥에 발열팩 1개를 놓고, 포장에 적힌 권장 양의 물을 붓습니다(예: 80 g 발열팩은 물 250 g, 20 g 발열팩은 물 40 g). 발열팩 질량과 부은 물의 양을 적어 둡니다.'],
    ['용기 올리고 닫기', '곧바로 안쪽 용기를 발열팩 위에 올리고 뚜껑을 닫습니다. 김 빠짐 구멍은 막지 않고, 수증기가 나오는 쪽에 얼굴이나 손을 두지 않습니다.'],
    ['기다리기', '30분(적어도 20분) 동안 용기를 흔들거나 열지 않고 그래프를 지켜봅니다.'],
    ['입력·정리', '30초마다 측정한 온도를 적거나 온도 센서 결과(CSV)를 올리고 저장합니다. 다 쓴 발열팩은 충분히 식힌 뒤 선생님이 정한 곳에 버립니다.']
  ];
  const programs = [
    ['PASCO SPARKvue', '내보내기(Export) → CSV'],
    ['Vernier Graphical Analysis', '파일 → 내보내기 → CSV'],
    ['학교 MBL 프로그램', '저장(내보내기) → CSV'],
    ['온도계로 직접 측정한 경우', '파일 없이 화면의 입력 칸에 30초마다 측정한 온도를 적습니다']
  ];
  const trouble = [
    ['온도가 거의 안 오릅니다', '발열팩이 오래되었거나 물이 부족할 수 있습니다. 새 발열팩에 포장에 적힌 권장 양의 물을 붓습니다.'],
    ['그래프가 들쭉날쭉합니다', '센서 끝이 용기 벽에 닿거나 물 밖에 있습니다. 데울 물 가운데에 고정합니다.'],
    ['곡선 시작이 이상합니다', "'물 부은 시각' 값을 고칩니다."]
  ];
  root.HC_GUIDE = {
    steps, programs, trouble,
    html(opts = {}) {
      const box = opts.check !== false;
      return `
      <div class="space-y-3 text-[13px] leading-relaxed">
        <ol class="space-y-1.5">${steps.map((s, i) => `<li class="flex gap-2 items-start"><span class="shrink-0 w-6 h-6 rounded-full bg-[#3D8B6E] text-white text-xs font-bold flex items-center justify-center">${i + 1}</span><label class="flex-1">${box ? '<input type="checkbox" class="mr-1 align-middle">' : ''}<b>${s[0]}</b> ${s[1]}</label></li>`).join('')}</ol>
        <div class="rounded-lg border-2 border-rose-200 bg-rose-50 px-3 py-2 text-rose-900"><b>⚠ 안전</b> 발열팩은 물과 반응하면 매우 뜨거워지고 뜨거운 수증기가 나옵니다. 보안경·장갑·실험복을 착용하고, 뚜껑의 김 빠짐 구멍을 막지 않습니다. 환기되는 곳에서 하고 불꽃 가까이 두지 않습니다(제품에 따라 가연성 기체가 나올 수 있습니다). 발열팩을 뜯거나 안의 물질을 만지지 않고, 반응한 물이 피부나 눈에 닿으면 바로 물로 씻고 선생님께 알립니다. 발열팩 제품 설명서의 주의 사항을 따릅니다.</div>
        <div class="text-[12px] text-slate-600"><b>준비물(조마다)</b> 발열 도시락 용기(바깥 용기와 뚜껑) · 안쪽 스테인리스 용기 · 발열팩 1개 · 발열팩에 부을 물(포장의 권장 양) · 데울 물 100~600 g · 온도 센서 · 전자저울 · 보안경·장갑·실험복</div>
        <details class="text-[12px]"><summary class="cursor-pointer font-bold text-slate-600">온도 센서 파일 내보내기 · 이럴 땐 이렇게</summary>
          <div class="grid md:grid-cols-2 gap-3 mt-2">
            <table class="w-full">${programs.map(p => `<tr><td class="pr-2 py-0.5 font-bold align-top whitespace-nowrap">${p[0]}</td><td>${p[1]}</td></tr>`).join('')}</table>
            <table class="w-full">${trouble.map(t => `<tr class="border-t border-slate-200"><td class="pr-2 py-1 font-bold align-top">${t[0]}</td><td class="py-1">${t[1]}</td></tr>`).join('')}</table>
          </div></details>
      </div>`;
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
