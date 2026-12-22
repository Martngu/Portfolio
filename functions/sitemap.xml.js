// Sitemap for search engines: the main pages plus every public Read more page.
export async function onRequestGet({ request, env }) {
  const origin = new URL(request.url).origin, paths = ['/', '/about', '/contact'];
  try {
    const row = await env.DB.prepare("SELECT json FROM content WHERE key='site'").first();
    for (const c of (row ? JSON.parse(row.json).cards : [])) {
      const d = c.detail;
      if (d && d.enabled && !d.underConstruction && !c.hidden && !c.comingSoon) paths.push('/p/' + encodeURIComponent(d.slug || c.id));
    }
  } catch { /* no database yet: main pages only */ }
  const body = '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
    paths.map((p) => '<url><loc>' + origin + p + '</loc></url>').join('') + '</urlset>';
  return new Response(body, { headers: { 'content-type': 'application/xml', 'cache-control': 'public, max-age=3600' } });
}
