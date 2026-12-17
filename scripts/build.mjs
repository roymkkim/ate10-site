// Builds ate10.com's public feed from the database: the home grid, a page per city and per dish, and the sitemap.
//
// Reads public.web_feed (ate repo, preview/supabase/web-feed.sql): only real restaurants, no one's name or account,
// nothing removed, hidden or from a deleted account. Run by .github/workflows/build.yml every 30 minutes; by hand:
//   node scripts/build.mjs                 (from the database)
//   node scripts/build.mjs --data rows.json  (from a saved copy of the view's rows)
//
// What it writes (and rewrites in full each time, so a post taken down disappears): index.html, city/*, dish/*,
// u/roy (Roy's page), sitemap.xml. Everything else in the repo (privacy, terms, support, 404, the app-link file) it leaves alone.

import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SITE = "https://ate10.com";
const SUPABASE = "https://tadlweejyjxctzihohon.supabase.co";
// The app's publishable key (it ships in the app): it can read web_feed and nothing private.
const KEY = "sb_publishable_oyaHq5pJIMTuMYhTv4ir7g_Zl7XrA0J";
const APP_ID = "6818437642";
const APP_URL = `https://apps.apple.com/us/app/ate10/id${APP_ID}`;
// Apple's own badge, as Apple serves it for embedding (not redrawn or changed).
const BADGE = "https://toolbox.marketingtools.apple.com/api/v2/badges/download-on-the-app-store/black/en-us";
// The site is always light, so always Apple's black badge.
const badge = () => `<img src="${BADGE}" alt="Download on the App Store" width="120" height="40">`;

// The app's wordmark as one shape (Views/ShareCard.swift's LOCKUP_D: "ate" in Zodiak and the 10 disc, from the fonts'
// outlines, the 10 centred on its ink and knocked out), so the site's logo is the app's exactly.
const LOGO = `<svg viewBox="0 0 832.34 401.38" width="59" height="28" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M209.68 360.94V347.83H194.7V358.32C194.7 360.94 194.33 363.19 194.33 365.43C193.58 374.79 189.84 379.29 184.59 380.41C183.85 380.78 182.72 380.78 181.97 380.78C174.48 380.78 170.37 376.29 170.37 363.19V278.19C170.37 275.57 170.37 273.32 169.99 270.7C168.49 223.9 141.16 204.8 89.11 204.8C36.69 204.8 8.24 229.14 6.74 251.23C6.37 251.98 6.37 252.73 6.37 253.48C6.37 264.71 12.73 272.57 20.97 275.2C23.96 276.69 27.33 277.44 31.08 277.44C43.81 277.44 55.04 270.7 55.04 255.72C55.04 247.49 50.55 241.12 43.43 238.88C41.56 237.75 38.94 237 36.32 237C43.06 230.64 53.92 224.27 70.77 223.15C72.27 222.77 73.39 222.77 74.89 222.77C107.09 222.77 120.19 240 121.32 260.22V263.59C121.32 278.57 116.45 282.31 51.67 303.28C47.55 304.4 43.43 305.9 39.32 307.4C9.74 317.88 0 333.23 0 355.7C0 380.41 18.35 398.76 48.68 400.63C55.42 401 61.78 401 67.77 400.26C91.36 398.01 110.46 387.52 123.56 371.42H125.43C129.55 386.03 140.41 396.14 159.13 398.76C166.62 400.63 173.74 401 180.85 399.88C199.2 396.89 209.68 384.15 209.68 360.94ZM79.38 377.79C61.41 377.79 48.68 367.68 48.68 347.09C48.68 313.76 86.12 312.26 121.32 294.29V335.1C121.32 339.97 120.57 344.46 119.44 348.96C114.95 366.56 98.85 377.79 79.38 377.79ZM359.08 353.45V333.61H344.1V352.33C344.1 372.55 334.74 379.66 322.01 379.66C308.91 379.66 301.79 372.92 301.79 351.2V225.02H360.2V208.55H301.79V155.38H275.58L271.46 176.35C266.59 202.18 257.61 208.55 239.26 208.55H225.03V225.02H252.74V342.22C252.74 385.65 273.33 401.38 308.91 401.38C342.98 401.38 359.08 383.03 359.08 353.45ZM572.88 335.1H553.41C547.04 363.94 530.57 380.04 503.98 381.91C501.36 382.28 499.12 382.66 496.12 382.66C461.67 382.66 442.2 359.07 440.33 313.01C439.96 309.64 439.96 305.52 439.96 301.78H575.5C575.5 238.13 536.18 204.8 485.64 204.8C431.72 204.8 389.03 240.75 389.03 303.28C389.03 365.43 432.09 401.38 487.51 401.38C535.81 401.38 564.64 376.67 572.88 335.1ZM486.01 221.28C514.09 221.28 529.07 242.25 530.19 285.3H440.33C442.95 242.62 458.68 221.28 486.01 221.28ZM832.34 119.14C832.34 184.93 779 238.27 713.2 238.27C647.4 238.27 594.06 184.93 594.06 119.14C594.06 53.34 647.4 0 713.2 0C779 0 832.34 53.34 832.34 119.14ZM681.82 175.7V62.57H637.13V82.65H658.56V175.7ZM701.74 119.3C701.74 156.63 717.13 177.38 745.42 177.38C773.7 177.38 789.26 156.63 789.26 119.3C789.26 81.82 773.37 60.9 745.42 60.9C717.47 60.9 701.74 81.82 701.74 119.3ZM725.67 119.3C725.67 94.87 732.7 81.65 745.42 81.65C758.3 81.65 765.33 94.87 765.33 119.3C765.33 143.57 758.3 156.63 745.42 156.63C732.36 156.63 725.67 143.57 725.67 119.3Z"/></svg>`;

