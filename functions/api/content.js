import { json, requireAdmin, logChange, getUser, currentVersion } from '../_lib.js';
// Public read. Returns {content:null} until the first save (site then shows its static HTML).
// Hidden cards are removed here for everyone except the logged-in owner, so visitors can't even see them in the JSON.
export async function onRequestGet({ request, env }) {
  const row = await env.DB.prepare("SELECT json,updated_at FROM content WHERE key='site'").first();
  // pictures that were converted to smaller WebP files: saved content that still has the old name gets the new one
  const json_ = row && row.json.replace(/(assets\/images\/(?:profile)\.)jpg/g, '$1webp').replace(/(assets\/images\/eliminator-shmup-preview\.)png/g, '$1webp').replace(/assets\/images\/portdo(?: |%20)da(?: |%20)lua(?: |%20)EK\.PNG/g, 'assets/images/portdo-da-lua-ek.webp').replace(/assets\/images\/photoshop-skill\.svg/g, 'assets/images/photoshop-poster.webp').replace(/assets\/images\/swing-it-screenshot\.(?:jpg|webp)/g, 'assets/images/swing-it-card.webp');
  let content = row ? JSON.parse(json_) : null, version = null;
  // the tall Timeless poster: a wide crop on the card, the whole poster in the popup
  for (const c of (content && content.cards) || []) {
    if (!/^\/?assets\/images\/photoshop-poster\.webp$/.test(c.thumb || '')) continue;
    c.thumb = 'assets/images/timeless-card.webp';
    if (!c.youtube && !c.popupImage) { c.media = 'image'; c.popupImage = 'assets/images/timeless-poster.webp'; }
  }
  const owner = await getUser(request, env);
  if (content && !owner) {
    delete content.archive;
    content.cards = content.cards.filter((c) => !c.hidden)
      .map((c) => (c.detail && c.detail.underConstruction ? { ...c, detail: { ...c.detail, blocks: [] } } : c))
      // "Coming soon" = really hidden: visitors never receive the real image, video or link URLs (so "open image in new tab" shows nothing)
      .map((c) => (c.comingSoon ? { ...c, thumb: '/assets/images/coming-soon.svg', youtube: '', popupImage: '', buttons: (c.buttons || []).map((b) => ({ ...b, url: '' })) } : c));
  }
  if (owner) version = await currentVersion(env);
  return json({ content, updatedAt: row ? row.updated_at : null, version }, 200, { 'cache-control': 'private, no-store' });
}
// Admin write: replaces the whole document and records a change-log entry.
export async function onRequestPut({ request, env }) {
  const deny = await requireAdmin(request, env); if (deny) return deny;
  const text = await request.text();
  if (text.length > 1_500_000) return json({ error: 'Content too large.' }, 413);
  let c; try { c = JSON.parse(text); } catch { return json({ error: 'bad json' }, 400); }
  if (!c || !Array.isArray(c.tabs) || !Array.isArray(c.cards)) return json({ error: 'invalid content' }, 400);
  if (Array.isArray(c.archive)) c.archive = c.archive.filter((e) => e && e.card && Date.now() - Number(e.deletedAt || 0) < 30 * 864e5);   // archive keeps deleted cards 30 days
  const text2 = JSON.stringify(c);
  const prev = await env.DB.prepare("SELECT json FROM content WHERE key='site'").first();
  let old = null; try { old = prev ? JSON.parse(prev.json) : null; } catch {}
  await env.DB.prepare(
    "INSERT INTO content(key,json,updated_at) VALUES('site',?,?) ON CONFLICT(key) DO UPDATE SET json=excluded.json,updated_at=excluded.updated_at"
  ).bind(text2, Math.floor(Date.now() / 1000)).run();
  if (!prev || prev.json !== text2) await logChange(env, old, text2, c);
  return json({ ok: true, version: await currentVersion(env) });
}
