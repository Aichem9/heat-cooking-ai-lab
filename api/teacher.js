import { handler, rpc, makeToken, readToken, hashPw, checkPw, clean, HttpError, getClassById, classAi, encryptText, keyHint, callClaude, MODELS, STEP_IDS, GOAL_IDS, classSteps, classGoal } from './_lib.js';

const RUBRIC = ['data', 'verify', 'science', 'safety'];

// ---------- AI 오개념 분류 리포트(공통 모듈) ----------
// 어느 단원 앱이든 같은 틀: 이름 없는 응답 → 오개념 유형·비율·대표 응답(바꿔 쓴 것)·지도 제안을 JSON으로
const MISC_SOURCES = {
  e: {
    label: '미션 1 흡열·발열 내 생각',
    concept: '발열팩의 열은 발열팩 속 물질과 물의 반응(화학 결합의 재배열)에서 방출되는 에너지이다. 같은 열이라도 데울 물이 많으면 최고 온도가 낮아진다. 열은 온도가 높은 쪽(바깥 물)에서 낮은 쪽(데울 물)으로 이동한다.',
    line: (a) => `열의 출처: ${a?.q1 ?? '-'} / 이유: ${String(a?.q1why ?? '').slice(0, 200)} | 물을 늘리면: ${a?.q2 ?? '-'} / 이유: ${String(a?.q2why ?? '').slice(0, 200)} | 생활 예와 열의 이동: ${String(a?.q3 ?? '').slice(0, 200)}`
  },
  c: {
    label: '미션 5 두 AI 비교 설명',
    concept: '발열팩 수가 같으면 반응열의 양이 같으므로, 데울 물이 많을수록 같은 열로 데울 물이 많아 최고 온도가 낮다. 바깥 물은 100 ℃에서 끓어 수증기가 되므로 데울 물은 100 ℃를 넘지 못한다. 데울 물이 적은 조건만 학습한 AI는 학습 범위 밖(물이 많은 조건)을 잘못 예측한다.',
    line: (a) => `고른 까닭: ${a?.choice ?? '-'} | 설명: ${String(a?.explanation ?? '').slice(0, 400)}`
  },
  f: {
    label: '미션 6 보고서 과학적 설명',
    concept: '조건의 근거는 반응열, 열의 이동(바깥 물에서 데울 물로), 데울 물의 양에 따른 온도 변화로 설명해야 하며, AI 예측은 학습한 조건 범위 안에서만 믿을 수 있다.',
    line: (a) => `과학적 설명: ${String(a?.science ?? '').slice(0, 400)} | AI 한계: ${String(a?.limits ?? '').slice(0, 200)}`
  }
};
const miscSystem = (src) => `너는 고등학교 통합과학 교사를 돕는 조수이다. 학생 이름 없이 모은 '${src.label}' 응답을 읽고 오개념을 분류한다.
과학적으로 맞는 개념: ${src.concept}
반드시 아래 JSON 하나만 출력한다(설명 문장·코드 블록 표시 없이).
{"n":응답수,"correct":개념에 맞게 답한 응답 수,"types":[{"name":"오개념 유형 이름(짧게)","count":해당 응답 수,"desc":"어떤 생각인지 한 문장","example":"대표 응답을 짧게 바꿔 쓴 예(원문을 길게 옮기지 않음)"}],"unclear":판단하기 어려운 응답 수,"teach":["이 반의 도입·보충 활동 제안 1","제안 2"]}
types는 많은 순서로 2~5개. 한 응답은 하나의 유형에만 센다. 학생을 특정하지 말고 응답에 없는 내용을 지어내지 않는다. 한국어로 쓴다.`;

function parseJson(text) {
  const s = String(text || ''), i = s.indexOf('{'), j = s.lastIndexOf('}');
  if (i < 0 || j <= i) return null;
  try { return JSON.parse(s.slice(i, j + 1)); } catch (_) { return null; }
}