// MARK: Data

async function load() {
  const at = process.argv.indexOf("--data");
  if (at > 0) return JSON.parse(await readFile(process.argv[at + 1], "utf8"));
  const url = `${SUPABASE}/rest/v1/web_feed?select=*&order=created_at.desc&limit=5000`;
  const res = await fetch(url, { headers: { apikey: KEY, Authorization: `Bearer ${KEY}` } });
  if (!res.ok) throw new Error(`web_feed: ${res.status} ${await res.text()}`);
  return res.json();
}

const clean = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
// New York City's boroughs are one city, as in the app (FeedCities: a city takes in its own parts).
const BOROUGHS = new Set(["brooklyn", "queens", "bronx", "the bronx", "staten island", "manhattan"]);
const cityOf = (city, region) => (region === "NY" && BOROUGHS.has(clean(city).toLowerCase()) ? "New York" : clean(city));

function tidy(rows) {
  return rows
    .map((r) => ({
      id: r.id,
      at: r.created_at,
      dish: r.dish_id,
      name: clean(r.name),
      place: clean(r.place),
      city: cityOf(r.city, clean(r.region)),
      region: clean(r.region),
      hood: clean(r.neighborhood),
      lat: Number(r.lat),
      lng: Number(r.lng),
      photo: String(r.photo ?? ""),
      rating: r.rating == null ? null : Number(r.rating),
      frame: r.frame || "",
    }))
    .filter((p) => p.id && p.dish && p.name && p.place && p.city && /^https:\/\//.test(p.photo) && isFinite(p.lat) && isFinite(p.lng));
}

// MARK: Little helpers

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const slug = (s) => clean(s).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const cityName = (p) => (p.region ? `${p.city}, ${p.region}` : p.city);
const cityKey = (p) => slug(p.region ? `${p.city} ${p.region}` : p.city);
const label = (r) => (r == null ? "" : r.toFixed(1));
const month = (iso) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
// The photo's shape, width over height: the app's "4:3" is a tall photo (3 wide, 4 high), "wide" a landscape one.
const aspect = (frame) => (frame === "4:3" ? 3 / 4 : frame === "wide" ? 4 / 3 : 1);

// The app's score colours (Design/Theme.swift, ScoreTone): lavender, orchid, bubblegum at 1, 3 and 5, then
// coral, peach, mango, citron and lime to 10, blended between.
function tone(r) {
  const low = [[185, 166, 255], [224, 140, 240], [255, 111, 181]];
  const stops = [[255, 111, 181], [255, 126, 138], [255, 159, 90], [255, 203, 69], [215, 236, 62], [166, 232, 58]];
  let a, b, f;
  if (r < 5) {
    const t = Math.min(2, Math.max(0, (r - 1) / 2)), n = Math.min(1, Math.floor(t));
    [a, b, f] = [low[n], low[n + 1], t - n];
  } else {
    const t = Math.min(5, Math.max(0, r - 5)), n = Math.min(4, Math.floor(t));
    [a, b, f] = [stops[n], stops[n + 1], t - n];
  }
  return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * f)).join(",")})`;
}

const score = (r, cls = "score") => (r == null ? "" : `<span class="${cls}" style="background:${tone(r)}">${label(r)}</span>`);
const maps = (p) => `https://maps.apple.com/?q=${encodeURIComponent(p.place)}&ll=${p.lat},${p.lng}`;

