# maelumatii-mobiles

Phone prices for Egypt and the Gulf. Site: https://mobiles.maelumatii.com (Cloudflare Pages project `mobiles-maelumatii`).

## How it runs
- `collect.mjs` collects offers politely (robots.txt honoured, 3s+ per host, bot UA `MaelumatiiBot/1.0 (+https://maelumatii.com/bot)`) into `data/raw/*.json`.
- `build.mjs` builds the static site into `docs/` and keeps price history in `data/history.json`.
- `.github/workflows/refresh.yml` runs twice a day on GitHub Actions: Jumia and Raya collection, build, commit, deploy. A push that touches data/raw/amazon files, build.mjs or lib/ rebuilds and redeploys without collecting.
- Amazon returns 503 to GitHub's servers, so Amazon (Egypt, UAE, Saudi) is collected from the sandbox by the scheduled Amazon task and pushed here.

## Amazon
Amazon collection is disabled (decision: store terms). Existing Amazon offers stay in data/raw/aeg*, aae*, asa* with their original dates and are shown with an honest 'last updated' label; they are not refreshed. Do not run Amazon collectors or specs.mjs.

## Specs
Specs: see specs2.mjs (Jumia product pages). The Amazon-based spec collector was removed.
