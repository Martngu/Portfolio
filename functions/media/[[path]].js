export async function onRequestGet({ request, env, params }) {
  const key = [].concat(params.path).join('/');
  // Video players (Safari especially) ask for parts of a file, so they can start fast and skip around.
  const m = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range') || '');
  let range, size;
  if (m && (m[1] || m[2])) {
    const info = await env.MEDIA.head(key);
    if (!info) return new Response('Not found', { status: 404 });
    size = info.size;
    const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
    const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
    if (start >= size || start > end) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } });
    range = { offset: start, length: end - start + 1 };
  }
  const o = await env.MEDIA.get(key, range ? { range } : undefined);
  if (!o) return new Response('Not found', { status: 404 });
  const h = new Headers({ 'cache-control': 'public, max-age=31536000, immutable', 'content-type': o.httpMetadata?.contentType || 'application/octet-stream', 'accept-ranges': 'bytes' });
  if (o.httpMetadata?.contentType === 'image/svg+xml') h.set('content-security-policy', "default-src 'none'; style-src 'unsafe-inline'");
  if (!range) return new Response(o.body, { headers: h });
  h.set('content-range', `bytes ${range.offset}-${range.offset + range.length - 1}/${size}`);
  h.set('content-length', String(range.length));
  return new Response(o.body, { status: 206, headers: h });
}
