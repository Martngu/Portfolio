import { json, requireAdmin, getUser, hashPassword, safeEqual, createSession, throttled, recordFail, clearFails } from '../../_lib.js';
// Change password. Needs the current password; logs out every other session and starts a fresh one.
export async function onRequestPost({ request, env }) {
  const deny = await requireAdmin(request, env); if (deny) return deny;
  if (await throttled(env, request)) return json({ error: 'Too many attempts. Try again in 15 minutes.' }, 429);
  let b; try { b = await request.json(); } catch { return json({ error: 'bad json' }, 400); }
  const next = String(b.next || '');
  if (next.length < 10) return json({ error: 'New password must be at least 10 characters.' }, 400);
  const me = await getUser(request, env);
  const u = await env.DB.prepare('SELECT id,pass_hash,salt FROM users WHERE id=?').bind(me.id).first();
  const { hash } = await hashPassword(String(b.current || ''), u.salt);
  if (!safeEqual(hash, u.pass_hash)) { await recordFail(env, request); return json({ error: 'Current password is wrong.' }, 403); }
  await clearFails(env, request);
  const n = await hashPassword(next);
  await env.DB.prepare('UPDATE users SET pass_hash=?, salt=? WHERE id=?').bind(n.hash, n.salt, u.id).run();
  await env.DB.prepare('DELETE FROM sessions WHERE user_id=?').bind(u.id).run();
  return json({ ok: true }, 200, { 'set-cookie': await createSession(env, u.id) });
}
