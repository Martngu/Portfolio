#!/usr/bin/env python3
"""Generates project.html from index.html (same head/nav/footer, new <main>). Re-run if the nav/footer in index.html changes."""
import re
s = open('index.html', encoding='utf8').read()
main = '''<main class="page-content project-page">
      <div class="container">
        <nav class="breadcrumb" aria-label="Breadcrumb"><ol id="crumbs"><li>Home</li></ol></nav>
        <article id="project"><p class="pp-text">Loading…</p></article>
      </div>
    </main>'''
s = re.sub(r'<main class="page-content">.*?</main>', main, s, flags=re.S)
# scripts: replace the index-only scripts
s = re.sub(r'\s*<script src="js/content-loader.js"></script>', '', s)
s = re.sub(r'\s*<script src="js/cards.js"></script>', '', s)
s = re.sub(r'\s*<script src="js/admin.js"></script>', '\n    <script src="js/admin.js"></script>\n    <script src="js/project.js"></script>', s)
s = s.replace('<link rel="stylesheet" href="css/cards.css" />', '<link rel="stylesheet" href="css/cards.css" />\n    <link rel="stylesheet" href="css/project.css" />')
s = re.sub(r'<link rel="canonical"[^>]*>', '', s)
s = s.replace('<title>', '<meta name="robots" content="index,follow" />\n    <title>', 1)
# make every relative URL absolute (page lives at /p/<slug>)
def fix(m):
    a, q, u = m.group(1), m.group(2), m.group(3)
    if re.match(r'(https?:|//|/|#|mailto:|tel:|data:|javascript:)', u): return m.group(0)
    u = {'index.html': '/', 'about.html': '/about', 'contact.html': '/contact'}.get(u, '/' + u)
    return f'{a}={q}{u}{q}'
s = re.sub(r'\b(href|src)=(["\'])([^"\']*)\2', fix, s)
open('project.html', 'w', encoding='utf8').write(s)
print('project.html', len(s))
