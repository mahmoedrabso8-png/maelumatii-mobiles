# maelumatii-mobiles

Phone prices for Egypt and the Gulf. Site: https://mobiles.maelumatii.com (Cloudflare Pages project `mobiles-maelumatii`).

## How it runs
- `collect.mjs` collects offers politely (robots.txt honoured, 3s+ per host, bot UA `MaelumatiiBot/1.0 (+https://maelumatii.com/bot)`) into `data/raw/*.json`.
- `build.mjs` builds the static site into `docs/` and keeps price history in `data/history.json`.
- `.github/workflows/refresh.yml` runs twice a day on GitHub Actions: Jumia and Raya collection, build, commit, deploy. A push that touches data/raw/amazon files, build.mjs or lib/ rebuilds and redeploys without collecting.
- Amazon returns 503 to GitHub's servers, so Amazon (Egypt, UAE, Saudi) is collected from the sandbox by the scheduled Amazon task and pushed here.

## Store price collection rules
- A collector must assert it is reading the **selling** price, not a compare-at ("was", "listed", "before") price. Read the field by name, log which field it read, and assert the value is positive and below any compare-at figure shown beside it on the same page.
- This rule exists because it went wrong twice. On 7 Dec 2026 the 2B collector stored 2B's compare-at price: iPhone 18 Pro Max 256GB was written as 163,499 against a selling price of 115,799, and 2B was the highest row on all 85 pages that carried one (+36% to +92% over every other store). 2B rows are out of the comparison until 2B can be read correctly; `data/raw/twob.json` is history only.
- When a store stops being readable, say so on the site as a store we cannot read right now. Never leave a number we cannot stand behind in its place.

## Amazon
Amazon (Egypt, UAE, Saudi) is collected from the product pages the built site itself shows: `collect-amazon-dp.mjs` reads `/dp/<ASIN>` for the two cheapest offers per device and country (415 pages), one request per page at 3.5s, price and availability only, and writes `data/raw/amazon_dp_<cc>.json` with `dpPrice` and `dpAt`. The Amazon row shows the lowest new-offer price and is labelled «أمازون · أقل عرض جديد».
The old search path (`/s?k=`) answers 503 to cloud addresses and was retired on 7 Dec 2026: `collect-amazon-products.mjs`, `paapi.mjs` and the `amazon_*`, `aae*`, `asa*`, `aeg*` files are history and are never counted for freshness. `check-amazon.mjs` is red when the dp collector wrote nothing or stopped writing for 72h, and warns when a market priced under half its target pages. Do not re-add the search path without first checking that `/s` answers.

## Specs
Specs: see specs2.mjs (Jumia product pages). The Amazon-based spec collector was removed.
