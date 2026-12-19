# maelumatii-mobiles

Phone prices for Egypt and the Gulf. Site: https://mobiles.maelumatii.com (Cloudflare Pages project `mobiles-maelumatii`).

## How it runs
- `collect.mjs` collects offers politely (robots.txt honoured, 3s+ per host, bot UA `MaelumatiiBot/1.0 (+https://maelumatii.com/bot)`) into `data/raw/*.json`.
- `build.mjs` builds the static site into `docs/` and keeps price history in `data/history.json`.
- `.github/workflows/refresh.yml` runs twice a day on GitHub Actions: Jumia and Raya collection, build, commit, deploy. A push that touches data/raw/amazon files, build.mjs or lib/ rebuilds and redeploys without collecting.
- Amazon (Egypt, UAE, Saudi) is collected by `collect-amazon-dp.mjs`, which `refresh.yml` runs after the other stores.

## Store price collection rules
- A collector must assert it is reading the **selling** price, not a compare-at ("was", "listed", "before") price. Read the field by name, log which field it read, and assert the value is positive and below any compare-at figure shown beside it on the same page.
- This rule exists because it went wrong twice. On 7 Dec 2026 the 2B collector stored 2B's compare-at price: iPhone 18 Pro Max 256GB was written as 163,499 against a selling price of 115,799, and 2B was the highest row on all 85 pages that carried one (+36% to +92% over every other store). 2B rows are out of the comparison until 2B can be read correctly; `data/raw/twob.json` is history only.
- When a store stops being readable, say so on the site as a store we cannot read right now. Never leave a number we cannot stand behind in its place.

## Amazon
Amazon (Egypt, UAE, Saudi) is collected from the product pages the built site itself shows: `collect-amazon-dp.mjs` reads `/dp/<ASIN>` for the two cheapest offers per device and country (415 pages), one request per page at 3.5s, price and availability only, and writes `data/raw/amazon_dp_<cc>.json` with `dpPrice` and `dpAt`. The Amazon row shows the lowest new-offer price and is labelled «أمازون · أقل عرض جديد».
The old search path (`/s?k=`) answers 503 to cloud addresses and was retired on 7 Dec 2026: `collect-amazon-products.mjs`, `paapi.mjs` and the `amazon_*`, `aae*`, `asa*`, `aeg*` files are history and are never counted for freshness. `check-amazon.mjs` is red when the dp collector wrote nothing or stopped writing for 72h, and warns when a market priced under half its target pages. Do not re-add the search path without first checking that `/s` answers.

## Why the Amazon feed needs an API and not a scraper (recorded 8 Dec 2026)
The buybox price sat in the served HTML for months. On 7 Dec 2026 it stopped being there, page by page and hour by hour, with no announcement, no error and no change on our side. Pages still answer HTTP 200 at 0.7-1.05 MB, the price container is still in the markup, and it is empty. Where a number is left on the page it is usually the third-party "(N) new from" line, which is not the device price and must never be published as one.

Measured on 8 Dec 2026, one market, honest bot user agent, 3.5s spacing, one shape: 43 pages fetched, 1 carried a buybox price (2.3%), then a block page on request 44. The same ASIN that read a price at 21:21 on 7 Dec had none the next morning.

The lesson worth carrying: a collector that reads a page can be switched off by the page's owner at any moment without telling anyone, and the failure shows up as thin coverage rather than as an error. That is the argument for an official API or a licensed feed. Do not answer a thin Amazon feed with a new user agent, a proxy or a second page shape - on 7 Dec a mobile user agent was tried, and it turned thin coverage into a total wall on every market within the hour.

## Price history: what can be trusted and from when
`data/history.json` holds one point per device and country per day: `[date, price, storeId]`. The store is present from 7 Dec 2026; older points carry `[date, price]` only.
- A point means the **cheapest live offer** that day under the rules in force at the time. That is what the chart's «أقل سعر يومي» label promises, but the rule that wrote the points before 7 Dec 2026 ranked offers by freshness first, so an older point can be the freshest offer rather than the cheapest.
- The 28 Nov to 7 Dec 2026 points were replayed from the git snapshots on 7 Dec 2026. 67 were corrected to the day's cheapest live offer, and 124 were removed because they were 2B compare-at prices with no legitimate offer that day.
- 279 points could not be replayed: on those days the only offers on record were Amazon search-era rows, which are no longer treated as live. They are left exactly as recorded. They are not proof of anything beyond what the store said that day, and one of them may not even reproduce from that day's final snapshot, because two collection runs a day overwrite each other.
- So: treat a point before 7 Dec 2026 as a recorded observation under older rules, not as a number today's pipeline would produce. Nothing before 28 Nov 2026 exists.

## What may read the sitemap (19 Dec 2026)

A page that exists and a page we offer to search are two different things, and this repo now
depends on the difference: a device page with no readable price today is still written, still
answers 200, and carries `noindex,follow`, but it is not in `docs/sitemap.xml`. On 19 Dec 2026 that
moved the sitemap from 466 URLs to 360 while the number of written pages stayed the same.

So, for anyone writing a check here:

- **Only two things may read the sitemap.** `scripts/indexnow.mjs` (it pings what we offer to search)
  and a site-quality check (it verifies that offer is internally consistent). Nothing else.
- **Everything else reads written pages or data files.** `gate.mjs` reads `data/raw/*.json`;
  `check-freshness.mjs` reads the source files and their ages; neither touches the sitemap or counts
  pages, and neither can go red because a page left the sitemap.
- **Only the churn guard in `build.mjs` polices page counts**, and it compares the previous sitemap
  against the pages this build actually wrote (`WRITTEN`), not against its own sitemap rows. That is
  deliberate: a noindex retirement must not read as a lost page. A genuinely missing device, brand
  or static page still refuses the build.
- **A new check must not count sitemap rows against written pages as if they should match.** That
  comparison is wrong here by design, and it would have gone red on a correct change.

## Specs
Specs: see specs2.mjs (Jumia product pages). The Amazon-based spec collector was removed.

## Ads

Auto ads only. No manual in-page ad unit is served: the unit marked `<!-- malumati -->`
(slot 2267043327 on ca-pub-1982414703735990) was removed on 12 Dec 2026 because the owner
asked for the manual unit to come out and the automatic ones to stay. The adsbygoogle.js
loader stays in the head, and nothing in the AdSense account was changed.