// MARK: Page pieces

function head({ title, description, path, image, root, extra = "", appArg }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="color-scheme" content="light">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${SITE}${path}">
<meta name="apple-itunes-app" content="app-id=${APP_ID}${appArg ? `, app-argument=${esc(appArg)}` : ""}">
<meta property="og:site_name" content="Ate10">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${SITE}${path}">
${image ? `<meta property="og:image" content="${esc(image)}">\n<meta name="twitter:card" content="summary_large_image">` : ""}
<link rel="icon" href="${root}favicon.ico" sizes="48x48">
<link rel="icon" href="${root}assets/icon-192.png" type="image/png" sizes="192x192">
<link rel="apple-touch-icon" href="${root}assets/icon.png">
<link rel="preload" href="${root}fonts/GeneralSans-Medium.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${root}assets/site.css">
<script type="module">
  import { analytics } from "https://esm.sh/@heycatch/sdk@0.8.6";
  analytics.init({
    projectKey: "hck_pk_D66A5opoh7z4lXiLBcz-D2A_7ObPtXeG",
    install: { framework: "web", agent: "claude-code" },
    requestBatching: false,
  });
</script>
${extra}
</head>
<body>
<header class="bar">
  <a class="logo" href="${root}" aria-label="Ate10 home">${LOGO}</a>
  <a class="store" href="${APP_URL}" target="_blank" rel="noopener">${badge()}</a>
</header>
`;
}

function foot(root) {
  return `<footer class="foot">
  <a href="${APP_URL}" target="_blank" rel="noopener">Get Ate10</a>
  <a href="${root}privacy.html">Privacy</a>
  <a href="${root}terms.html">Terms</a>
  <a href="${root}support.html">Support</a>
</footer>
<div class="modal" id="modal" hidden>
  <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="m-name">
    <button class="x" type="button" aria-label="Close"><svg viewBox="0 0 256 256" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M205.66,194.34a8,8,0,0,1-11.32,11.32L128,139.31,61.66,205.66a8,8,0,0,1-11.32-11.32L116.69,128,50.34,61.66A8,8,0,0,1,61.66,50.34L128,116.69l66.34-66.35a8,8,0,0,1,11.32,11.32L139.31,128Z"/></svg></button>
    <div class="m-photo"><img id="m-img" alt=""><span id="m-score" class="score big"></span></div>
    <div class="m-body">
      <h2 id="m-name"></h2>
      <p id="m-where" class="where"></p>
      <p id="m-when" class="when"></p>
      <div class="acts">
        <a id="m-maps" class="btn" target="_blank" rel="noopener">Directions</a>
        <a class="store" href="${APP_URL}" target="_blank" rel="noopener">${badge()}</a>
      </div>
    </div>
  </div>
</div>
<script src="${root}assets/site.js" defer></script>
</body>
</html>
`;
}

function tile(p, root) {
  const w = 600, h = Math.round(w / aspect(p.frame));
  return `<a class="tile" href="${root}dish/${p.dish}/" data-a="${aspect(p.frame).toFixed(4)}" data-name="${esc(p.name)}" data-place="${esc(p.place)}" data-city="${esc(cityName(p))}" data-score="${label(p.rating)}" data-tone="${p.rating == null ? "" : tone(p.rating)}" data-photo="${esc(p.photo)}" data-maps="${esc(maps(p))}" data-when="${esc(month(p.at))}"><img src="${esc(p.photo)}" alt="${esc(p.name)} at ${esc(p.place)}" width="${w}" height="${h}" loading="lazy" decoding="async"><span class="cap"><b>${esc(p.name)}</b><span>${esc(p.place)}</span></span>${score(p.rating)}</a>`;
}

const grid = (posts, root) => `<div class="grid" id="grid">${posts.map((p) => tile(p, root)).join("")}</div>`;

function chips(cities, root, on) {
  return `<nav class="chips" aria-label="Cities"><a href="${root}"${on ? "" : ' aria-current="page"'}>Everywhere</a>${cities
    .map((c) => `<a href="${root}city/${c.key}/"${c.key === on ? ' aria-current="page"' : ""}>${esc(c.name)}</a>`)
    .join("")}</nav>`;
}

// MARK: Pages

function homePage(posts, cities) {
  const root = "./";
  return (
    head({
      title: "Ate10 · What people are eating",
      description: "Real dishes rated by real people at restaurants near you. See what to order, then get Ate10 to rate your own.",
      path: "/",
      image: posts[0]?.photo,
      root,
    }) +
    `<main>
<section class="intro"><h1>What people are eating</h1><p>Dishes rated on Ate10.</p></section>
${chips(cities, root)}
${grid(posts, root)}
</main>
` +
    foot(root)
  );
}

function cityPage(c, posts, cities) {
  const root = "../../";
  const rated = posts.filter((p) => p.rating != null).length;
  return (
    head({
      title: `Best dishes in ${c.name} · Ate10`,
      description: `${posts.length} dish${posts.length === 1 ? "" : "es"} rated in ${c.name} on Ate10: what to order at ${[...new Set(posts.map((p) => p.place))].slice(0, 3).join(", ")} and more.`,
      path: `/city/${c.key}/`,
      image: posts[0]?.photo,
      root,
    }) +
    `<main>
<section class="intro"><h1>Dishes in ${esc(c.name)}</h1><p>${rated} rating${rated === 1 ? "" : "s"} from people eating in ${esc(c.city)}.</p></section>
${chips(cities, root, c.key)}
${grid(posts, root)}
</main>
` +
    foot(root)
  );
}

function dishPage(d, more) {
  const root = "../../";
  const p = d.posts[0];
  const rated = d.posts.filter((x) => x.rating != null);
  const avg = rated.length ? rated.reduce((s, x) => s + x.rating, 0) / rated.length : null;
  const where = [p.place, p.hood, cityName(p)].filter(Boolean).join(" · ");
  const ld = {
    "@context": "https://schema.org",
    "@type": "Restaurant",
    name: p.place,
    address: { "@type": "PostalAddress", addressLocality: p.city, ...(p.region ? { addressRegion: p.region } : {}) },
    geo: { "@type": "GeoCoordinates", latitude: p.lat, longitude: p.lng },
    image: d.posts.map((x) => x.photo).slice(0, 5),
    hasMenu: { "@type": "Menu", hasMenuSection: { "@type": "MenuSection", hasMenuItem: { "@type": "MenuItem", name: p.name } } },
  };
  const title = `${p.name} at ${p.place}, ${cityName(p)} · Ate10`;
  const description = `${p.name} at ${p.place} in ${cityName(p)}${avg != null ? `, rated ${label(avg)} out of 10` : ""} on Ate10. See the photos, then get directions.`;
  return (
    head({
      title,
      description,
      path: `/dish/${p.dish}/`,
      image: p.photo,
      root,
      appArg: `${SITE}/dish/${p.dish}`,
      extra: `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>`,
    }) +
    `<main class="dish">
<article>
  <div class="hero" style="aspect-ratio:${aspect(p.frame)}"><img src="${esc(p.photo)}" alt="${esc(p.name)} at ${esc(p.place)}">${score(avg, "score big")}</div>
  <h1>${esc(p.name)}</h1>
  <p class="where">${esc(where)}</p>
  <p class="when">${avg != null ? `${label(avg)} average from ${rated.length} rating${rated.length === 1 ? "" : "s"} · ` : ""}Rated ${esc(month(p.at))}</p>
  <div class="acts">
    <a class="btn" href="${esc(maps(p))}" target="_blank" rel="noopener">Directions</a>
    <a class="store" href="${APP_URL}" target="_blank" rel="noopener">${badge()}</a>
  </div>
  ${d.posts.length > 1 ? `<h2>More photos</h2>${grid(d.posts.slice(1), root)}` : ""}
</article>
${more.length ? `<h2>More in ${esc(p.city)}</h2>${grid(more, root)}` : ""}
</main>
` +
    foot(root)
  );
}


// MARK: Roy's page (/u/roy)
// The maker's own page: a few lines about Ate10, then everything he's posted that web_feed shows (real restaurants
// only), best first, one city at a time. web_feed carries no account, so his posts are the ones whose photo sits in
// his photo folder (photos/<his user id>/...).

const ROY = {
  id: "62fe0a17-07b1-4a68-be07-1de2fc736312",
  handle: "roy",
  face: "https://tadlweejyjxctzihohon.supabase.co/storage/v1/object/public/photos/62fe0a17-07b1-4a68-be07-1de2fc736312/12bae909-c2fb-492e-834d-b3e5c5728b80.jpg",
};

const best = (a, b) => (b.rating ?? -1) - (a.rating ?? -1) || String(b.at).localeCompare(String(a.at));

function royPage(mine) {
  const root = "../../";
  const groups = new Map();
  for (const p of [...mine].sort(best)) {
    const key = cityKey(p);
    if (!groups.has(key)) groups.set(key, { key, name: p.city, posts: [] });
    groups.get(key).posts.push(p);
  }
  // Los Angeles first (home), then the rest by how much he's had there.
  const cities = [...groups.values()].sort((a, b) => (b.key === "los-angeles-ca") - (a.key === "los-angeles-ca") || b.posts.length - a.posts.length || a.name.localeCompare(b.name));
  const first = cities[0];
  const top = [...mine].sort(best)[0];
  return (
    head({
      title: "Roy Kim (@roy) · Ate10",
      description: `Everything Roy Kim, who makes Ate10, has eaten and rated: ${mine.length} dishes${first ? `, best first, from ${cities.slice(0, 3).map((c) => c.name).join(", ")}` : ""}.`,
      path: `/u/${ROY.handle}`,
      image: top?.photo,
      root,
      appArg: `${SITE}/u/${ROY.handle}`,
      extra: `<style>
  .me { display: flex; align-items: center; gap: 12px; padding-top: 28px; }
  .me img { width: 48px; height: 48px; border-radius: 50%; object-fit: cover; box-shadow: inset 0 0 0 1px var(--line); background: var(--soft); }
  .me h1 { margin: 0; font-size: 20px; line-height: 1.2; font-weight: 600; letter-spacing: -.01em; }
  .me p { margin: 2px 0 0; color: var(--ink2); }
  .bio { max-width: 40em; }
  .bio > p { margin: 16px 0 0; font-size: 17px; line-height: 1.5; }
  .grid[hidden] { display: none; }
  .had { margin: 36px 0 0; font-size: 20px; font-weight: 600; }
  .chips button { flex: none; padding: 8px 14px; border: 0; border-radius: 999px; background: var(--soft); color: inherit; font: inherit; font-weight: 500; font-size: 14px; white-space: nowrap; cursor: pointer; }
  .chips button[aria-pressed="true"] { background: var(--ink); color: var(--paper); }
  .chips button small { font-size: inherit; opacity: .6; margin-left: 4px; }
</style>`,
    }) +
    `<main>
<section class="bio">
  <div class="me"><img src="${esc(ROY.face)}" alt="Roy Kim"><div><h1>Roy Kim</h1><p>@${ROY.handle}</p></div></div>
  <p>Camera eats first. I take a photo of every dish before I dig in, so I built Ate10 to remember what I ate, not just where. It’s a place to rate dishes out of 10, discover what people nearby are actually eating, and find your next great bite.</p>
</section>
<h2 class="had">Everything I've had, best first</h2>
<nav class="chips" aria-label="Cities">${cities
      .map((c) => `<button type="button" data-city="${c.key}" aria-pressed="${c === first}">${esc(c.name)}<small>${c.posts.length}</small></button>`)
      .join("")}</nav>
${cities.map((c) => `<div class="grid" data-city="${c.key}"${c === first ? "" : " hidden"}>${c.posts.map((p) => tile(p, root)).join("")}</div>`).join("\n")}
</main>
<script>
  // City chips: show that city's dishes (each city's grid is laid out on its own by site.js).
  (function () {
    var chips = document.querySelectorAll(".chips button"), grids = document.querySelectorAll(".grid[data-city]");
    function pick(key) {
      chips.forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.city === key)); });
      grids.forEach(function (g) { g.hidden = g.dataset.city !== key; });
      window.dispatchEvent(new Event("resize"));
    }
    chips.forEach(function (b) { b.addEventListener("click", function () { pick(b.dataset.city); history.replaceState(null, "", "#" + b.dataset.city); }); });
    var asked = location.hash.slice(1);
    if (asked && document.querySelector('.grid[data-city="' + asked + '"]')) pick(asked);
  })();
