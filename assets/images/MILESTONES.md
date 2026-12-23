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
- [x] **M10 Read more routing fix** — `functions/p/[slug].js` now follows Cloudflare's `/project.html -> /project` redirect (was the likely reason /p/<slug> pages failed on the live site).
- [x] **M11 Edit mode v2 (home)** — compact cards (2-line description), click = select, double-click / "Open & edit this card" = big centered editor with sections (Card · Popup details · Buttons & video · Read more page), Prev/Next card, Save in dialog footer + bottom bar (pulses when unsaved). Tabs and Password are dialogs too. Sidebar drawer removed.
- [x] **M12 Inline Read more page editor** — on /p/<slug>, "Edit mode" edits blocks right on the page (`js/project-editor.js`): add/move/delete blocks, heading/text/image/gallery/YouTube/button/list/quote/divider, upload, Save/Discard/Edit card details/History. Card editor's "Read more page" tab saves then jumps there.
- [x] **M13 Change log** — every Save is recorded (summary + snapshot, last 60) in D1 table `changelog` (auto-created). `/changelog` page (owner only) lists versions with Restore. API: `functions/api/changelog.js`, helpers in `_lib.js`.
- Tested with REAL `wrangler pages dev` (local D1): email lock, setup code, register-once, saves, changelog, restore, change password, /p route, /changelog. Browser UI tested headless with mocked API.
- [ ] **Next (optional)**: edit hero/About/Contact text in browser; server-rendered /p pages for SEO; undo inside editor; fix duplicated first chip on read-more page header (tag + role are the same text).
- [x] **M14 (R6)** version in edit bar, blur toggle for all cards, hide-from-visitors flag (server strips hidden cards for non-owners). [x] M14b e2e tested locally. [ ] M14c owner confirms on live site.
- [x] M15 See CV + under construction · [x] M16 live-preview split editor · [x] M17 side-text images + previews (build 4.3). [ ] M18 page/hero/About/Contact editing (pfp, bio, buttons) — see REQUESTS.md R8.
- [x] M18 page/hero/About/Contact editing (build 4.4).
- [~] M19–M25 (R9) partly built, untested — see REQUESTS.md R9. [ ] Owner to confirm R8 live.
- [x] M19–M25 (R9) finished and headless-tested, build 4.6. [ ] Owner to confirm R8 + R9 on the live site.
- [x] M26–M34 (R11) built, build 4.8. [ ] Owner confirms on live site (esp. M31 blur-hiding and undo on Read more pages).
- [x] M35–M38 (R13) cache fix, password reset, matrix logo, cap-warning rule (build 4.9). [ ] Owner confirms live.
