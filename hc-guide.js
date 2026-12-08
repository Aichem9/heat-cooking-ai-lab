// 온도 센서 실험 안내 — 학생 화면(A 단계)과 인쇄용 guide.html이 함께 쓴다.
(function (root) {
  const steps = [
    ['안전 준비', '보안경, 니트릴 장갑, 실험복을 착용합니다. 컵은 쟁반 위에 놓고, 얼굴을 컵 위로 가져가지 않습니다.'],
    ['컵 준비', '스타이로폼 컵 두 개를 겹치고, 뚜껑 가운데에 센서가 들어갈 구멍을 냅니다. 유리 비커는 쓰지 않습니다(급격한 발열로 깨질 수 있습니다).'],
    ['산화 칼슘 재기', '저울에 컵을 올리고 영점을 맞춘 뒤, 조에 정해진 질량의 산화 칼슘을 넣습니다. 화면에 넣을 값은 계획값이 아니라 실제로 잰 값입니다(소수 첫째 자리까지).'],
    ['물 재기', '다른 컵에 실온의 물을 정해진 질량만큼 잽니다(물 1 mL ≈ 1 g). 물의 처음 온도를 적어 둡니다.'],
    ['센서 꽂기', '뚜껑을 덮고 구멍으로 센서를 꽂습니다. 센서 끝은 컵 가운데, 바닥에서 약 1 cm 위에 둡니다. 컵 벽이나 바닥에 닿지 않게 합니다.'],
    ['측정 시작', '센서 프로그램에서 기록 간격(1~30초 중 아무 값)과 측정 시간 30분을 맞추고 기록을 시작합니다.'],
    ['물 붓기', '기록을 시작하고 약 30초 뒤, 뚜껑을 잠깐 열고 물을 한 번에 모두 붓습니다. 유리 막대로 3~4번 가볍게 저은 뒤 곧바로 뚜껑을 덮습니다. 물을 조금씩 나눠 부으면 튀거나 뭉칠 수 있습니다.'],
    ['기다리기', '30분 동안 컵을 흔들거나 열지 않습니다. 김이 나와도 얼굴을 가까이 대지 않습니다. 그동안 그래프 모양을 관찰하고 예상과 비교해 적습니다.'],
    ['CSV 내보내기', '측정이 끝나면 프로그램에서 CSV로 내보냅니다. 파일 이름에 조 번호와 질량을 넣습니다(예: 3조_15g_30g.csv).'],
    ['웹에 올리기', "'실제 측정값 입력'에서 CSV를 올립니다. 시간 열·온도 열과 물 부은 시각이 맞는지 그래프로 확인한 뒤, 실제로 잰 질량을 넣고 저장합니다."],
    ['정리', '컵이 손으로 만져 미지근할 때까지 식힌 뒤, 내용물을 선생님이 정한 폐액통에 모읍니다. 남은 산화 칼슘 가루를 싱크대에 버리지 않습니다(배수관에서 늦게 열이 날 수 있습니다). 손을 씻습니다.']
  ];
  const programs = [
    ['PASCO SPARKvue', '데이터 표 화면 → 메뉴의 내보내기(Export) → CSV'],
    ['Vernier Graphical Analysis', '파일(File) → 내보내기(Export) → CSV'],
    ['학교 MBL 프로그램', '저장 또는 내보내기에서 CSV(쉼표로 구분) 형식을 고릅니다'],
    ['엑셀에 옮겨 적은 경우', "시간 열과 온도 열만 남기고 '다른 이름으로 저장 → CSV(쉼표로 분리)'"]
  ];
  const trouble = [
    ['온도가 거의 오르지 않습니다', '산화 칼슘이 공기 중 수분과 이산화 탄소를 먹어 이미 수산화 칼슘·탄산 칼슘으로 바뀌었을 수 있습니다. 새로 뜯은 산화 칼슘을 쓰고, 쓰고 나면 뚜껑을 꼭 닫습니다.'],
    ['그래프가 들쭉날쭉합니다', '센서 끝이 혼합물 밖 공기 중에 있거나 컵 벽에 닿았습니다. 센서 위치를 고정합니다.'],
    ['100 ℃를 크게 넘습니다', '센서 끝이 반응 중인 덩어리 속이나 바닥에 박혔습니다. 바닥에서 약 1 cm 띄웁니다.'],
    ['곡선 시작이 이상합니다', "웹이 물 부은 시각을 자동으로 찾습니다. 어긋나면 '물 부은 시각' 값을 고칩니다."],
    ['CSV를 올렸는데 열이 다릅니다', '시간 열·온도 열을 직접 고르고, 시간 단위(초·분)를 확인합니다.']
  ];
  root.HC_GUIDE = {
    steps, programs, trouble,
    html(opts = {}) {
      const box = opts.check !== false;
      return `
      <div class="grid md:grid-cols-2 gap-4 text-[13px] leading-relaxed">
        <div class="space-y-3">
          <div><div class="font-bold mb-1">준비물(조마다)</div>
            <ul class="list-disc pl-5 space-y-0.5">
              <li>산화 칼슘(생석회) 10~20 g — 새로 뜯은 것, 밀봉 보관한 것</li>
              <li>실온의 물 20~80 g</li>
              <li>스타이로폼 컵 2개(겹쳐 쓰기)와 뚜껑, 쟁반</li>
              <li>온도 센서(측정 범위 0~110 ℃ 이상, 스테인리스 탐침)와 측정 프로그램</li>
              <li>전자저울(0.1 g), 눈금실린더 또는 물 컵, 플라스틱 약숟가락, 유리 막대</li>
              <li>보안경, 니트릴 장갑, 실험복</li>
            </ul></div>
          <div><div class="font-bold mb-1">센서 설정</div>
            <ul class="list-disc pl-5 space-y-0.5">
              <li>기록 간격: 1~30초 중 아무 값이나 됩니다. 웹이 30초 간격으로 맞춥니다.</li>
              <li>측정 시간: 30분(적어도 15분)</li>
              <li>단위: ℃</li>
            </ul></div>
          <div class="rounded-lg border-2 border-rose-200 bg-rose-50 p-2.5 text-rose-900"><b>꼭 지킬 것</b> 산화 칼슘 25 g이 넘는 실험은 선생님이 시연합니다. 산화 칼슘·수산화 칼슘은 강한 염기성입니다. 눈에 들어가면 즉시 흐르는 물로 15분 이상 씻고 선생님께 알립니다. 피부에 묻으면 물로 충분히 씻습니다.</div>
          <div><div class="font-bold mb-1">CSV 내보내기</div>
            <table class="w-full text-[12px]">${programs.map(p => `<tr><td class="pr-2 py-0.5 font-bold align-top whitespace-nowrap">${p[0]}</td><td>${p[1]}</td></tr>`).join('')}</table>
            <p class="text-[12px] text-slate-500 mt-1">프로그램 버전마다 메뉴 이름이 조금 다를 수 있습니다. 엑셀 파일(.xlsx)은 CSV로 다시 저장해 올립니다.</p></div>
        </div>
        <div class="space-y-3">
          <div><div class="font-bold mb-1">실험 순서</div>
            <ol class="space-y-1.5">${steps.map((s, i) => `<li class="flex gap-2"><span class="shrink-0 w-6 h-6 rounded-full bg-[#3D8B6E] text-white text-xs font-bold flex items-center justify-center">${i + 1}</span><label class="flex-1">${box ? '<input type="checkbox" class="mr-1 align-middle">' : ''}<b>${s[0]}</b> ${s[1]}</label></li>`).join('')}</ol></div>
          <div><div class="font-bold mb-1">이럴 땐 이렇게</div>
            <table class="w-full text-[12px]">${trouble.map(t => `<tr class="border-t border-slate-200"><td class="pr-2 py-1 font-bold align-top w-36">${t[0]}</td><td class="py-1">${t[1]}</td></tr>`).join('')}</table></div>
        </div>
      </div>`;
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
