// /p/<slug> serves the shared project page shell; js/project.js reads the slug from the URL.
// Cloudflare Pages redirects /project.html -> /project ("pretty URLs"); we must follow that
// redirect here, otherwise the browser lands on /project and the page loses its slug.
// Give each Read more page its own title, description and address for search engines and link previews.
async function withMeta(res, request, env) {
  try {
    const u = new URL(request.url), slug = decodeURIComponent(u.pathname.split('/')[2] || '');
    const row = await env.DB.prepare("SELECT json FROM content WHERE key='site'").first();
    const c = row && JSON.parse(row.json).cards.find((x) => x.detail && x.detail.enabled && !x.hidden && (x.detail.slug || x.id) === slug);
    if (!c || c.comingSoon) return res;
    const title = 'About ' + (c.title || 'Project') + ' — Martin Nguyen', desc = String(c.desc || '').slice(0, 200);
    const set = (v) => ({ element: (e) => { e.setAttribute('content', v); } });
    let r = new HTMLRewriter()
      .on('title', { element: (e) => { e.setInnerContent(title); } })
      .on('meta[property="og:title"], meta[name="twitter:title"]', set(title))
      .on('meta[property="og:url"]', set(u.origin + u.pathname))
      .on('head', { element: (e) => { e.append('<link rel="canonical" href="' + encodeURI(u.origin + decodeURI(u.pathname)).replace(/"/g, '%22') + '">', { html: true }); } });
    if (desc) r = r.on('meta[name="description"], meta[property="og:description"], meta[name="twitter:description"]', set(desc));
    return r.transform(res);
  } catch { return res; }
}
export async function onRequestGet({ request, env }) {
  let url = new URL('/project.html', request.url);
  for (let i = 0; i < 4; i++) {
    const res = await env.ASSETS.fetch(new Request(url.toString(), { headers: request.headers }));
    if (res.status >= 300 && res.status < 400 && res.headers.get('location')) { url = new URL(res.headers.get('location'), url); continue; }
    return withMeta(new Response(res.body, { status: res.status, headers: res.headers }), request, env);
  }
  return new Response('Page not available', { status: 500 });
}