</script>
` +
    foot(root)
  );
}


// MARK: The new city page (preview, /preview/<city>/)
// A white, quieter take on a city's page: it opens on a globe of the feed's own photos turning (as tiles, the feed's
// rounded squares, set on the sphere as a grid would be), with "People ate n dishes in x cities.", then the globe
// opens up in 3D (its tiles flying outward past the viewer) and the feed rises in under the title.
// Not indexed or linked while it's a preview; the city's real page stays as it is.

function previewPage(c, posts, cities, all) {
  const root = "../../";
  const n = all.length, x = cities.length;
  const line = `People ate ${n.toLocaleString("en-US")} dishes in ${x} ${x === 1 ? "city" : "cities"}.`;
  // The globe: this city's newest photos first, then everywhere's, 48 in all (each a real post's photo).
  const seen = new Set(), faces = [];
  for (const p of [...posts, ...all]) {
    if (faces.length >= 48) break;
    if (seen.has(p.photo)) continue;
    seen.add(p.photo);
    faces.push(p.photo);
  }
  return (
    head({
      title: `Best dishes in ${c.name} · Ate10`,
      description: `${posts.length} dishes rated in ${c.name} on Ate10.`,
      path: `/preview/${c.key}/`,
      image: posts[0]?.photo,
      root,
      extra: `<meta name="robots" content="noindex">
