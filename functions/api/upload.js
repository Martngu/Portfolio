import { json, requireAdmin } from '../_lib.js';
const TYPES = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'image/svg+xml': 'svg', 'application/pdf': 'pdf', 'application/zip': 'zip' };
// Admin upload -> R2. Body = raw file bytes, content-type = file type, ?name=original.ext
export async function onRequestPost({ request, env }) {
  const deny = await requireAdmin(request, env); if (deny) return deny;
  const type = (request.headers.get('content-type') || '').split(';')[0];
  const ext = TYPES[type];
  if (!ext) return json({ error: 'File type not allowed.' }, 415);
  const buf = await request.arrayBuffer();
  if (buf.byteLength > 20 * 1024 * 1024) return json({ error: 'Max 20 MB.' }, 413);
  const base = (new URL(request.url).searchParams.get('name') || 'file').replace(/\.[^.]*$/, '').replace(/[^a-z0-9-_]+/gi, '-').slice(0, 40) || 'file';
  const key = `${Date.now().toString(36)}-${base}.${ext}`;
  await env.MEDIA.put(key, buf, { httpMetadata: { contentType: type } });
  return json({ url: '/media/' + key });
}