const pubClass = (c) => {
  const ai = classAi(c);
  return {
    id: c.id, code: c.code, title: c.title, teacherSchool: c.teacher_school, isOpen: c.is_open, createdAt: c.created_at, lastActivity: c.last_activity,
    steps: classSteps(c), goal: classGoal(c), workMode: c.work_mode, groupLock: c.group_lock,
    ai: { enabled: ai.enabled, review: ai.reviewMode, limit: ai.limit, hasKey: Boolean(ai.apiKey) }
  };
};
const pubTeacher = (t) => ({ loginId: t.login_id, name: t.name, ai: { hasKey: Boolean(t.anthropic_key_enc), keyHint: keyHint(t.anthropic_key_enc), model: MODELS.includes(t.ai_model) ? t.ai_model : MODELS[0], models: MODELS } });

const pwRule = (pw) => { if (String(pw ?? '').length < 8) throw new HttpError(400, '비밀번호는 8자 이상으로 정해 주세요.'); };
const idRule = (id) => { if (!/^[a-z0-9_.-]{4,30}$/.test(id)) throw new HttpError(400, '아이디는 영문 소문자·숫자 4~30자로 정해 주세요. 이름·전화번호는 쓰지 않습니다.'); };

export default handler(async (body) => {
  // ---------- 계정 ----------
  if (body.action === 'register') {
    const id = clean(body.loginId, 30).toLowerCase();
    idRule(id); pwRule(body.password);
    if (body.agree !== true) throw new HttpError(400, '교사용 이용 안내(개인정보 처리 책임)에 동의해 주세요.');
    const tid = await rpc('hc_api_teacher_register', { p_login: id, p_pw_hash: hashPw(body.password), p_name: clean(body.name, 40) });
    if (!tid) throw new HttpError(409, '이미 쓰는 아이디입니다.');
    return { token: makeToken({ r: 't', tid }) };
  }
  if (body.action === 'login') {
    const id = clean(body.loginId, 30).toLowerCase();
    const t = id ? await rpc('hc_api_teacher_get', { p_login: id, p_id: null }) : null;
    if (!t || !checkPw(body.password, t.pw_hash)) {
      await new Promise(r => setTimeout(r, 900));
      throw new HttpError(401, '아이디나 비밀번호가 맞지 않습니다.');
    }
    await rpc('hc_api_teacher_update', { p_id: t.id, p: { touch: 'true' } });
    rpc('hc_api_purge_expired', {}).catch(() => {});       // 보유 기간(마지막 활동 후 1년) 지난 수업 파기
    return { token: makeToken({ r: 't', tid: t.id }) };
  }

  const tok = readToken(body.token, 't');
  const me = await rpc('hc_api_teacher_get', { p_login: null, p_id: tok.tid });
  if (!me) throw new HttpError(401, '교사 계정을 찾을 수 없습니다. 다시 들어와 주세요.');

  // ---------- 계정 단위 ----------
  switch (body.action) {
    case 'me':
      return { me: pubTeacher(me), classes: await rpc('hc_api_class_list', { p_teacher: me.id }) };

    case 'set_key': {
      const key = typeof body.apiKey === 'string' ? body.apiKey.trim() : '';
      if (!/^sk-ant-[A-Za-z0-9_\-]{20,}$/.test(key)) throw new HttpError(400, 'Claude API 키 형식이 아닙니다(sk-ant-로 시작).');
      await callClaude({ apiKey: key, model: 'claude-haiku-5-5', system: '짧게 답하라.', user: '연결 확인: OK라고만 답하라.', maxTokens: 10 });
      await rpc('hc_api_teacher_update', { p_id: me.id, p: { anthropic_key_enc: encryptText(key) } });
      return { me: pubTeacher(await rpc('hc_api_teacher_get', { p_login: null, p_id: me.id })) };
    }
    case 'clear_key':
      await rpc('hc_api_teacher_update', { p_id: me.id, p: { anthropic_key_enc: null } });
      return { me: pubTeacher({ ...me, anthropic_key_enc: null }) };
    case 'set_model':
      if (!MODELS.includes(body.model)) throw new HttpError(400, '모델을 골라 주세요.');
      await rpc('hc_api_teacher_update', { p_id: me.id, p: { ai_model: body.model } });
      return { me: pubTeacher({ ...me, ai_model: body.model }) };
    case 'ai_test': {
      const c = { t_key: me.anthropic_key_enc, t_model: me.ai_model };
      const ai = classAi(c);
      if (!ai.apiKey) throw new HttpError(400, '저장된 API 키가 없습니다.');
      const text = await callClaude({ apiKey: ai.apiKey, model: ai.model, system: '너는 고등학교 과학 선생님이다. 한 문장으로 답하라.', user: '발열팩에 물을 부으면 뜨거워지는 까닭을 고등학생에게 한 문장으로 설명하라.', maxTokens: 150 });
      return { model: ai.model, sample: text };
    }
    case 'change_pw':
      if (!checkPw(body.password, me.pw_hash)) throw new HttpError(401, '지금 비밀번호가 맞지 않습니다.');
      pwRule(body.newPassword);
      await rpc('hc_api_teacher_update', { p_id: me.id, p: { pw_hash: hashPw(body.newPassword) } });
      return { ok: true };
    case 'delete_account':
      if (!checkPw(body.password, me.pw_hash)) throw new HttpError(401, '비밀번호가 맞지 않습니다.');
      await rpc('hc_api_teacher_delete', { p_id: me.id });
      return { ok: true };
    case 'create_class': {
      const title = clean(body.title, 60);
      if (title.length < 2) throw new HttpError(400, '수업 이름을 입력해 주세요.');
      const r = await rpc('hc_api_class_create', { p_teacher: me.id, p_title: title, p_school: clean(body.school, 60) });
      return { id: r.id, code: r.code };
    }
  }

  // ---------- 수업 단위(내 수업인지 확인) ----------
  const c = await getClassById(String(body.classId || ''));
  if (c.teacher_id !== me.id) throw new HttpError(403, '내 수업이 아닙니다.');

  switch (body.action) {
    case 'data':
      return { cls: pubClass(c), me: pubTeacher(me), ...(await rpc('hc_api_teacher_data', { p_class_id: c.id })), messages: await rpc('hc_api_msg_list', { p_class_id: c.id }) };
    case 'msg_image':
      return { image: await rpc('hc_api_msg_image', { p_class_id: c.id, p_mid: Number(body.id) }) };
    case 'msg_reply': {
      const text = String(body.reply ?? '').trim().slice(0, 1000);
      if (!text) throw new HttpError(400, '답을 적어 주세요.');
      if (!(await rpc('hc_api_msg_reply', { p_class_id: c.id, p_mid: Number(body.id), p_reply: text }))) throw new HttpError(404, '질문을 찾을 수 없습니다.');
      return { ok: true };
    }

    case 'settings': {
      const p = {};
      if (typeof body.aiEnabled === 'boolean') {
        if (body.aiEnabled && !me.anthropic_key_enc) throw new HttpError(400, '먼저 위쪽 내 계정 설정에서 Claude API 키를 한 번 등록해 주세요.');
        p.ai_enabled = body.aiEnabled;
      }
      if (typeof body.review === 'boolean') p.review_mode = body.review;
      if (body.limit !== undefined) {
        const n = Math.round(Number(body.limit));
        if (!(n >= 1 && n <= 100)) throw new HttpError(400, '하루 횟수는 1~100 사이로 정해 주세요.');
        p.feedback_limit = n;
      }
      if (typeof body.isOpen === 'boolean') p.is_open = body.isOpen;
      if (typeof body.title === 'string' && clean(body.title, 60).length >= 2) p.title = clean(body.title, 60);
      if (Array.isArray(body.steps)) {
        const steps = STEP_IDS.filter(x => body.steps.includes(x));
        if (!steps.length) throw new HttpError(400, '모듈 단계를 하나 이상 골라 주세요.');
        p.steps = steps;
      }
      if (GOAL_IDS.includes(body.goal)) p.goal = body.goal;
      if (['individual', 'group'].includes(body.workMode)) p.work_mode = body.workMode;
      if (typeof body.groupLock === 'boolean') p.group_lock = body.groupLock;
      await rpc('hc_api_class_update', { p_id: c.id, p });
      return { cls: pubClass(await getClassById(c.id)) };
    }

    // 모둠
    case 'groups_make': {
      let names = Array.isArray(body.names) ? body.names.map(x => clean(x, 30)).filter(Boolean) : [];
      if (!names.length) {
        const n = Math.round(Number(body.count));
        if (!(n >= 1 && n <= 20)) throw new HttpError(400, '모둠 수는 1~20 사이로 정해 주세요.');
        const have = await rpc('hc_api_groups', { p_class_id: c.id });
        const start = have.length;
        names = Array.from({ length: n }, (_, i) => `${start + i + 1}모둠`);
      }
      return { made: await rpc('hc_api_group_make', { p_class_id: c.id, p_names: names.slice(0, 20) }) };
    }
    case 'group_edit':
      await rpc('hc_api_group_edit', { p_class_id: c.id, p_gid: Number(body.groupId), p_name: body.remove ? null : clean(body.name, 30) || null });
      return { ok: true };
    case 'group_assign': {
      const gid = body.groupId === null || body.groupId === '' ? null : Number(body.groupId);
      const ok = await rpc('hc_api_group_assign', { p_class_id: c.id, p_sid: Number(body.studentId), p_gid: gid });
      if (!ok) throw new HttpError(404, '학생이나 모둠을 찾을 수 없습니다.');
      return { ok: true };
    }

    // AI 질문 검토 대기열
    case 'queue_decide': {
      if (!['approved', 'rejected'].includes(body.decision)) throw new HttpError(400, '승인 또는 보류를 골라 주세요.');
      const text = typeof body.text === 'string' ? body.text.slice(0, 2000) : '';
      const ok = await rpc('hc_api_queue_decide', { p_class_id: c.id, p_rid: Number(body.reportId), p_status: body.decision, p_text: text });
      if (!ok) throw new HttpError(404, '보고서를 찾을 수 없습니다.');
      return { ok: true };
    }

    // AI 오개념 분류 리포트
    case 'misc_report': {
      const src = MISC_SOURCES[body.source];
      if (!src) throw new HttpError(400, '분석할 응답을 골라 주세요.');
      const ai = classAi(c);
      if (!ai.apiKey) throw new HttpError(400, '저장된 API 키가 없습니다. 내 계정 설정에서 등록해 주세요.');
      const answers = await rpc('hc_api_misc_answers', { p_class_id: c.id, p_source: body.source });
      if (answers.length < 3) throw new HttpError(400, `응답이 3개 이상 모여야 분류할 수 있습니다(지금 ${answers.length}개).`);
      const text = await callClaude({ apiKey: ai.apiKey, model: ai.model, system: miscSystem(src), user: answers.slice(0, 80).map((a, i) => `${i + 1}. ${src.line(a)}`).join('\n'), maxTokens: 3000 });
      const result = parseJson(text) || { raw: text };
      result.n = Math.min(answers.length, 80);
      const id = await rpc('hc_api_misc_save', { p_class_id: c.id, p_source: body.source, p_n: result.n, p_result: result, p_model: ai.model });
      return { id, source: body.source, result };
    }

    case 'review': {
      const sid = Number(body.studentId);
      if (!Number.isInteger(sid)) throw new HttpError(400, '학생을 골라 주세요.');
      const rubric = {};
      RUBRIC.forEach(k => { const v = Number(body.rubric?.[k]); if ([1, 2, 3].includes(v)) rubric[k] = v; });
      if (Object.keys(rubric).length !== RUBRIC.length) throw new HttpError(400, '루브릭 네 항목을 모두 골라 주세요.');
      await rpc('hc_api_save_review', { p_class_id: c.id, p_sid: sid, p_rubric: rubric, p_comment: clean(body.comment, 2000) });
      return { ok: true };
    }

    case 'delete_students': {
      const ids = (Array.isArray(body.ids) ? body.ids : []).map(Number).filter(Number.isInteger).slice(0, 2000);
      if (!ids.length) throw new HttpError(400, '삭제할 학생을 골라 주세요.');
      return { deleted: await rpc('hc_api_student_delete', { p_class_id: c.id, p_ids: ids }) };
    }

    case 'delete_class':
      if (!checkPw(body.password, me.pw_hash)) throw new HttpError(401, '비밀번호가 맞지 않습니다.');
      await rpc('hc_api_class_delete', { p_class_id: c.id });
      return { ok: true };

    default:
      throw new HttpError(400, '알 수 없는 요청입니다.');
  }
});
