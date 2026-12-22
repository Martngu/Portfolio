#!/usr/bin/env python3
"""Usage: python scripts/bump-version.py 5.0
Sets BUILD (js/editor.js), V (js/admin.js) and ?v= on every local css/js link in the HTML pages,
so browsers and Cloudflare can never serve a stale copy after a deploy."""
import pathlib, re, sys
v = sys.argv[1]
root = pathlib.Path(__file__).resolve().parent.parent
def sub(path, pattern, repl):
    text = path.read_bytes().decode('utf-8')
    path.write_bytes(re.sub(pattern, repl, text).encode('utf-8'))
for page in root.glob('*.html'):
    sub(page, r'((?:href|src)="/?(?:css|js)/[\w.-]+\.(?:css|js))(?:\?v=[\w.]+)?"', rf'\g<1>?v={v}"')
sub(root / 'js/editor.js', r"var BUILD = '[\w.]+'", f"var BUILD = '{v}'")
sub(root / 'js/admin.js', r"var V = '[\w.]+'", f"var V = '{v}'")
