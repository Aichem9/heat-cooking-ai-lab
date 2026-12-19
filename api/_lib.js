// 공용 도우미: Supabase RPC, 서명 토큰, 암호화, Claude API 호출
import crypto from 'node:crypto';

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

const env = (k) => {
  const v = process.env[k];
  if (!v) throw new HttpError(500, `서버 설정(${k})이 비어 있습니다.`);
  return v;
};

export async function rpc(fn, args) {
  const res = await fetch(`${env('SUPABASE_URL')}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: env('SUPABASE_KEY'), Authorization: `Bearer ${env('SUPABASE_KEY')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_secret: env('APP_SECRET'), ...args })
  });
  const text = await res.text();
  if (!res.ok) {
    // 교사가 학생(또는 수업)을 지운 뒤 그 기기에 남은 접속 정보로 요청하면 외래키 오류(23503)가 난다.
    // DB 오류(502)가 아니라 '다시 입장'(401)으로 돌려보내, 학생 화면이 입장 화면으로 돌아가게 한다.
    if ((text.includes('23503') || /foreign key constraint/.test(text)) && /(student_id|class_id)/.test(text)) {
      console.warn('stale student token', fn);
      throw new HttpError(401, '선생님이 기록을 정리했거나 수업이 바뀌었습니다. 다시 입장해 주세요.');
    }
    console.error('rpc error', fn, res.status, text.slice(0, 300));
    throw new HttpError(502, '데이터베이스 요청에 실패했습니다.');
  }
  return text ? JSON.parse(text) : null;
}

// ---------- 서명 토큰 (학생: r='s', 교사: r='t') ----------
const sign = (data) => crypto.createHmac('sha256', env('SESSION_SECRET')).update(data).digest('base64url');

export function makeToken(payload, hours = 12) {
  const body = Buffer.from(JSON.stringify({ ...payload, exp: Date.now() + hours * 3600 * 1000 })).toString('base64url');
  return `${body}.${sign(body)}`;
}

export function readToken(token, role) {
  const fail = role === 't' ? '교사 접속이 끝났습니다. 다시 들어와 주세요.' : '다시 수업 코드로 들어와 주세요.';
  if (typeof token !== 'string' || !token.includes('.')) throw new HttpError(401, fail);
  const [body, sig] = token.split('.');
  const good = sign(body);
  if (!sig || sig.length !== good.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good))) throw new HttpError(401, fail);
  const p = JSON.parse(Buffer.from(body, 'base64url').toString());
  if (p.r !== role || Date.now() > p.exp) throw new HttpError(401, fail);
  return p;
}

export function safeEqual(a, b) {
  const x = Buffer.from(String(a ?? '')), y = Buffer.from(String(b ?? ''));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

export const hashPw = (pw, salt = crypto.randomBytes(16).toString('base64url')) =>
  `${salt}.${crypto.scryptSync(String(pw), salt, 32).toString('base64url')}`;
export const checkPw = (pw, stored) => Boolean(stored) && safeEqual(hashPw(pw, String(stored).split('.')[0]), stored);

// ---------- 요청 처리 ----------
export async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') return JSON.parse(req.body || '{}');
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks).toString();
  return raw ? JSON.parse(raw) : {};
}

export function handler(fn) {
  return async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (req.method !== 'POST') { res.status(405).json({ error: 'POST만 받습니다.' }); return; }
    try {
      const out = await fn(await readBody(req), req);
      res.status(200).json(out);
    } catch (e) {
      const status = e.status || 500;
      if (status >= 500) console.error(e);
      res.status(status).json({ error: e.status ? e.message : '서버 오류가 발생했습니다.' });
    }
  };
}

export const clean = (s, n) => String(s ?? '').trim().replace(/\s+/g, ' ').slice(0, n);

// ---------- 수업 정보 ----------
export async function getClassById(id) {
  const c = await rpc('hc_api_class_get', { p_code: null, p_id: id });
  if (!c) throw new HttpError(404, '수업을 찾을 수 없습니다. 선생님께 확인해 주세요.');
  return c;
}
export const getClassByCode = (code) => rpc('hc_api_class_get', { p_code: code, p_id: null });

export const MODELS = ['claude-sonnet-5-5', 'claude-haiku-5-5', 'claude-opus-5-5'];
const aesKey = () => crypto.createHash('sha256').update(`${env('SESSION_SECRET')}:anthropic-key`).digest();

export function encryptText(plain) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', aesKey(), iv);
  const enc = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return [iv, c.getAuthTag(), enc].map(b => b.toString('base64url')).join('.');
}

export function decryptText(blob) {
  try {
    const [iv, tag, enc] = String(blob).split('.').map(s => Buffer.from(s, 'base64url'));
    const d = crypto.createDecipheriv('aes-256-gcm', aesKey(), iv);
    d.setAuthTag(tag);
    return Buffer.concat([d.update(enc), d.final()]).toString('utf8');
  } catch (_) { return null; }
}

