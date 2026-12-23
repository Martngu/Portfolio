import { json, requireAdmin, getUser, hashPassword, safeEqual, createSession, throttled, recordFail, clearFails, ensureResets } from '../../_lib.js';
// Change the owner's login email. Needs the current password; logs out every other session.
export async function onRequestPost({ request, env }) {
  const deny = await requireAdmin(request, env); if (deny) return deny;
  if (await throttled(env, request)) return json({ error: 'Too many attempts. Try again in 15 minutes.' }, 429);
  let b; try { b = await request.json(); } catch { return json({ error: 'bad json' }, 400); }
  const email = String(b.email || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 254) return json({ error: 'Enter a valid email.' }, 400);
  const me = await getUser(request, env);
  const u = await env.DB.prepare('SELECT id,pass_hash,salt FROM users WHERE id=?').bind(me.id).first();
  const { hash } = await hashPassword(String(b.current || ''), u.salt);
  if (!safeEqual(hash, u.pass_hash)) { await recordFail(env, request); return json({ error: 'Current password is wrong.' }, 403); }
  await clearFails(env, request);
  await env.DB.prepare('UPDATE users SET email=? WHERE id=?').bind(email, u.id).run();
  await env.DB.prepare('DELETE FROM sessions WHERE user_id=?').bind(u.id).run();
  await ensureResets(env);
  await env.DB.prepare('DELETE FROM resets').run();   // a code sent to the old address must stop working
  return json({ ok: true, email }, 200, { 'set-cookie': await createSession(env, u.id) });
}
