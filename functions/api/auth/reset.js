import { json, csrfOk, allowedEmail, hashPassword, safeEqual, createSession, throttled, recordFail, clearFails, ensureResets, sha256 } from '../../_lib.js';
// Sets a new password using either the emailed one-time code or the SETUP_CODE secret.
export async function onRequestPost({ request, env }) {
  if (!csrfOk(request)) return json({ error: 'bad request' }, 400);
  // Separate failure counter, so a locked-out login can still be recovered.
  if (await throttled(env, request, 'r:')) return json({ error: 'Too many attempts. Try again in 15 minutes.' }, 429);
  let b; try { b = await request.json(); } catch { return json({ error: 'bad json' }, 400); }
  const next = String(b.next || '');
  if (next.length < 10) return json({ error: 'New password must be at least 10 characters.' }, 400);
  const email = String(b.email || '').trim().toLowerCase();
  const code = String(b.code || '').trim();
  const u = email === allowedEmail(env) ? await env.DB.prepare('SELECT id FROM users WHERE email=?').bind(email).first() : null;
  let ok = false;
  if (u && code) {
    const setup = String(env.SETUP_CODE || '');
    ok = setup.length >= 8 && safeEqual(code, setup);
    if (!ok) {
      await ensureResets(env);
      // Counting the try and reading the hash in one statement: each emailed code allows 5 guesses.
      const row = await env.DB.prepare('UPDATE resets SET tries=tries+1 WHERE id=1 AND tries<5 AND expires_at>? RETURNING code_hash')
        .bind(Math.floor(Date.now() / 1000)).first();
      ok = !!row && safeEqual(await sha256(code.toUpperCase().replace(/[\s-]/g, '')), row.code_hash);
    }
  }
  if (!ok) { await recordFail(env, request, 'r:'); return json({ error: 'That code is wrong or has expired.' }, 403); }
  const n = await hashPassword(next);
  await env.DB.prepare('UPDATE users SET pass_hash=?, salt=? WHERE id=?').bind(n.hash, n.salt, u.id).run();
  await env.DB.prepare('DELETE FROM sessions WHERE user_id=?').bind(u.id).run();
  await ensureResets(env);
  await env.DB.prepare('DELETE FROM resets').run();
  await clearFails(env, request);
  await clearFails(env, request, 'r:');
  return json({ ok: true }, 200, { 'set-cookie': await createSession(env, u.id) });
}
