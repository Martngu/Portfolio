export async function onRequestGet({ env, params }) {
  const key = [].concat(params.path).join('/');
  const o = await env.MEDIA.get(key);
  if (!o) return new Response('Not found', { status: 404 });
  const h = new Headers({ 'cache-control': 'public, max-age=31536000, immutable', 'content-type': o.httpMetadata?.contentType || 'application/octet-stream' });
  if (o.httpMetadata?.contentType === 'image/svg+xml') h.set('content-security-policy', "default-src 'none'; style-src 'unsafe-inline'");
  return new Response(o.body, { headers: h });
}
