# Deployment

The gallery is a static site. Every push to `main` rebuilds it and publishes it to GitHub Pages, so **all viewers see the new version after the Action finishes** — no server, no database, no API keys.

| | |
| --- | --- |
| Live site | <https://abdulqadeerkhandev-debug.github.io/serene-heights-twin/> |
| Repository | <https://github.com/abdulqadeerkhandev-debug/serene-heights-twin> |
| Workflow | `.github/workflows/deploy.yml` → `Deploy to GitHub Pages` |
| Hosting type | GitHub Pages, `build_type=workflow` |

## How a change goes live

```bash
cd serene-heights-twin
npm run build          # type-check + production bundle (optional local check)
git add -A
git commit -m "Describe the update"
git push origin main   # triggers the Action
gh run watch           # optional: follow the build & deploy
```

When the run shows green, open the live URL (hard-refresh once if the old bundle is cached). Anyone opening the link — clients, sales staff, management — gets the same new build.

## What the workflow does

1. `npm ci` — installs from the lockfile.
2. `npm run build` — runs `tsc -b` then `vite build` into `dist/`.
3. Uploads `dist/` as the Pages artifact and deploys it.

`vite.config.ts` sets `base: './'`, and every asset URL in the app goes through `asset()` (`src/lib/assets.ts`). That means the same build works at the GitHub Pages sub-path, on a custom domain, or on Vercel/Netlify without edits.

## Cloudflare

The Worker `serene-heights-lahore` also builds every push. `wrangler.jsonc` tells it to publish `dist/`; without that file, builds of any branch other than `main` fail with "Missing entry-point". Build command `npm run build`, deploy command `npx wrangler deploy`.

## Hosting the same build elsewhere

- **Vercel / Netlify**: connect the repo; build command `npm run build`; output directory `dist`. No env vars needed.
- **Any static host / cPanel / S3**: upload the contents of `dist/` (keep the folder structure, including `assets/`, `tenant.json`, `tenants/`).
- **Local preview**: `npm run preview` serves `dist/` at <http://localhost:4173/>.

## What lives where

| Content | Path in repo | Served as |
| --- | --- | --- |
| App bundle (JS, CSS, fonts, baked data) | `src/` → `dist/assets/*` | `./assets/*` |
| Official images, logos, renders | `public/assets/…` | `./assets/…` |
| Sanctioned plan sheets (24 PNGs) | `public/assets/plans/level-01.png … level-24.png` | `./assets/plans/…` |
| TVC tour stills + poster (48 JPEGs) | `public/assets/tvc/frames/frame-01.jpg … frame-48.jpg`, `public/assets/tvc/poster.jpg` | `./assets/tvc/…` |
| Source PDFs | `public/assets/docs/` | `./assets/docs/…` |
| Tenant / plug-and-play config | `public/tenant.json` | `./tenant.json` |
| Sample tenant | `public/tenants/sample-residence.json` | `?tenant=sample-residence` |

## Data that is *not* on the server

The app has **no backend**. Selections, team-mode session, inventory edits, leads and CRM sync log exist only in the visitor's browser:

- Project/twin state: `localStorage` key `serene-heights-demo-v1` (schema `version: 6`).
- Admin overrides: `localStorage` key `serene-heights-tenant-v1`.
- Nexora endpoint for the session: `sessionStorage` key `serene-nexora-url`.

Clearing site data (or **Inventory → Reset demo**) restores the seed. Because nothing is uploaded, there is no privacy exposure today — and no shared truth between viewers either. Moving leads/inventory to a real CRM or database is the next step once the developer supplies credentials (see `CRM-INTEGRATION-ANALYSIS.md`).

## Admin settings without a redeploy

A team admin can flip features, rebrand, point the Nexora endpoint or change camera sources from **Admin** (top bar, Team mode). Those changes apply **to that browser immediately**. To make them permanent for everyone, export `tenant.json` from the same panel and commit it over `public/tenant.json`; the push redeploys the site. Full guide: `ADMIN-CONTROL.md`.

## Re-running or rolling back

- Re-run the workflow from the **Actions** tab (or `gh run rerun <id>`).
- Roll back by reverting the commit or checking out the last good one and pushing to `main`.
- Pages must stay set to **Settings → Pages → Source: GitHub Actions** for the workflow to publish.
