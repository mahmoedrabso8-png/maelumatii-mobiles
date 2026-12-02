// paapi.mjs — Official Amazon Product Advertising API v5 collector (AWS SigV4 signed).
// Activates automatically when AMAZON_PA_ACCESS_KEY and AMAZON_PA_SECRET_KEY are set in GitHub Secrets.
// Safely exits with code 0 when credentials are not configured.
import crypto from 'node:crypto';
import fs from 'node:fs';

const ACCESS = process.env.AMAZON_PA_ACCESS_KEY || '';
const SECRET = process.env.AMAZON_PA_SECRET_KEY || '';
if (!ACCESS || !SECRET) {
  console.log('paapi.mjs: AMAZON_PA_ACCESS_KEY/SECRET_KEY not set — skipping official PA-API refresh.');
  process.exit(0);
}

const MARKETS = [
  { cc: 'sa', host: 'webservices.amazon.sa', region: 'eu-west-1', tag: 'zezo0b8-21', cur: 'SAR', file: 'data/raw/paapi_sa.json' },
  { cc: 'ae', host: 'webservices.amazon.ae', region: 'eu-west-1', tag: 'zezo090-21', cur: 'AED', file: 'data/raw/paapi_ae.json' },
  { cc: 'eg', host: 'webservices.amazon.eg', region: 'eu-west-1', tag: 'zezo008-21', cur: 'EGP', file: 'data/raw/paapi_eg.json' },
];
const QUERIES = ['iPhone 17 Pro Max', 'iPhone 16 Pro Max', 'iPhone 16', 'Samsung Galaxy S25 Ultra', 'Samsung Galaxy A56', 'Xiaomi Redmi Note 14 Pro', 'Honor X9c', 'Honor 400'];

const hmac = (k, d) => crypto.createHmac('sha256', k).update(d).digest();
const sha256 = (d) => crypto.createHash('sha256').update(d).digest('hex');

async function searchPaApi(m, keywords) {
  const path = '/paapi5/searchitems';
  const target = 'com.amazon.paapi5.v1.ProductAdvertisingAPIv1.SearchItems';
  const body = JSON.stringify({
    Keywords: keywords,
    SearchIndex: 'Electronics',
    ItemCount: 10,
    PartnerTag: m.tag,
    PartnerType: 'Associates',
    Resources: ['Images.Primary.Large', 'ItemInfo.Title', 'Offers.Listings.Price'],
  });
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const canonicalHeaders = `content-encoding:amz-1.0\ncontent-type:application/json; charset=utf-8\nhost:${m.host}\nx-amz-date:${amzDate}\nx-amz-target:${target}\n`;
  const signedHeaders = 'content-encoding;content-type;host;x-amz-date;x-amz-target';
  const canonicalReq = ['POST', path, '', canonicalHeaders, signedHeaders, sha256(body)].join('\n');
  const scope = `${dateStamp}/${m.region}/ProductAdvertisingAPI/aws4_request`;
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256(canonicalReq)].join('\n');
  const kDate = hmac('AWS4' + SECRET, dateStamp);
  const kRegion = hmac(kDate, m.region);
  const kService = hmac(kRegion, 'ProductAdvertisingAPI');
  const kSigning = hmac(kService, 'aws4_request');
  const sig = crypto.createHmac('sha256', kSigning).update(stringToSign).digest('hex');
  const auth = `AWS4-HMAC-SHA256 Credential=${ACCESS}/${scope}, SignedHeaders=${signedHeaders}, Signature=${sig}`;

  const res = await fetch(`https://${m.host}${path}`, {
    method: 'POST',
    headers: {
      'content-encoding': 'amz-1.0',
      'content-type': 'application/json; charset=utf-8',
      'x-amz-date': amzDate,
      'x-amz-target': target,
      Authorization: auth,
    },
    body,
  });
  if (!res.ok) throw new Error(`PA-API ${m.cc} ${res.status}`);
  const j = await res.json();
  return (j.SearchResult?.Items || []).map((it) => {
    const price = it.Offers?.Listings?.[0]?.Price?.Amount;
    if (!price || !it.DetailPageURL) return null;
    return {
      store: 'أمازون',
      storeId: 'amazon',
      country: m.cc,
      currency: m.cur,
      title: it.ItemInfo?.Title?.DisplayValue || '',
      url: it.DetailPageURL,
      price: Number(price),
      oldPrice: null,
      image: it.Images?.Primary?.Large?.URL || null,
    };
  }).filter(Boolean);
}

fs.mkdirSync('data/raw', { recursive: true });
for (const m of MARKETS) {
  const offers = [];
  for (const q of QUERIES) {
    try {
      offers.push(...(await searchPaApi(m, q)));
      await new Promise((r) => setTimeout(r, 1200));
    } catch (e) {
      console.warn(m.cc, q, e.message);
    }
  }
  if (offers.length) {
    fs.writeFileSync(m.file, JSON.stringify({ fetchedAt: new Date().toISOString(), offers }));
    console.log(`paapi ${m.cc}: saved ${offers.length} offers`);
  }
}
