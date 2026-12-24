# Portfolio + owner-only browser editor

Static site + Cloudflare Pages Functions + D1 (database) + R2 (images). Visitors see the normal site; only you can log in and edit.

## One-time Cloudflare setup (≈10 min)
1. **D1**: Cloudflare dashboard → Storage & Databases → D1 → *Create database* `portfolio-db`. Open it → *Console* → paste the whole of `schema.sql` → Run. Copy the **Database ID**.
2. **R2**: Storage → R2 → *Create bucket* `portfolio-media` (needs a payment method on file; free tier is plenty).
3. Edit `wrangler.toml`: replace `REPLACE_WITH_YOUR_D1_ID` with the Database ID, and make `name` equal your Pages project name. (When `wrangler.toml` exists, Pages reads bindings from it, not from the dashboard.)
4. *(Recommended)* a setup code so nobody can register before you: `npx wrangler pages secret put SETUP_CODE --project-name <your-pages-project>`.
5. Commit + push to GitHub → Pages redeploys. Add your own `assets/` and `cv.pdf` as before.
6. Open the site, hover the thin **green strip on the left edge** (lower part of the screen) → *Login* → because no account exists yet it shows **First-time setup**: enter your email + password (min 10 chars) (+ setup code). Registration then closes permanently.

## Using it
- Log in → **Edit mode** appears in the top nav. Click it.
- Click a card (or ✎) to edit everything: text, thumbnail (URL or upload), popup details, YouTube embed, any number of buttons (link / YouTube / download / uploaded file), tab, "coming soon".
- ← → move a card, drag a card to reorder or onto another tab, ⧉ duplicate, ✕ delete, **+ Add card**.
- **Tabs** manages tabs; **Page heading** edits the line above the tabs.
- In a card: tick **Give this card its own page** → a *Read more* button appears in the popup and the page lives at `/p/<address>`. Build it from blocks (heading, text, image, gallery, YouTube, button, list, quote, divider). Breadcrumb: *Home › Card › About Card*.
- **Save** writes to the database and adds an entry to the change log (`/changelog`, owner only; Restore any earlier version).
- **Save** writes to the database. **Discard** reverts to last save. Nothing is public until you save.

## Local development
```
npm install
npx wrangler d1 execute DB --local --file=schema.sql
npx wrangler pages dev . --port 8788
```
If the database is ever empty, the site falls back to the static cards in `index.html`.

## Forgot password
Open the green login strip → **Forgot password?**. Enter your email, a code, and a new password. The code can be:
- **Your setup code** (the `SETUP_CODE` secret; works for reset if it is at least 8 characters). Keep it long and private: it can reset your password.
- **An emailed code** (optional setup): create a free account at resend.com using your owner email, make an API key, add it in Cloudflare → your Pages project → Settings → Variables and Secrets as secret `RESEND_API_KEY`, then redeploy. The default sender only delivers to the Resend account's own email. To use your own sender, verify a domain in Resend and set `MAIL_FROM`.

Last resort: in the D1 console run `DELETE FROM users; DELETE FROM sessions;` and register again.

## Releasing a change
`python3 scripts/bump-version.py 5.0`, then commit and push. The edit bar shows the version that is live.

## Working with an AI assistant
Ask it to read `HANDOVER.md` first. It must warn you before it reaches its usage limit, work in small finished steps, and update the handover after each one.

## Change password
Hover **Edit mode** (or press ▾) → **Change password** / **Change email** / **Log out**. Changes need your current password and log out other sessions.
Login follows the email on your account; `ALLOWED_EMAIL` only limits who can do the first registration.