<style>
  :root { --paper: #fff; --soft: #f2f2f2; }
  body { background: #fff; }
  .bar { background: #fff; border-bottom: 0; -webkit-backdrop-filter: none; backdrop-filter: none; }
  .lead { padding: 40px 0 8px; }
  .lead h1 { margin: 0; max-width: 16em; text-wrap: balance; font-size: 28px; line-height: 1.15; font-weight: 500; letter-spacing: -.02em; }
  .cities { display: flex; gap: 20px; overflow-x: auto; padding: 20px 0 24px; scrollbar-width: none; font-size: 15px; }
  .cities::-webkit-scrollbar { display: none; }
  .cities a { flex: none; color: var(--ink3); text-decoration: none; white-space: nowrap; }
  .cities a[aria-current] { color: var(--ink); }
  .tile .cap { padding: 48px 54px 12px 14px; background: linear-gradient(transparent, rgba(0,0,0,.42)); }
  .tile .cap b { font-weight: 500; }
  .foot { color: var(--ink3); }
  @media (min-width: 720px) { .lead { padding-top: 64px; } .lead h1 { font-size: 40px; } }

  /* The intro: white, the globe in the middle, the line under it. */
  .intro2 { position: fixed; inset: 0; z-index: 30; background: #fff; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 40px; padding: 24px; }
  .intro2[hidden] { display: none; }
  .stage { width: var(--d); height: var(--d); perspective: 900px; --d: min(76vw, 360px); }
  .globe { position: relative; width: 100%; height: 100%; transform-style: preserve-3d; will-change: transform; }
  .globe img { position: absolute; left: 50%; top: 50%; width: var(--s); height: var(--s); margin: calc(var(--s) / -2); border-radius: calc(var(--s) * .32); object-fit: cover;   /* rounder than the feed's tiles, so the sphere reads round */
    background: var(--soft); backface-visibility: hidden; -webkit-backface-visibility: hidden; opacity: 0; transition: opacity .4s; --s: calc(var(--d) * .19); }
  .globe img.on { opacity: 1; }
  .globe.inside img { backface-visibility: visible; -webkit-backface-visibility: visible; }
  .intro2 h1 { margin: 0; max-width: 16em; text-wrap: balance; font-size: 28px; line-height: 1.15; font-weight: 500; letter-spacing: -.02em; text-align: center; transform-origin: 0 0; }
  @media (min-width: 720px) { .intro2 h1 { font-size: 40px; } }
  /* While the intro plays, the feed waits under it; then it rises in, tile by tile. */
  .waiting .lead h1, .waiting .grid .tile, .waiting .cities { opacity: 0; }
  .rise { animation: rise .7s cubic-bezier(.2,.8,.2,1) both; }
  @keyframes rise { from { opacity: 0; transform: translateY(28px); } to { opacity: 1; transform: none; } }
  @media (prefers-reduced-motion: reduce) { .intro2 { display: none; } .waiting .lead h1, .waiting .grid .tile, .waiting .cities { opacity: 1; } }
</style>`,
    }) +
    `<div class="intro2" id="intro" aria-hidden="true">
  <div class="stage"><div class="globe" id="globe">${faces.map((f) => `<img src="${esc(f)}" alt="" decoding="async">`).join("")}</div></div>
  <h1>${esc(line)}</h1>
</div>
<main>
<section class="lead"><h1>${esc(line)}</h1></section>
<nav class="cities" aria-label="Cities"><a href="${root}">Everywhere</a>${cities
      .map((k) => `<a href="${root}${k.key === c.key ? "preview" : "city"}/${k.key}/"${k.key === c.key ? ' aria-current="page"' : ""}>${esc(k.city)}</a>`)
      .join("")}</nav>
${grid(posts, root)}
</main>
<script>
{
  const intro = document.getElementById("intro"), globe = document.getElementById("globe");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const doc = document.documentElement;
  if (reduce) { intro.hidden = true; }
  else {
    doc.classList.add("waiting");
    // Photos on a sphere as the feed's tiles would sit in a grid, wrapped round it: rows of latitude an even step
    // apart, each row as many tiles as fit its circumference, so every tile has the same gap to its neighbours and
    // stands upright (no tile twisted). Photos repeat if the rows want more than there are.
    const pics = [...globe.querySelectorAll("img")].map((im) => im.getAttribute("src"));
    let imgs = [], cells = [];
    const deg = 180 / Math.PI;
    // Each tile: turned to its longitude and latitude, then out along its own direction by r (the radius).
    const place = (r) => imgs.forEach((im, i) => {
      const c = cells[i];
      im.style.transform = "rotateY(" + c.lon * deg + "deg) rotateX(" + c.lat * deg + "deg) translateZ(" + r + "px)";
    });
    const build = () => {
      // 12px between tiles, every way: rows a tile plus 12 apart (along the surface), and in each row the tiles
      // widened a touch so the row closes on itself with exactly 12 between each.
      const R = globe.clientWidth * .5, side = globe.clientWidth * .19, gap = 12, pitch = side + gap;
      const step = pitch / R, rows = [];
      for (let lat = 0; lat < Math.PI / 2 - step * .35; lat += step) { rows.push(lat); if (lat) rows.push(-lat); }
      cells = [];
      rows.sort((a, b) => b - a).forEach((lat, r) => {
        const around = 2 * Math.PI * R * Math.cos(lat), count = Math.max(1, Math.round(around / pitch));
        const width = around / count - gap;
        for (let k = 0; k < count; k++) cells.push({ lat, lon: (k / count) * 2 * Math.PI, width });
      });
      globe.textContent = "";
      imgs = cells.map((c, i) => {
        const im = new Image();
        im.alt = ""; im.decoding = "async";
        im.addEventListener("load", () => im.classList.add("on"));
        im.src = pics[i % pics.length];
        im.style.width = c.width + "px";
        im.style.height = side + "px";
        im.style.margin = (-side / 2) + "px 0 0 " + (-c.width / 2) + "px";
        im.style.borderRadius = (side * .26) + "px";
        globe.appendChild(im);
        return im;
      });
      place(R);
    };
    build();
    let resized; addEventListener("resize", () => { clearTimeout(resized); resized = setTimeout(build, 150); });

    // The spin: in fast and settling (a flick slowing down), a beat of cruising, then out. Out is a real 3D move,
    // not a flat zoom: the sphere opens up, every tile flying outward along its own direction while it keeps
    // turning, so the near ones rush past the viewer and you end up inside it, the far side's tiles (seen from
    // within now) sweeping round you as it all thins away.
    const IN = 1800, HOLD = 2600, OUT = 1300;
    const ease = (t) => 1 - Math.pow(1 - t, 3), inOut = (t) => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    let angle = 0, last = performance.now(), start = last, out = 0, done = false, inside = false;
    const tilt = -16;
    function frame(now) {
      const dt = Math.min(48, now - last) / 1000; last = now;
      const t = now - start;
      let v;   // degrees a second
      if (t < IN) v = 18 + 160 * (1 - ease(t / IN));   // a slow, easy turn
      else if (t < IN + HOLD) v = 18;
      else { out = Math.min(1, (t - IN - HOLD) / OUT); v = 18 + 150 * inOut(out); }
      angle += v * dt;
      if (out > 0) {
        place(globe.clientWidth * .5 * (1 + 7 * inOut(out)));
        if (!inside && out > .3) { inside = true; globe.classList.add("inside"); }
      }
      globe.style.transform = "rotateX(" + (tilt * (1 - inOut(out))) + "deg) rotateY(" + angle + "deg)";
      globe.style.opacity = String(1 - ease(Math.max(0, (out - .45) / .55)));
      if (out > .3 && !reveal.started) reveal();
      if (!done) requestAnimationFrame(frame);
    }
    // As the globe spins out, the line lifts toward the page's title and hands over to it, and the feed rises in
    // under it, tile by tile, from the top.
    function reveal() {
      reveal.started = true;
      const from = intro.querySelector("h1"), to = document.querySelector(".lead h1");
      const lift = to.getBoundingClientRect().top - from.getBoundingClientRect().top;
      from.style.transition = "transform .7s cubic-bezier(.65,0,.25,1), opacity .45s .15s";
      from.style.transform = "translateY(" + lift + "px)";
      from.style.opacity = "0";
      intro.style.transition = "background-color .5s .25s";
      intro.style.backgroundColor = "rgba(255,255,255,0)";
      intro.style.pointerEvents = "none";
      setTimeout(() => {
        doc.classList.remove("waiting");
        to.classList.add("rise");
        document.querySelector(".cities").classList.add("rise");
        document.querySelector(".cities").style.animationDelay = "60ms";
        const at = (el) => el.getBoundingClientRect();
        const tiles = [...document.querySelectorAll(".grid .tile")]
          .filter((el) => at(el).top < innerHeight + 200)
          .sort((p, q) => at(p).top - at(q).top || at(p).left - at(q).left);
        tiles.forEach((el, i) => { el.style.animationDelay = (120 + i * 45) + "ms"; el.classList.add("rise"); });
      }, 300);
      setTimeout(() => { intro.hidden = true; done = true; }, 1300);
    }
    // A tap or a key skips straight to the feed.
    const skip = () => { if (!reveal.started) { start = performance.now() - IN - HOLD - OUT * .3; } };
    intro.addEventListener("pointerdown", skip);
    addEventListener("keydown", skip, { once: true });
    requestAnimationFrame(frame);
  }
}
</script>
` +
    foot(root)
  );
}

// MARK: Build

async function main() {
  const posts = tidy(await load());
  if (!posts.length) throw new Error("web_feed returned no posts: not replacing the site with an empty one");

  // Cities, most posts first.
  const byCity = new Map();
  for (const p of posts) {
    const key = cityKey(p);
    if (!byCity.has(key)) byCity.set(key, { key, name: cityName(p), city: p.city, posts: [] });
    byCity.get(key).posts.push(p);
  }
  const cities = [...byCity.values()].sort((a, b) => b.posts.length - a.posts.length || a.name.localeCompare(b.name));

  // Dishes, each with its posts (newest first, as the rows come).
  const byDish = new Map();
  for (const p of posts) {
    if (!byDish.has(p.dish)) byDish.set(p.dish, { id: p.dish, posts: [] });
    byDish.get(p.dish).posts.push(p);
  }

  await rm(join(ROOT, "city"), { recursive: true, force: true });
  await rm(join(ROOT, "dish"), { recursive: true, force: true });

  await writeFile(join(ROOT, "index.html"), homePage(posts, cities));
  for (const c of cities) {
    await mkdir(join(ROOT, "city", c.key), { recursive: true });
    await writeFile(join(ROOT, "city", c.key, "index.html"), cityPage(c, c.posts, cities));
  }
  // The new city page, as a preview (Los Angeles for now).
  await rm(join(ROOT, "preview"), { recursive: true, force: true });
  for (const c of cities.filter((k) => k.key === "los-angeles-ca")) {
    await mkdir(join(ROOT, "preview", c.key), { recursive: true });
    await writeFile(join(ROOT, "preview", c.key, "index.html"), previewPage(c, c.posts, cities, posts));
  }
  for (const d of byDish.values()) {
    const key = cityKey(d.posts[0]);
    const more = byCity.get(key).posts.filter((p) => p.dish !== d.id).slice(0, 12);
    await mkdir(join(ROOT, "dish", d.id), { recursive: true });
    await writeFile(join(ROOT, "dish", d.id, "index.html"), dishPage(d, more));
  }

  // Roy's page, from his own posts (kept as it is if none come through, so it's never emptied).
  const mine = posts.filter((p) => p.photo.includes(`/photos/${ROY.id}/`));
  if (mine.length) {
    await mkdir(join(ROOT, "u", ROY.handle), { recursive: true });
    await writeFile(join(ROOT, "u", ROY.handle, "index.html"), royPage(mine));
  }

  const latest = (list) => list.map((p) => p.at).sort().pop();
  const urls = [
    { loc: "/", at: latest(posts) },
    ...cities.map((c) => ({ loc: `/city/${c.key}/`, at: latest(c.posts) })),
    ...(mine.length ? [{ loc: `/u/${ROY.handle}`, at: latest(mine) }] : []),
    ...[...byDish.values()].map((d) => ({ loc: `/dish/${d.id}/`, at: latest(d.posts) })),
  ];
  await writeFile(
    join(ROOT, "sitemap.xml"),
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
      .map((u) => `  <url><loc>${SITE}${u.loc}</loc><lastmod>${u.at.slice(0, 10)}</lastmod></url>`)
      .join("\n")}\n</urlset>\n`,
  );
  console.log(`Built ${posts.length} posts, ${byDish.size} dishes, ${cities.length} cities, ${mine.length} on Roy's page.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
