# REQUESTS.md — the owner's request log (a chain across sessions)

**Rule (set by the owner, applies to every session):** every single request the owner makes is added here, with a status.
If a request is not finished, list its remaining steps as milestones right under it. The next session reads this file
FIRST, continues unfinished milestones, then appends new requests below. Never delete entries; only update status.
Statuses: DONE · PARTIAL · TODO · UNVERIFIED-LIVE (built and tested locally, not yet confirmed on the real site).

---
## R1 — Optimise, lock login to martin.nguyen.hkn@gmail.com, slow profile picture — DONE
- Email lock (`ALLOWED_EMAIL`, default his email) on register + login; register-once; optional `SETUP_CODE`.
- Client-side image resize on upload; hero image preload; `_headers` caching.
- Owner still has to compress `assets/images/profile.jpg` (<200 KB) himself (file was not in the zip).

## R2 — Cloudflare setup help (D1, R2, SETUP_CODE, wrangler.toml, how to register) — DONE
- D1 `portfolio-db` created + schema run; id `cf1f8f21-49cc-4094-b7e1-4d8faa7b022d` is in `wrangler.toml`.

## R3 — Cards vanished in edit mode; wanted select / drag / open / edit inside card, YouTube + Read more buttons — DONE
- Hardened `enter()` (error toast, cards forced visible). Owner later confirmed cards show in edit mode.

## R4 — Change password; explain SETUP_CODE; this handover/milestone rule — DONE
- `functions/api/auth/password.js` + Password dialog.

## R5 — UX overhaul: Read more broken, messy sidebar, no visible Save, want git-like change log, compact cards, select + "open to edit inside", edit Read more page on the page itself — UNVERIFIED-LIVE
- M10 /p/<slug> redirect fix · M11 compact cards + centered editor · M12 inline page editor · M13 `/changelog` page. (See MILESTONES.md)
- Remaining: owner must push, hard refresh, and confirm /p/<slug> works live.

## R6 — Version number in edit mode; optional "Coming soon" blur for any card; hide cards (invisible to visitors, visible to owner) instead of deleting — UNVERIFIED-LIVE
- [x] Build + content version shown in edit bar (`v4.1 · saved #N`); build string is `BUILD` in `js/editor.js` — BUMP IT ON EVERY SHIPPED CHANGE.
- [x] Per-card "Blur: ON/off" quick toggle + checkbox in editor; blur CSS now works for every card style.
- [x] Per-card "Visible/Hidden" quick toggle + checkbox; hidden cards stripped server-side for non-owners (`functions/api/content.js`), dimmed with an orange badge for the owner.
- [x] Tested end-to-end with real local wrangler + headless browser: visitor gets 21 cards, owner 22; hidden card shows dimmed in edit mode only; blur toggle works; version updates on Save (#1 → #2).
- [ ] Owner to confirm live.

## R7 — Standing rules (this file's rule above) + "stop before the token cap, work conservatively" — DONE (rules recorded)
- Work in small milestones, update this file + MILESTONES.md + HANDOVER.md BEFORE running out of budget, and ship a zip each time.

## R8 — "See CV" wording; "Under construction" mode for Read more pages (cats image, no background); disabling Read more must not delete content; WYSIWYG editing with live preview; dialog must not jump; image + side text on Read more pages; edit mode must work on pfp / bio / About / Contact / buttons — UNVERIFIED-LIVE
- [x] M15 DONE (build 4.2): "See CV" (about.html); Under-construction toggle (Read more tab + page editor bar; visitors get placeholder + cat image with background removed `assets/images/under-construction.png`; blocks stripped server-side for visitors); unticking Read more only sets `enabled=false` — blocks/slug are KEPT (a note says so).
- [x] M16 DONE (build 4.3): card editor = REAL visitor popup (left) refreshed live while typing + fixed-height form panel docked right (no jumping). Click a part of the popup (title, overview, role…) to jump to its field.
- [x] M17 DONE: image blocks have layout Image only / Image left·text right / Text left·image right; live "Preview — how visitors see it" under image + button blocks on the Read more page editor.
- [x] M18 DONE (build 4.4): edit mode now works on the home hero, About and Contact: click text to type, click an image (e.g. profile picture) to replace it + alt text, click a button/link to change label + URL. Stored in `content.overrides[page]["tag:n"]`, applied for everyone by `js/overrides.js`. Files: `js/overrides.js`, `js/page-editor.js`.
- Not covered (ideas for later): nav bar links, the left social rail (LinkedIn/GitHub), editing the project-page header (it comes from the card), adding brand-new sections to About/Contact. Keys are positional (`p:3` = 4th <p> in <main>): if the HTML structure of a page is changed, old overrides may land on the wrong element.
- STATUS: PARTIAL -> UNVERIFIED-LIVE (all milestones built and tested headlessly; owner must confirm on the live site).
