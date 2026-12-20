import { json, destroySession, csrfOk } from '../../_lib.js';
export async function onRequestPost({ request, env }) {
  if (!csrfOk(request)) return json({ error: 'bad request' }, 400);
  return json({ ok: true }, 200, { 'set-cookie': await destroySession(request, env) });
}
