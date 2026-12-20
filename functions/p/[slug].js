// /p/<slug> serves the shared project page shell; js/project.js reads the slug from the URL.
// Cloudflare Pages redirects /project.html -> /project ("pretty URLs"); we must follow that
// redirect here, otherwise the browser lands on /project and the page loses its slug.
export async function onRequestGet({ request, env }) {
  let url = new URL('/project.html', request.url);
  for (let i = 0; i < 4; i++) {
    const res = await env.ASSETS.fetch(new Request(url.toString(), { headers: request.headers }));
    if (res.status >= 300 && res.status < 400 && res.headers.get('location')) { url = new URL(res.headers.get('location'), url); continue; }
    return new Response(res.body, { status: res.status, headers: res.headers });
  }
  return new Response('Page not available', { status: 500 });
}
