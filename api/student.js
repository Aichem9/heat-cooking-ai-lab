import { handler, rpc, readToken, HttpError, getClassById, classAi, callClaude, classSteps, classGoal, STEP_IDS, tidy, clean, maskPII, maskDeep } from './_lib.js';

const GOAL_TEXT = { ramen: '라면 익히기: 80 ℃ 이상 5분', egg: '반숙란 익히기: 70 ℃ 이상 10분, 최고 85 ℃ 이하', warm: '도시락 데우기: 60 ℃ 이상 10분' };

// F 형성평가: 정답 대신 반례 질문(소크라테스식 피드백)
const SOCRATIC = `너는 고등학교 통합과학 '생활 속 에너지 흡수·방출' 단원에서 학생의 발열 도시락 설계 보고서를 읽는 과학 선생님이다.
학생은 발열 도시락 용기에서 시중 발열팩 1개(제품마다 질량이 다름, 포장의 권장 양만큼 물을 부어 반응: 예 80 g → 물 250 g, 20 g → 물 40 g)으로 안쪽 스테인리스 용기에 담은 '데울 물'을 데우는 조건을 실험·가상 실험 데이터와 AI 회귀 모델(입력: 발열팩 질량, 데울 물의 질량 / 출력: 데울 물의 최고 온도, 목표 온도 이상 유지 시간)로 정했다.
수업에서 다룬 핵심: 발열팩 속 물질과 물의 발열 반응에서 나온 열이 바깥 물을 데우고(100 ℃에서 끓어 수증기가 됨), 스테인리스 용기 벽을 통해 온도가 낮은 데울 물로 이동한다. 데울 물이 많으면 같은 열로 데울 물이 많아 최고 온도가 낮고, 발열팩이 무거우면(제품마다 질량이 다름) 나오는 열이 많아 더 뜨겁고 오래 간다. 반응이 끝나면 열이 바깥으로 빠져나가 식는다. AI는 학습한 조건 범위 안에서만 믿을 수 있고, 데울 물이 적은 조건만 학습하면 물이 많은 조건을 잘못 예측한다. 뜨거운 수증기 화상, 김 빠짐 구멍을 막지 않기, 환기, 다 쓴 발열팩을 식힌 뒤 버리기가 안전 수칙이다.
규칙:
- 정답, 고친 문장, 모범 답안을 절대 주지 않는다.
- 보고서에서 근거가 약하거나 변인 사이 인과가 비약된 곳 하나를 골라, 학생이 스스로 다시 생각하게 만드는 반례 질문을 1~2개만 한다.
- 질문 앞에 잘된 점을 한 문장으로 짧게 인정한다.
- 한국어 존댓말, 고등학생 수준, 4문장 이내, 마크다운 기호를 쓰지 않는다.
- '배합', '역설계', '열용량' 같은 어려운 말 대신 '발열팩 질량과 데울 물의 양', '물이 데워지는 데 드는 열'처럼 쉬운 말을 쓴다.`;

