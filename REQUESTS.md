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

## R9 — Show the card + overview while editing; harder Delete + 30-day archive; obvious edit mode; Preview as visitor; Read more button; highlighting; text next to an image — DONE (build 4.6), UNVERIFIED-LIVE
All tested headlessly (mocked API) in session 8:
- [x] M19 Card tab shows the real front card on a stage; other tabs show the visitor popup; bar button "Cards: Compact / Full text".
- [x] M20 Delete only via "Danger zone" in the Card tab (type DELETE) → Archive (30 days; bar "Archive" dialog: Restore / Delete forever; server purges >30 days and hides archive from visitors).
- [x] M21 Green screen border + "EDIT MODE" ribbon on home, Read more pages and About/Contact (`ED.frame()`).
- [x] M22 "👁 Preview as visitor" on home, Read more pages and About/Contact (unsaved draft; "← Back to editing" / Save in the preview pill).
- [x] M23 Read more button: works — appears in the popup when the card has "Give this card its own page" ticked AND was saved, and the card is not "Coming soon" (coming-soon cards hide all buttons). Not shown on the card front (only in the popup).
- [x] M24 Highlighting: `**word**` + "✨ Highlight selected words" button in popup overview/contributions and in Read more text/list/quote/side-text; words in "Programs used" glow automatically.
- [x] M25 "Image + text" block (side by side, WYSIWYG in the editor, layout buttons at the top of every image block). Note: an image block with no image yet shows nothing to visitors.
- Remaining: owner confirms live.

## R10 — Standing rule: stop at the token limit — DONE (recorded)
The owner is upset that a session went over the token limit. RULE: the moment you are near the limit — at ANY point, even mid-task — STOP, tell the owner plainly you are near the limit, and write/update the handover (REQUESTS.md, MILESTONES.md, HANDOVER.md) and ship the zip. Do not start another big patch when budget is low. Prefer many small, tested steps over one giant script. Keep this rule in every future handover.