// 키는 교사 계정에 1번 저장(t_key), 켜기/끄기와 횟수는 수업마다
export function classAi(c) {
  const apiKey = c.t_key ? decryptText(c.t_key) : null;
  return {
    apiKey,
    enabled: c.ai_enabled === true,
    reviewMode: c.review_mode !== false,
    model: MODELS.includes(c.t_model) ? c.t_model : MODELS[0],
    limit: Math.min(100, Math.max(1, Number(c.feedback_limit) || 10))
  };
}
export const keyHint = (enc) => { const k = enc ? decryptText(enc) : null; return k ? `…${k.slice(-4)}` : ''; };

// ---------- 개인정보로 보이는 글 가리기 ----------
// 학생이 실수로 쓴 전화번호·주민등록번호·이메일·계좌처럼 보이는 숫자를 저장·AI 전송 전에 가린다.
const PII = [
  [/\b\d{6}\s*-\s*[1-8]\d{6}\b/g, '[주민등록번호 가림]'],
  [/(?:\+?82[-\s]?)?0?1[016789][-\s.]?\d{3,4}[-\s.]?\d{4}/g, '[전화번호 가림]'],
  [/\b0\d{1,2}[-\s.]\d{3,4}[-\s.]\d{4}\b/g, '[전화번호 가림]'],
  [/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[이메일 가림]'],
  [/\b\d{3,6}-\d{2,6}-\d{4,8}\b/g, '[번호 가림]']
];
export function maskPII(text) {
  let out = String(text ?? ''), hit = false;
  for (const [re, rep] of PII) out = out.replace(re, () => { hit = true; return rep; });
  return { text: out, hit };
}
export function maskDeep(v) {
  let hit = false;
  const walk = (x) => {
    if (typeof x === 'string') { const m = maskPII(x); hit ||= m.hit; return m.text; }
    if (Array.isArray(x)) return x.map(walk);
    if (x && typeof x === 'object') { const o = {}; for (const k in x) o[k] = walk(x[k]); return o; }
    return x;
  };
  return { value: walk(v), hit };
}

// Claude 5.x 모델은 생각(thinking)이 기본으로 켜져 있고, 생각한 토큰도 max_tokens에 들어간다.
// 짧은 답만 필요하므로 생각을 끄고, 모델이 끄기를 받지 않으면 생각할 여유를 더 주어 다시 묻는다.
export async function callClaude({ apiKey, model, system, user, maxTokens = 700 }) {
  const ask = (extra) => fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model, system, messages: [{ role: 'user', content: user }], ...extra })
  });
  let resp = await ask({ max_tokens: maxTokens, thinking: { type: 'disabled' } });
  if (resp.status === 400) {
    const t = await resp.clone().text();
    if (/thinking/i.test(t)) resp = await ask({ max_tokens: maxTokens + 8000, output_config: { effort: 'low' } });
    if (resp.status === 400 && /effort|output_config/i.test(await resp.clone().text())) resp = await ask({ max_tokens: maxTokens + 8000 });
  }
  if (!resp.ok) {
    const t = (await resp.text()).slice(0, 300);
    console.error('anthropic', resp.status, t);
    const why = resp.status === 401 ? 'API 키가 올바르지 않습니다.'
      : resp.status === 429 ? '요청이 많거나 사용 한도에 걸렸습니다.'
      : resp.status === 404 ? '선택한 모델을 쓸 수 없습니다.'
      : resp.status === 400 && /credit/i.test(t) ? 'API 크레딧이 부족합니다.'
      : `Claude API 오류(${resp.status})`;
    throw new HttpError(502, why);
  }
  const data = await resp.json();
  const text = (data.content || []).filter(c => c.type === 'text').map(c => c.text).join('\n').trim();
  if (!text) {
    console.error('anthropic empty', data.stop_reason, model);
    throw new HttpError(502, 'AI가 답을 끝까지 만들지 못했습니다. 잠시 뒤 다시 눌러 주세요.');
  }
  return text;
}

// ---------- AI 발열 설계자 공통 상수 ----------
export const STEP_IDS = ['e', 'a', 'b', 'bc', 'c', 'f'];
export const GOAL_IDS = ['ramen', 'egg', 'warm'];
export const classSteps = (c) => {
  const s = Array.isArray(c.steps) ? c.steps.filter(x => STEP_IDS.includes(x)) : STEP_IDS;
  return STEP_IDS.filter(x => s.includes(x));        // 순서는 문서의 차시 순서로 고정
};
export const classGoal = (c) => (GOAL_IDS.includes(c.goal) ? c.goal : 'ramen');

// 작은 JSON만 받는다(깊이·길이 제한)
export function tidy(v, depth = 0) {
  if (depth > 4) return null;
  if (v === null || typeof v === 'boolean') return v;
  if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v * 100) / 100 : null;
  if (typeof v === 'string') return v.slice(0, 2000);
  if (Array.isArray(v)) return v.slice(0, 40).map(x => tidy(x, depth + 1));
  if (typeof v === 'object') {
    const o = {};
    Object.keys(v).slice(0, 40).forEach(k => { o[String(k).slice(0, 30)] = tidy(v[k], depth + 1); });
    return o;
  }
  return null;
}
