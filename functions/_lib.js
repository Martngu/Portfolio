// Shared helpers for Pages Functions.
const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const unhex = (s) => new Uint8Array(s.match(/../g).map((h) => parseInt(h, 16)));

export const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers },
  });

export async function hashPassword(password, saltHex) {
  const salt = saltHex ? unhex(saltHex) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  // 100000 is the maximum iteration count Workers allows.
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 100000 }, key, 256);
  return { hash: hex(bits), salt: hex(salt) };
}

export function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

const sha256 = async (s) => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));

export async function createSession(env, userId) {
  const token = hex(crypto.getRandomValues(new Uint8Array(32)));
  const maxAge = 60 * 60 * 24 * 30;
  const exp = Math.floor(Date.now() / 1000) + maxAge;
  await env.DB.prepare('INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)')
    .bind(await sha256(token), userId, exp).run();
  return `sid=${token}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${maxAge}`;
}

function getCookie(request, name) {
  const m = (request.headers.get('cookie') || '').match(new RegExp('(?:^|; )' + name + '=([^;]+)'));
  return m ? m[1] : null;
}

// Returns {id,email} or null.
export async function getUser(request, env) {
  const token = getCookie(request, 'sid');
  if (!token || !/^[0-9a-f]{64}$/.test(token)) return null;
  const now = Math.floor(Date.now() / 1000);
  return env.DB.prepare(
    'SELECT u.id,u.email FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?'
  ).bind(await sha256(token), now).first();
}

export async function destroySession(request, env) {
  const token = getCookie(request, 'sid');
  if (token) await env.DB.prepare('DELETE FROM sessions WHERE token_hash=?').bind(await sha256(token)).run();
  return 'sid=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0';
}

// Write endpoints must send this header (blocks simple cross-site form posts; cookie is SameSite=Strict too).
export const csrfOk = (request) => request.headers.get('x-requested-with') === 'portfolio';

// Admin guard. Returns a Response on failure, or null when OK.
export async function requireAdmin(request, env) {
  if (!csrfOk(request)) return json({ error: 'bad request' }, 400);
  if (!(await getUser(request, env))) return json({ error: 'unauthorized' }, 401);
  return null;
}

// Throttle: 8 failed attempts per 15 min per IP.
export async function throttled(env, request) {
  const ip = request.headers.get('cf-connecting-ip') || 'x';
  const now = Math.floor(Date.now() / 1000);
  const row = await env.DB.prepare('SELECT count,window_start FROM attempts WHERE ip=?').bind(ip).first();
  return !!row && now - row.window_start < 900 && row.count >= 8;
}
export async function recordFail(env, request) {
  const ip = request.headers.get('cf-connecting-ip') || 'x';
  const now = Math.floor(Date.now() / 1000);
  await env.DB.prepare(
    `INSERT INTO attempts(ip,count,window_start) VALUES(?,1,?)
     ON CONFLICT(ip) DO UPDATE SET count = CASE WHEN ?-window_start>=900 THEN 1 ELSE count+1 END,
       window_start = CASE WHEN ?-window_start>=900 THEN ? ELSE window_start END`
  ).bind(ip, now, now, now, now).run();
}
export const clearFails = (env, request) =>
  env.DB.prepare('DELETE FROM attempts WHERE ip=?').bind(request.headers.get('cf-connecting-ip') || 'x').run();

// Only this address may register or log in (override with the ALLOWED_EMAIL variable).
export const allowedEmail = (env) => String(env.ALLOWED_EMAIL || 'martin.nguyen.hkn@gmail.com').trim().toLowerCase();
