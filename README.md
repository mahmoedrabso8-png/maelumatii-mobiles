# maelumatii-mobiles

Phone prices for Egypt and the Gulf. Site: https://mobiles.maelumatii.com (Cloudflare Pages project `mobiles-maelumatii`).

## How it runs
- `collect.mjs` collects offers politely (robots.txt honoured, 3s+ per host, bot UA `MaelumatiiBot/1.0 (+https://maelumatii.com/bot)`) into `data/raw/*.json`.
- `build.mjs` builds the static site into `docs/` and keeps price history in `data/history.json`.
- `.github/workflows/refresh.yml` runs twice a day on GitHub Actions: Jumia and Raya collection, build, commit, deploy. A push that touches data/raw/amazon files, build.mjs or lib/ rebuilds and redeploys without collecting.
- Amazon returns 503 to GitHub's servers, so Amazon (Egypt, UAE, Saudi) is collected from the sandbox by the scheduled Amazon task and pushed here.

## Amazon refresh (run cold from the sandbox, workspace box, node 22)
Keep every command under about 110 s per bash call, jobs run in parallel inside one call.
```
git clone https://x-access-token:$TOKEN@github.com/mahmoedrabso8-png/maelumatii-mobiles.git  # or: git pull in an existing clone, using the same URL form
cd maelumatii-mobiles
# 1) Amazon.eg, Amazon.ae, Amazon.sa: 3 parts each (the 40 search queries are split by AQ_PART 0,1,2). Run the 9 jobs in 3 batches of 3 parallel jobs, each with `timeout 105`:
ONLY=amazon_eg TAG=aeg0 AQ_PART=0 timeout 105 node collect.mjs
ONLY=amazon_eg TAG=aeg1 AQ_PART=1 timeout 105 node collect.mjs
ONLY=amazon_eg TAG=aeg2 AQ_PART=2 timeout 105 node collect.mjs
ONLY=amazon_ae TAG=aae0 AQ_PART=0 ... (same for 1, 2)
ONLY=amazon_sa TAG=asa0 AQ_PART=0 ... (same for 1, 2)
# a job that gets 0 offers keeps the old file (collect.mjs exits without writing)
# 2) build and check
BASE_URL=https://mobiles.maelumatii.com node build.mjs   # prints device and offer counts per store
# 3) push (the push triggers the workflow, which rebuilds and deploys to Pages)
git add -A && git -c user.name=prices-bot -c user.email=actions@users.noreply.github.com commit -m "chore: refresh amazon prices"
git pull --rebase -X theirs "https://x-access-token:$TOKEN@github.com/mahmoedrabso8-png/maelumatii-mobiles.git" main   # the Action also commits; resolve by rebuilding if docs conflict
git push "https://x-access-token:$TOKEN@github.com/mahmoedrabso8-png/maelumatii-mobiles.git" main
```
GitHub push token: vault login "GitHub repo push token" (copy it with `tools vault write-file --key password --name "GitHub repo push token" --return-channel none` in the tools box, then read the file in the workspace box; never print it). Push using the URL `https://x-access-token:<token>@github.com/mahmoedrabso8-png/maelumatii-mobiles.git` (do not change git remotes).
If Amazon answers 503 or a captcha page from the sandbox too, stop, keep the old data, and report to the parent. Never bypass a challenge.

## Specs
`specs.mjs` (SP_PART, SP_PARTS, SP_TOP) reads the brand-supplied technical details from Amazon.ae/.sa product pages for the top-demand models and writes data/specs.partN.json; merge the parts into data/specs.json (see git history) before build. Values are shown as published by the store, with a source link, and may differ by variant.
