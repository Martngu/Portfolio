# Milestones

Stack: static site (existing HTML/CSS/JS) on **Cloudflare Pages** + **Pages Functions** (`/functions`) + **D1** (database) + **R2** (image uploads). No framework, no build step.

Status legend: [ ] todo, [~] in progress, [x] done. Update this file at the end of every milestone.

- [x] **M0 Docs & scaffold** — MILESTONES.md, HANDOVER.md, wrangler.toml, schema.sql, README.md.
- [x] **M1 Auth** — `/api/auth/{status,register,login,logout}`. Register works exactly once (first user wins; optional `SETUP_CODE` secret). PBKDF2 hashing, HttpOnly session cookie. Green hidden "Login" tab (bottom-left edge, slides out on hover) + login/register modal (`js/admin.js`, `css/admin.css`).
- [x] **M2 Content model + public renderer** — `scripts/extract-seed.js` turns the 22 existing cards into `seed/content.json`. `GET /api/content`. `js/content-loader.js` re-renders tabs/cards from DB if present; static HTML stays as fallback. `cards.js` waits for `window.__portfolioReady`.
- [x] **M3 Edit mode + card editing** — "Edit mode" nav tab (only when logged in). Drawer editor for every card field. `PUT /api/content` saves the whole document. Save / Discard bar.
- [x] **M4 Add / delete / duplicate / reorder / move between tabs; manage tabs** (add, rename, reorder, delete).
- [x] **M5 Buttons + images** — modular buttons per card (YouTube, download, external, custom). Image upload to R2 (`POST /api/upload`, served by `/media/*`). Modal renders all buttons.
- [x] **M6 Read more pages** — per-card "Read more" toggle. `/p/<slug>` page (`project.html`) built from blocks (heading, text, image, gallery, video, button, list, divider). Block editor in edit mode. Breadcrumb: `Home › <Card> › About <Card>`.
- [~] **M7 Polish & hardening** — DONE: login rate limit, README deploy guide, `_routes.json`, page-heading editing, local e2e tests. DONE (session 2): email lock (ALLOWED_EMAIL, default martin.nguyen.hkn@gmail.com), client-side image resize on upload (editor.js `shrink`), hero image preload/priority, `_headers` caching. TODO (optional): edit hero / About / Contact texts in browser, SEO (server-rendered /p pages), undo history.

Definition of done for each milestone: works locally with `npx wrangler pages dev`, public site unchanged for visitors, no console errors.
- [x] **M8 Session 2 fixes** — email lock (ALLOWED_EMAIL), image resize on upload, hero image priority + `_headers`, D1 id filled in `wrangler.toml`, change password (`/api/auth/password` + "Password" button in edit bar), edit-mode hardening (clear error toast if seed content fails, cards forced visible). Headless-tested: enter edit mode, drag reorder, open drawer, add-button + read-more controls present.
- [ ] **M9 Verify on live Cloudflare** — owner pushes, registers (email + password + SETUP_CODE secret), tests edit/save/upload. If cards vanish in edit mode, the toast now shows why; send that message.
