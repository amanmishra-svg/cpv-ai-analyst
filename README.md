# CPV Intelligence — SolarSquare (GitHub Pages, free, no AI)

Read-only cost-per-visit analytics for the monthly "Cost Per Visit" Google Sheets.
Everything runs in your browser. **No AI service, no server, no paid service, no API key.**

- **Google sign-in** with the `spreadsheets.readonly` scope — Google itself blocks any write; the app sends GET requests only.
- **Ask the data:** type questions in English or Hinglish ("Why did CPV change?", "Delhi CPV high kyun hai?",
  "daily target for ₹200", "what if visits +10%"). Answers are calculated from the sheet data in your browser.
- Month links and settings are saved in your browser (localStorage) only.
- Cost: ₹0 (GitHub Pages + Google sign-in are free).

| File | What it is |
|---|---|
| `index.html` | App shell, login page and design (brand colours at the top) |
| `config.js` | Your Google OAuth Client ID (safe to publish) |
| `engine.js` | CPV calculation engine: headline / blended / B2B CPV, salary transfers, month-on-month root cause, forecast, what-if, audit |
| `app.js` | Pages, Google Sheets reads, "Ask the data" |
| `assets/` | Put `solarsquare-logo.png` here |
| `test/engine.test.js` | `node test/engine.test.js` — checks the engine against December 2026 workbook values |

---

## Step 1 — GitHub (5 min)
1. github.com → **+** → **New repository** → name `cpv-ai-analyst` (or any name) → **Public** → **Create repository**.
2. Click **uploading an existing file** → drag in everything inside this folder (`index.html`, `app.js`, `engine.js`, `config.js`, `.nojekyll`, `README.md`, `assets`, `test`) → **Commit changes**.
3. **Settings → Pages** → **Deploy from a branch** → `main`, `/ (root)` → **Save**.
4. Your app: `https://<your-username>.github.io/<repo-name>/`. Note the origin: `https://<your-username>.github.io`.

## Step 2 — Google sign-in, read-only (10 min, free)
1. https://console.cloud.google.com → **New project** → `CPV Analyst` → **Create** (and select it).
2. **APIs & Services → Library** → **Google Sheets API** → **Enable**.
3. **Google Auth Platform** (or "OAuth consent screen"):
   - **Branding:** app name `CPV Analyst`, your email → Save.
   - **Audience:** **Internal** if you use your SolarSquare Google Workspace account; otherwise **External** + add your email under **Test users**.
   - **Data access → Add scopes:** tick only `.../auth/spreadsheets.readonly` → Save.
4. **Clients → Create client** → **Web application** → **Authorized JavaScript origins**: `https://<your-username>.github.io` (no path, no trailing slash) → **Create** → copy the **Client ID**.

## Step 3 — Connect (2 min)
1. In GitHub open `config.js` → ✏️ → paste the Client ID between the quotes → **Commit changes**.
2. Open your app (Ctrl + Shift + R) → **Sign in with Google** → **Connect sheets** → paste the December sheet link → **Connect read-only**. Add October and November links for month-on-month root cause.

To use it like an app: Chrome → **⋮ → Cast, save and share → Install page as app**; on a phone, **Add to Home screen**.

## Branding
- **Logo:** upload the official SolarSquare logo as `assets/solarsquare-logo.png`. Until then the name shows as text.
- **Colours:** first lines of `index.html` (`--brand`, `--brand-2`, `--accent`) — replace with the brand guide's hex codes if they differ.

## Notes
- The only outside connections are Google sign-in and Google Sheets (where your data already lives). Fonts are system fonts.
- Anyone can open the page URL, but it shows no data until someone signs in with a Google account that already has access to the sheet.
- "Ask the data" understands set question types (why / which cluster / target / forecast / what-if / salary without visits / manpower / ranking / audit / reconciliation / B2B / cost breakdown). Type **help** for the list.
