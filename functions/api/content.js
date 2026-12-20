import { json, requireAdmin, logChange } from '../_lib.js';
// Public read. Returns {content:null} until the first save (site then shows its static HTML).
export async function onRequestGet({ env }) {
  const row = await env.DB.prepare("SELECT json,updated_at FROM content WHERE key='site'").first();
  return json({ content: row ? JSON.parse(row.json) : null, updatedAt: row ? row.updated_at : null },
    200, { 'cache-control': 'no-cache' });
}
// Admin write: replaces the whole document and records a change-log entry.
export async function onRequestPut({ request, env }) {
  const deny = await requireAdmin(request, env); if (deny) return deny;
  const text = await request.text();
  if (text.length > 1_500_000) return json({ error: 'Content too large.' }, 413);
  let c; try { c = JSON.parse(text); } catch { return json({ error: 'bad json' }, 400); }
  if (!c || !Array.isArray(c.tabs) || !Array.isArray(c.cards)) return json({ error: 'invalid content' }, 400);
  const prev = await env.DB.prepare("SELECT json FROM content WHERE key='site'").first();
  let old = null; try { old = prev ? JSON.parse(prev.json) : null; } catch {}
  await env.DB.prepare(
    "INSERT INTO content(key,json,updated_at) VALUES('site',?,?) ON CONFLICT(key) DO UPDATE SET json=excluded.json,updated_at=excluded.updated_at"
  ).bind(text, Math.floor(Date.now() / 1000)).run();
  if (!prev || prev.json !== text) await logChange(env, old, text, c);
  return json({ ok: true });
}
