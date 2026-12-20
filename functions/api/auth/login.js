import { json, hashPassword, createSession, csrfOk, safeEqual, throttled, recordFail, clearFails, allowedEmail } from '../../_lib.js';
export async function onRequestPost({ request, env }) {
  if (!csrfOk(request)) return json({ error: 'bad request' }, 400);
  if (await throttled(env, request)) return json({ error: 'Too many attempts. Try again in 15 minutes.' }, 429);
  let b; try { b = await request.json(); } catch { return json({ error: 'bad json' }, 400); }
  const email = String(b.email || '').trim().toLowerCase();
  if (email !== allowedEmail(env)) { await recordFail(env, request); return json({ error: 'Wrong email or password.' }, 401); }
  const u = await env.DB.prepare('SELECT id,pass_hash,salt FROM users WHERE email=?').bind(email).first();
  // Always hash, so timing doesn't reveal whether the email exists.
  const { hash } = await hashPassword(String(b.password || ''), u ? u.salt : '00'.repeat(16));
  if (!u || !safeEqual(hash, u.pass_hash)) { await recordFail(env, request); return json({ error: 'Wrong email or password.' }, 401); }
  await clearFails(env, request);
  return json({ ok: true }, 200, { 'set-cookie': await createSession(env, u.id) });
}
