// /p/<slug> serves the shared project page shell; js/project.js reads the slug from the URL.
export async function onRequestGet({ request, env }) {
  return env.ASSETS.fetch(new URL('/project.html', request.url));
}
