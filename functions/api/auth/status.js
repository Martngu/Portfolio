import { json, getUser } from '../../_lib.js';
export async function onRequestGet({ request, env }) {
  const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM users').first();
  const user = await getUser(request, env);
  return json({ registered: n.n > 0, loggedIn: !!user, email: user ? user.email : null, needsCode: !!env.SETUP_CODE });
}
