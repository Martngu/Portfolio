import { json, requireAdmin, ensureLog, logChange } from '../_lib.js';
// Owner-only. GET = list of saves (newest first). POST {restore:id} = put that version back live.
export async function onRequestGet({ request, env }) {
  const deny = await requireAdmin(request, env); if (deny) return deny;
  await ensureLog(env);
  const { results } = await env.DB.prepare('SELECT id,created_at,summary,length(snapshot) AS size FROM changelog ORDER BY id DESC LIMIT 60').all();
  return json({ entries: results });
}
export async function onRequestPost({ request, env }) {
  const deny = await requireAdmin(request, env); if (deny) return deny;
  let b; try { b = await request.json(); } catch { return json({ error: 'bad json' }, 400); }
  await ensureLog(env);
  const row = await env.DB.prepare('SELECT snapshot FROM changelog WHERE id=?').bind(Number(b.restore) || 0).first();
  if (!row) return json({ error: 'Version not found.' }, 404);
  const prev = await env.DB.prepare("SELECT json FROM content WHERE key='site'").first();
  let old = null; try { old = prev ? JSON.parse(prev.json) : null; } catch {}
  await env.DB.prepare(
    "INSERT INTO content(key,json,updated_at) VALUES('site',?,?) ON CONFLICT(key) DO UPDATE SET json=excluded.json,updated_at=excluded.updated_at"
  ).bind(row.snapshot, Math.floor(Date.now() / 1000)).run();
  await logChange(env, old, row.snapshot, JSON.parse(row.snapshot), 'Restored version #' + Number(b.restore));
  return json({ ok: true });
}
