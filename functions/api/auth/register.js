import { json, hashPassword, createSession, csrfOk, safeEqual, allowedEmail } from '../../_lib.js';
// Works exactly once: the INSERT only succeeds while the users table is empty.
export async function onRequestPost({ request, env }) {
  if (!csrfOk(request)) return json({ error: 'bad request' }, 400);
  let b; try { b = await request.json(); } catch { return json({ error: 'bad json' }, 400); }
  const email = String(b.email || '').trim().toLowerCase();
  const password = String(b.password || '');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 254) return json({ error: 'Enter a valid email.' }, 400);
  if (email !== allowedEmail(env)) return json({ error: 'This email is not allowed to register.' }, 403);
  if (password.length < 10) return json({ error: 'Password must be at least 10 characters.' }, 400);
  if (env.SETUP_CODE && !safeEqual(String(b.code || ''), String(env.SETUP_CODE))) return json({ error: 'Wrong setup code.' }, 403);
  const { hash, salt } = await hashPassword(password);
  const r = await env.DB.prepare(
    'INSERT INTO users(email,pass_hash,salt,created_at) SELECT ?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM users)'
  ).bind(email, hash, salt, Math.floor(Date.now() / 1000)).run();
  if (!r.meta.changes) return json({ error: 'Registration is closed.' }, 403);
  const u = await env.DB.prepare('SELECT id FROM users WHERE email=?').bind(email).first();
  return json({ ok: true }, 200, { 'set-cookie': await createSession(env, u.id) });
}
