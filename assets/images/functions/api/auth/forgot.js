import { json, csrfOk, ensureResets, newResetCode, sha256 } from '../../_lib.js';
// Emails a one-time reset code to the owner. Needs the RESEND_API_KEY secret. Max one email per 2 minutes.
export async function onRequestPost({ request, env }) {
  if (!csrfOk(request)) return json({ error: 'bad request' }, 400);
  let b; try { b = await request.json(); } catch { return json({ error: 'bad json' }, 400); }
  if (!env.RESEND_API_KEY) return json({ error: 'Email reset is not set up. Enter your setup code instead.' }, 501);
  const email = String(b.email || '').trim().toLowerCase();
  // Same answer for wrong addresses, and the code only ever goes to the owner's address.
  const owner = await env.DB.prepare('SELECT id FROM users WHERE email=?').bind(email).first();
  if (!owner) return json({ ok: true });
  await ensureResets(env);
  const now = Math.floor(Date.now() / 1000);
  const row = await env.DB.prepare('SELECT created_at FROM resets WHERE id=1').first();
  if (row && now - row.created_at < 120) return json({ ok: true });
  const code = newResetCode();
  await env.DB.prepare('INSERT OR REPLACE INTO resets(id,code_hash,expires_at,created_at,tries) VALUES(1,?,?,?,0)')
    .bind(await sha256(code), now + 900, now).run();
  let sent = false;
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: 'Bearer ' + env.RESEND_API_KEY, 'content-type': 'application/json' },
      body: JSON.stringify({
        from: env.MAIL_FROM || 'Portfolio <onboarding@resend.dev>', to: [email], subject: 'Your portfolio reset code',
        text: 'Reset code: ' + code + '\n\nIt works once and expires in 15 minutes. If you did not ask for it, ignore this email.',
      }),
    });
    sent = r.ok;
  } catch { sent = false; }
  if (!sent) { await env.DB.prepare('DELETE FROM resets').run(); return json({ error: 'The email could not be sent. Use your setup code instead.' }, 502); }
  return json({ ok: true });
}