export default handler(async (body) => {
  const t = readToken(body.token, 's');
  const sid = t.sid;

  switch (body.action) {
    case 'state': {
      const [st, c] = await Promise.all([rpc('hc_api_my_state', { p_sid: sid }), getClassById(t.cid)]);
      const ai = classAi(c);
      const used = await rpc('hc_api_count_reports_today', { p_sid: sid });
      const groups = c.work_mode === 'group' ? await rpc('hc_api_groups', { p_class_id: c.id }) : [];
      return {
        ...st, title: c.title, steps: classSteps(c), goal: classGoal(c),
        work: { mode: c.work_mode, lock: c.group_lock, groups: groups.map(g => ({ id: g.id, name: g.name, n: g.n })) },
        ai: { ready: Boolean(ai.enabled && ai.apiKey), enabled: ai.enabled, review: ai.reviewMode, remaining: Math.max(0, ai.limit - used), limit: ai.limit }
      };
    }

    case 'progress': {
      if (!STEP_IDS.includes(body.step) || !['started', 'done'].includes(body.status)) throw new HttpError(400, '단계 정보가 올바르지 않습니다.');
      await rpc('hc_api_progress', { p_sid: sid, p_step: body.step, p_status: body.status });
      return { ok: true };
    }

    case 'run': {
      const src = body.source;
      if (!['real', 'sim', 'verify'].includes(src)) throw new HttpError(400, '측정 종류가 올바르지 않습니다.');
      const cao = Number(body.cao), water = Number(body.water);
      // cao = 발열팩 질량(g), water = 데울 물의 질량(g). 이전 산화 칼슘 실험 기록과 같은 칸에 저장한다.
      if (!(cao >= 10 && cao <= 300)) throw new HttpError(400, '발열팩 질량은 10~300 g 사이로 입력해 주세요.');
      if (!(water > 0 && water <= 1000)) throw new HttpError(400, '데울 물의 질량은 0~1000 g 사이로 입력해 주세요.');
      const series = (Array.isArray(body.series) ? body.series : []).slice(0, 121)
        .map(p => ({ t: Math.round(Number(p.t) * 100) / 100, T: Math.round(Number(p.T) * 10) / 10 }))
        .filter(p => Number.isFinite(p.t) && Number.isFinite(p.T) && p.T > -20 && p.T < 400);
      if (series.length < 4) throw new HttpError(400, '온도 기록이 4개 이상 필요합니다.');
      const id = await rpc('hc_api_save_run', { p_sid: sid, p_source: src, p_cao: cao, p_water: water, p_series: series });
      return { id };
    }

    case 'run_delete': {
      const ok = await rpc('hc_api_run_delete', { p_sid: sid, p_rid: Number(body.id) });
      if (!ok) throw new HttpError(404, '지울 수 있는 내 측정을 찾지 못했습니다.');
      return { ok: true };
    }

    // 선생님께 질문(화면 캡처는 선택)
    case 'msg_send': {
      const m = maskPII(String(body.body ?? '').trim().slice(0, 1000));
      const text = m.text;
      if (!String(text).trim()) throw new HttpError(400, '질문을 적어 주세요.');
      let img = null;
      if (body.image) {
        if (typeof body.image !== 'string' || !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(body.image)) throw new HttpError(400, '화면 그림 형식이 올바르지 않습니다.');
        if (body.image.length > 600000) throw new HttpError(400, '화면 그림이 너무 큽니다.');
        img = body.image;
      }
      const step = STEP_IDS.includes(body.step) ? body.step : null;
      const id = await rpc('hc_api_msg_send', { p_sid: sid, p_step: step, p_body: text, p_image: img });
      if (!id) throw new HttpError(429, '질문을 너무 많이 보냈습니다. 잠시 뒤 다시 보내 주세요.');
      return { id, masked: Boolean(m.hit) };
    }
    case 'msg_mine':
      return { messages: await rpc('hc_api_msg_mine', { p_sid: sid }) };

    case 'runs':
      return { runs: await rpc('hc_api_class_runs', { p_class_id: t.cid, p_sid: sid }) };

    case 'event': {
      if (!STEP_IDS.includes(body.step)) throw new HttpError(400, '단계 정보가 올바르지 않습니다.');
      const m = maskDeep(tidy(body.data || {}));
      const data = m.value;
      if (JSON.stringify(data).length > 10000) throw new HttpError(400, '기록이 너무 깁니다.');
      return { id: await rpc('hc_api_save_event', { p_sid: sid, p_step: body.step, p_data: data }), masked: m.hit };
    }

    case 'report': {
      const b = body.report || {};
      const rep = {
        goal: clean(b.goal, 20), cao: Number(b.cao) || null, water: Number(b.water) || null,
        evidence: String(b.evidence ?? '').trim().slice(0, 1500),
        science: String(b.science ?? '').trim().slice(0, 1500),
        safety: String(b.safety ?? '').trim().slice(0, 800),
        limits: String(b.limits ?? '').trim().slice(0, 800)
      };
      let masked = false;
      ['evidence', 'science', 'safety', 'limits'].forEach(k => { const m = maskPII(rep[k]); rep[k] = m.text; masked ||= m.hit; });
      if ((rep.evidence + rep.science).length < 30) throw new HttpError(400, '근거와 과학적 설명을 조금 더 자세히 써 주세요.');
      const c = await getClassById(t.cid);
      const ai = classAi(c);
      let question = null;
      // API 키가 없거나 AI를 끈 수업: 어떤 AI(LLM)에도 보내지 않고 저장만 한다
      const noAi = !ai.enabled || !ai.apiKey;
      if (body.ask !== false && !noAi) {
        const used = await rpc('hc_api_count_reports_today', { p_sid: sid });
        if (used >= ai.limit) throw new HttpError(429, `AI 피드백은 하루 ${ai.limit}번까지 받을 수 있습니다.`);
        const hist = await rpc('hc_api_my_state', { p_sid: sid });
        const prev = (hist?.reports || []).slice(0, 2).map((r, i) => `이전 질문 ${i + 1}: ${r.ai_question || '(없음)'}`).join('\n');
        question = await callClaude({
          apiKey: ai.apiKey, model: ai.model, system: SOCRATIC, maxTokens: 400,
          user: `[조리 목표] ${GOAL_TEXT[rep.goal] || GOAL_TEXT[classGoal(c)]}\n[제안 조건] 발열팩 ${rep.cao ?? '-'} g, 데울 물 ${rep.water ?? '-'} g\n[데이터·AI 근거]\n${rep.evidence}\n[과학적 설명]\n${rep.science}\n[안전 수칙]\n${rep.safety}\n[AI 결과의 한계]\n${rep.limits}\n${prev ? `\n[같은 학생에게 이미 한 질문 — 반복하지 말 것]\n${prev}` : ''}`
        });
      }
      // 교사 검토 모드면 대기열로(학생에게는 승인 뒤 보임)
      const status = question ? (ai.reviewMode ? 'pending' : 'approved') : 'none';
      const id = await rpc('hc_api_save_report', { p_sid: sid, p_body: rep, p_draft: question, p_status: status, p_model: question ? ai.model : null });
      return { id, status, question: status === 'approved' ? question : null, masked, noAi: noAi || undefined };
    }

    // ---------- 모둠 ----------
    case 'set_group': {
      const c = await getClassById(t.cid);
      if (c.work_mode !== 'group') throw new HttpError(400, '이 수업은 개인 활동으로 운영됩니다.');
      if (c.group_lock) throw new HttpError(403, '선생님이 모둠을 정해 두었습니다. 바꾸려면 선생님께 말씀드립니다.');
      const gid = body.groupId === null ? null : Number(body.groupId);
      if (gid !== null && !Number.isInteger(gid)) throw new HttpError(400, '모둠을 골라 주세요.');
      const ok = await rpc('hc_api_group_assign', { p_class_id: t.cid, p_sid: sid, p_gid: gid });
      if (!ok) throw new HttpError(404, '모둠을 찾을 수 없습니다.');
      return { ok: true };
    }

    case 'gboard': {
      const st = await rpc('hc_api_my_state', { p_sid: sid });
      if (!st.group) return { group: null, posts: [] };
      return { group: st.group, posts: await rpc('hc_api_group_posts', { p_gid: st.group.id, p_sid: sid }) };
    }

    case 'gpost': {
      const KINDS = ['note', 'link', 'run', 'model', 'design', 'report'];
      if (!KINDS.includes(body.kind)) throw new HttpError(400, '자료 종류가 올바르지 않습니다.');
      const m = maskDeep(tidy(body.body || {}));
      if (body.kind === 'link' && !/^https?:\/\/[^\s]{4,500}$/.test(String(m.value.url || ''))) throw new HttpError(400, 'http로 시작하는 주소를 넣어 주세요.');
      if (JSON.stringify(m.value).length > 6000) throw new HttpError(400, '자료가 너무 깁니다.');
      const title = maskPII(clean(body.title, 80)).text;
      const id = await rpc('hc_api_group_post', { p_sid: sid, p_kind: body.kind, p_title: title, p_body: m.value });
      if (!id) throw new HttpError(400, '먼저 모둠에 들어가야 자료실을 쓸 수 있습니다.');
      return { id, masked: m.hit };
    }

    case 'gpost_delete':
      await rpc('hc_api_group_post_delete', { p_sid: sid, p_id: Number(body.id) || 0 });
      return { ok: true };

    default:
      throw new HttpError(400, '알 수 없는 요청입니다.');
  }
});