## R11 — Gentler edit-mode indicator; "under construction" reminder in edit mode; static (non-jumping) bar; Undo/Redo (Ctrl+Z / Ctrl+Y); Read more button visible in popup (even on Coming-soon cards); real hiding for "Coming soon" blur (right-click → open image bypasses blur); Buttons tab shows ALL existing buttons incl. YouTube + per-button "Coming soon" toggle; explain/show auto-highlighted words; professional CV wording ("View my CV") — IN PROGRESS
- [x] M26 DONE (4.7): gentle top line + small label instead of a thick border.
- [x] M27 DONE (4.8; chips tested, Read-more-page banner syntax-checked only): Reminders: chips on cards in edit mode (📄 Read more / 🚧 Under construction); banner on the Read more page editor when Under construction is ON.
- [x] M28 DONE (4.7): fixed-width status/version/save so the bar no longer shifts.
- [x] M29 DONE (4.8; home tested headless; Read more editor code written but only syntax-checked): Undo / Redo: bar buttons + Ctrl+Z / Ctrl+Y (home + Read more editor; About/Contact use browser undo for text only).
- [x] M30 DONE (4.7, cards.js; headless test pending): Read more button also in popup of Coming-soon cards.
- [x] M31 DONE (4.7, content.js + assets/images/coming-soon.svg; real-server test pending). NOTE: the old image file stays on the server — a visitor who already knows its URL could still open it; for real secrecy upload a different image. Blur = real: visitors receive a placeholder instead of the real thumbnail/video/URLs of Coming-soon cards (server-side), so "open image in new tab" no longer reveals it.
- [x] M32 DONE (4.8, headless-tested): Buttons tab redesign: list every popup button (YouTube video + custom buttons), each with Coming-soon toggle; popup shows disabled "… — Coming Soon" placeholder.
- [x] M33 DONE (4.8): Highlight explanation: show which words auto-glow (from "Programs used") + what happens when retyped.
- [x] M34 DONE (4.7): About page button says "View my CV".
- R11 caveats: M31 (visitors get a placeholder instead of real thumbnail/video/URLs of Coming-soon cards) is code-only on the server (`functions/api/content.js`) — verify on the live site in a private window. About/Contact have no draft-level undo (only the browser's own undo while typing). The 'View Project' vs 'Thales Group' label mismatch the owner noticed in a screenshot was not reproduced — if it persists, check `data-ext-label` in `js/content-loader.js` buildCard and `extLabel` in `js/cards.js`.

## R12 — Standing rules: always state the version number; do not re-send the assets folder — DONE (recorded, build 4.8)
- ALWAYS tell the owner the current version number (`BUILD` in `js/editor.js`, shown in the edit bar as `vX.Y`) in every reply that ships files, and say what changed in that version.
- The zip must NOT include the `assets/` folder, unless the owner adds something new or a NEW asset file is created for him (then include ONLY that new file, and say so). Build the zip with: `zip -qr ... portfolio-editor -x 'portfolio-editor/assets/*'`.
- Assets already delivered (must stay in his repo, don't resend): `assets/images/under-construction.png` (v4.2), `assets/images/coming-soon.svg` (v4.8). His own files (`profile.jpg`, `cv.pdf`, card thumbnails) are his and were never in my zip.

## R13 — Live site stuck on 4.6 / thick border; forgot-password reset by emailed code; organic breathing matrix logo; warn before the usage cap and write that into handover/manual — DONE (build 4.9), UNVERIFIED-LIVE
- [x] M35 Stale cached scripts fixed (versioned URLs + no-cache). Border was the old 4.6 script; 4.8+ has the thin top line. Label moved off the logo; edit bar no longer wraps on desktop.
- [x] M36 Forgot password: emailed one-time code (needs `RESEND_API_KEY`) or setup code. See README.
- [x] M37 New logo (`js/logo.js`).
- [x] M38 Cap-warning rule added to HANDOVER.md and README.md.
- [ ] Owner: push, confirm the bar says v4.9, try the reset.

## R14 — Logo: not letters; futuristic, game pause-menu feel that fits him — DONE (build 5.0), UNVERIFIED-LIVE
- [ ] Owner to approve the look.

## R15 — (5.0 session) — IN PROGRESS
Owner's words matter here: do a few steps at a time; hand over before the usage cap; NEVER overwrite his text (suggest wording in chat only).
- [x] M39 (5.1, tested) Stay in edit mode across pages (Read more -> back currently drops it).
- [x] M40 (5.1, tested) Logo: hexagonal HUD glyph like his 3 reference images (segmented brackets, dotted lines), NOT blue (keep green), NOT a Sims-like crystal/diamond; 2D or faux-3D, glyph-like, keep it "alive". Also redo the collect-10-orbs animation (looks "AI-ish" and out of place).
- [x] M41 (5.1, tested) Popup media: choose video / image / GIF, editable (YouTube ID currently only editable under Buttons tab; hardcoded ones must be editable). Explain "Watch on YouTube" vs embedded video.
- [x] M42 (field already existed; label clarified) Card thumbnail: allow still image or GIF instead of the video preview (currently seems tied to button/card).
- [x] M43 (built 5.2) Read more: YouTube / GIF block with text beside it (like image+text).
- [x] M44 (built 5.3) Read more header facts (e.g. "3 months", "PC (Windows)"): own tab listing all, show/hide, rename labels, edit values, add new.
- [ ] M45 Anything hardcoded/highlighted on the site but not shown in the editor must become editable.
- [~] M46 (5.4: fixed wrong canonical domain, sitemap, robots, structured data, per-page titles; image compression still open) Code-only SEO (being found on Google) + lightweight loading. Note profile.jpg is 20 MB.

## R16 — Popup video/picture and "Watch on YouTube" button must be separate, with "add same video as button" — DONE (5.5), UNVERIFIED-LIVE

## R17 — (after 5.5)
- [ ] M47 Page facts tab tidier. M48 styled scrollbars in edit mode. M49 editor tab strip must fit (no sideways scroll), less scrolling.
- [ ] M50 Read more: ask to save before leaving (turning the page ON saves without asking); coming back reopens the same card/tab, never loses the tick.
- [ ] M51 Hero label "Game Designer & Audio Designer" (and similar labels) editable.
- [ ] M52 (optional) "Changes" view of everything unsaved, git-like. M53 style the 1/10 orb counter.

## R18 — Words highlighted in green are not shown as highlighted in the editor (asked twice); "did you optimise anything?" — DONE (5.7), UNVERIFIED-LIVE
- [x] About page: a saved text edit erased the green words / italics. `js/overrides.js` now re-applies them (also to edits saved earlier, where the highlighted words are unchanged).
- [x] Card popup + Read more text boxes now show highlighted words in green (`showGreen` in `js/editor.js`).
- Optimisation: answered; nothing new optimised in 5.7. R17 is still open.

## R19 (build 5.8) — DONE, UNVERIFIED-LIVE
- [x] Cards flashed while typing: redraw only when something visible on a card changes; loaded pictures and videos are reused.
- [x] Read more tick "unsaved": edit mode could start before /api/content arrived and load the ORIGINAL seed content (saving then overwrote real edits). It now waits, and refuses to start if loading fails.
- [x] Changes review (old/new, per-item undo on home + Read more) shown when pressing Save (`review` in js/editor.js).
- [x] Logo pulses on click.
- [x] Compressed 5 images in assets/images (same names). Owner removed the unused mp4.

## R20 (build 5.9) — DONE, UNVERIFIED-LIVE
- [x] "Changes" button (all editor bars): unsaved changes + earlier saves.
- [x] Read more page: "Edit card details" / "Edit page facts" open a side panel on the same page, previewed live.
- [x] Read more description editable on the page (`detail.lead`, this page only; empty = card description).
- [x] (5.10) The two buttons are now one "Edit details" button with two tabs in the side panel.

## R21 (build 5.11) — DONE, UNVERIFIED-LIVE
- [x] Long GIF-style clips: the image block takes MP4/WebM (max 50 MB). Autoplays muted, loops, slider + sound button.
- [x] YouTube block: optional "Autoplay (muted, loops)".
- `/media/*` now answers Range requests (needed for seeking / Safari).

## R22 (build 5.12) — DONE, UNVERIFIED-LIVE
- [x] Picture/GIF/video/YouTube blocks: size, corners, gap to text, text position, extra wide.

## R23 (build 5.13) — DONE, UNVERIFIED-LIVE
- [x] "Extra wide" replaced by a Row width slider (text column to screen edges). Side text box grows with its text.

## R24 (build 5.14) — DONE, UNVERIFIED-LIVE
- [x] Default playback speed per uploaded video block (0.5× to 3×).

## R25 (build 5.15) — DONE, UNVERIFIED-LIVE
- [x] Speed: presets or a typed value (0.25–4); visitors get a button to switch between it and 1×.

## R26 (build 5.16) — DONE, UNVERIFIED-LIVE
- [x] Single line breaks now show on Read more pages; "- " lines become bullets.

## R27 (build 5.17) — DONE, UNVERIFIED-LIVE
- [x] "Read more" badge on cards that have a page.
- [x] Headings inside text boxes via a Style menu (sizes 1–4, bullet); Heading block has the same 4 sizes.

## R28 (build 5.18) — DONE, UNVERIFIED-LIVE
- [x] Deleting or moving a block no longer redraws the page (no jumping); other redraws keep the scroll position.

## R29 (build 5.19) — DONE, UNVERIFIED-LIVE
- [x] "Back to <project>" floats at the top left of Read more pages instead of sitting at the bottom.

## R30 (build 5.20) — DONE, UNVERIFIED-LIVE
- [x] Edit details panel: more spacing; taller description box that remembers its dragged height per page (this browser).

## R31 (build 5.21) — DONE, UNVERIFIED-LIVE
- [x] Links in text: "Add link" button, [words](address) / [words](address same); underlined, arrow marks new tab. Read more text/lists/quotes/captions and card popup overview/contributions.

## R32 (build 5.22) — DONE, UNVERIFIED-LIVE
- [x] Sound button only when the video has audio; box style for text blocks (team) beside page top; back button position global/per page; big resizable text boxes; links to headings; clickable Unsaved changes; side-by-side review with previous/current choice; preview keeps place; Page weight view; videos load when scrolled near; overridden pictures swap in sooner.

## R33 (build 5.23) — DONE, UNVERIFIED-LIVE
- [x] profile and Eliminator preview pictures as WebP (368→95 KB, 1310→124 KB); saved content with old names is mapped to the new files.

## R34 (build 5.24) — DONE, UNVERIFIED-LIVE
- [x] Page weight: shows where a file is used, Show me, Replace. Rare buttons moved into a More menu.

## R35 (build 5.25) — DONE, UNVERIFIED-LIVE
- [x] No silent image conversion: upload asks Keep original / WebP same size / WebP shrunk to 2000px, showing sizes.

## R36 (build 5.26) — DONE, UNVERIFIED-LIVE
- [x] Edit bar has two tabs, Edit and More (replaces the pop-up More menu).

## R37 (build 5.27) — DONE, UNVERIFIED-LIVE
- [x] No upload question for already-small WebP. Porto da Lua picture replaced with the downscaled WebP; Photoshop card picture replaced with the Timeless poster.

## R38 (build 5.28) — DONE, UNVERIFIED-LIVE
- [x] Photoshop card picture fills the card again (cropped to the title); the popup still shows the whole poster.
- [x] Edit bar is one slim row, Edit/More is a small switch at its left end.
- [x] Page weight wording: says whether a file is the picture on the card or inside the popup.
- [ ] Owner: swing-it card still points at the old .jpg in saved content; use Page weight → Replace…, then Save.

## R39 (build 5.29) — DONE, UNVERIFIED-LIVE
- [x] Version number at the far left of the edit bar.
- [x] Menu under "Edit mode" (hover or ▾): change email, change password, log out.
- [x] New /api/auth/email; login/forgot/reset check the account email.

## R40 (build 5.30) — DONE, UNVERIFIED-LIVE
- [x] Edit bar bigger; Edit/More are two card tabs on top of it. Owner likes it readable: do not shrink it again.
- [x] Swing it uses assets/images/swing-it-card.webp (also replaces R38 open item).
- [x] Photoshop: card = timeless-card.webp (16:9 crop), popup = timeless-poster.webp (whole poster). Saved content is mapped in functions/api/content.js.

## R41 (build 5.31) — DONE, UNVERIFIED-LIVE
- [x] Edit bar never changes size or moves (tabs, state text, button labels). Original button size (owner: the first size was right).
- [x] Undoing / reverting an edit clears "Unsaved changes" (content is compared with the saved version).
- [x] Team / credits box block; boxes placed beside the top are shown there while editing too.
