/**
 * Crawls every address in the sitemap of a running site and checks what a
 * search engine or a link preview would receive.
 *
 *   pnpm qa:seo-live                                   (local server)
 *   QA_BASE_URL=https://barbers.silentra.me pnpm qa:seo-live
 *
 * Read-only: it only makes GET requests.
 */
const SITE_URL = 'https://barbers.silentra.me';
const baseUrl = (process.env.QA_BASE_URL || 'http://127.0.0.1:3000').replace(
  /\/$/,
  '',
);
const userAgent = 'Silentra-QA-SEO/1.0';
const problems = [];
const report = (path, message) => problems.push(`${path}: ${message}`);

const get = (path) =>
  fetch(baseUrl + path, {
    redirect: 'manual',
    headers: { 'User-Agent': userAgent },
  });
const decode = (value) =>
  value
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    // Last, so an escaped entity is not decoded twice.
    .replace(/&amp;/g, '&');
const meta = (html, key) => {
  const tag = html.match(
    new RegExp(`<meta[^>]+(?:name|property)="${key}"[^>]*>`),
  )?.[0];
  return tag ? decode(tag.match(/content="([^"]*)"/)?.[1] ?? '') : null;
};

const sitemapResponse = await get('/sitemap.xml');
if (!sitemapResponse.ok) throw new Error('/sitemap.xml unavailable');
const sitemap = await sitemapResponse.text();
const paths = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) =>
  decode(url).replace(SITE_URL, ''),
);
if (!paths.length) throw new Error('/sitemap.xml is empty');
const titles = new Map();
const descriptions = new Map();
const internalLinks = new Set();

async function checkPage(path) {
  const response = await get(path);
  if (response.status !== 200) {
    report(path, `status ${response.status}`);
    return;
  }
  const html = await response.text();
  const title = decode(html.match(/<title>([^<]*)<\/title>/)?.[1] ?? '');
  const description = meta(html, 'description') ?? '';
  const canonical = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
  const h1 = (html.match(/<h1[\s>]/g) ?? []).length;
  const fixedPage = !/^\/(barbershops|changelog|marketplace|site)\/./.test(
    path,
  );

  if (!title) report(path, 'no title');
  if (fixedPage && title.length > 62)
    report(path, `title has ${title.length} characters`);
  if ((title.match(/Silentra for Barbers/g) ?? []).length > 1)
    report(path, 'brand repeated in the title');
  if (titles.has(title)) report(path, `same title as ${titles.get(title)}`);
  titles.set(title, path);
  if (fixedPage && (description.length < 70 || description.length > 165))
    report(path, `description has ${description.length} characters`);
  if (fixedPage && descriptions.has(description))
    report(path, `same description as ${descriptions.get(description)}`);
  descriptions.set(description, path);
  if (canonical?.replace(/\/$/, '') !== (SITE_URL + path).replace(/\/$/, ''))
    report(path, `canonical is ${canonical}`);
  if (/noindex/.test(meta(html, 'robots') ?? ''))
    report(path, 'in the sitemap but noindex');
  // Profiles carry one heading per screen size; products load in the browser.
  if (h1 !== 1 && fixedPage) report(path, `${h1} h1 headings`);

  for (const [, json] of html.matchAll(
    /<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g,
  )) {
    try {
      JSON.parse(json);
    } catch {
      report(path, 'invalid JSON-LD');
    }
  }
  for (const [, href] of html.matchAll(/<a[^>]+href="(\/[^"#?]*)/g))
    internalLinks.add(decode(href));

  const image = meta(html, 'og:image');
  if (!image) {
    report(path, 'no og:image');
  } else if (image.startsWith(SITE_URL + '/og/')) {
    const file = await get(image.replace(SITE_URL, ''));
    const bytes = Buffer.from(await file.arrayBuffer());
    if (file.status !== 200 || file.headers.get('content-type') !== 'image/png')
      report(path, `share image answered ${file.status}`);
    else if (bytes.readUInt32BE(16) !== 1200 || bytes.readUInt32BE(20) !== 630)
      report(path, 'share image is not 1200 x 630');
    else if (bytes.length > 600_000)
      report(path, `share image weighs ${bytes.length} bytes`);
  }
  if (meta(html, 'twitter:card') !== 'summary_large_image')
    report(path, 'no large preview card');
}

const queue = [...paths];
await Promise.all(
  Array.from({ length: 6 }, async () => {
    while (queue.length) {
      const path = queue.shift();
      try {
        await checkPage(path);
      } catch (error) {
        report(path, error instanceof Error ? error.message : 'failed');
      }
    }
  }),
);
for (const path of paths)
  if (
    path !== '/' &&
    !path.startsWith('/marketplace') &&
    !internalLinks.has(path)
  )
    report(path, 'no internal link from any page in the sitemap');

for (const path of ['/robots.txt', '/llms.txt', '/llms-full.txt']) {
  const response = await get(path);
  if (response.status !== 200) report(path, `status ${response.status}`);
}

if (problems.length) {
  console.error(
    `[SEO_LIVE_QA] ${problems.length} problem(s)\n` + problems.join('\n'),
  );
  process.exit(1);
}
console.log(`[SEO_LIVE_QA] ${paths.length} pages passed`);
