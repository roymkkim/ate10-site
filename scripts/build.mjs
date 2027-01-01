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
  // A filter on the current time makes every request's address new, so no cache between here and the database can
  // hand back an old copy (one did, from Dec 19 to 23: the site kept rebuilding the same 99 posts).
  const now = encodeURIComponent(new Date().toISOString());
  const url = `${SUPABASE}/rest/v1/web_feed?select=*&order=created_at.desc&limit=5000&created_at=lte.${now}`;
  const res = await fetch(url, { cache: "no-store", headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, "Cache-Control": "no-cache" } });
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
      said: clean(r.caption),
    }))
    .filter((p) => p.id && p.dish && p.name && p.place && p.city && /^https:\/\//.test(p.photo) && isFinite(p.lat) && isFinite(p.lng));
}

// MARK: Little helpers

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const slug = (s) => clean(s).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const cityName = (p) => (p.region ? `${p.city}, ${p.region}` : p.city);
const cityKey = (p) => slug(p.region ? `${p.city} ${p.region}` : p.city);
// A perfect score reads "10" (as in the app), never "10.0"; every other one keeps its tenth.
const label = (r) => (r == null ? "" : r >= 10 ? "10" : r.toFixed(1));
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

function head({ title, description, path, image, root, extra = "", appArg, logo = LOGO_BALL, store = true }) {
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
<meta property="og:site_name" content="ate10">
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
  <a class="logo" href="${root}" aria-label="ate10 home">${logo}</a>
${store ? `  <a class="store" href="${APP_URL}" target="_blank" rel="noopener">${badge()}</a>
` : ""}</header>
`;
}

function foot(root) {
  return `<footer class="foot">
  <a href="${APP_URL}" target="_blank" rel="noopener">Get ate10</a>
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

function tile(p, root, said = false) {
  const w = 600, h = Math.round(w / aspect(p.frame));
  return `<a class="tile" href="${root}dish/${p.dish}/" data-a="${aspect(p.frame).toFixed(4)}" data-name="${esc(p.name)}" data-place="${esc(p.place)}" data-city="${esc(cityName(p))}" data-score="${label(p.rating)}" data-tone="${p.rating == null ? "" : tone(p.rating)}" data-photo="${esc(p.photo)}" data-maps="${esc(maps(p))}" data-when="${esc(month(p.at))}"><img src="${esc(p.photo)}" alt="${esc(p.name)} at ${esc(p.place)}" width="${w}" height="${h}" loading="lazy" decoding="async"><span class="cap">${said && p.said ? `<q>${esc(p.said)}</q>` : ""}<b>${esc(p.name)}</b><span>${esc(p.place)}</span></span>${score(p.rating)}</a>`;
}

const grid = (posts, root, said = false) => `<div class="grid" id="grid">${posts.map((p) => tile(p, root, said)).join("")}</div>`;

function chips(cities, root, on) {
  return `<nav class="chips" aria-label="Cities"><a href="${root}"${on ? "" : ' aria-current="page"'}>Everywhere</a>${cities
    .map((c) => `<a href="${root}city/${c.key}/"${c.key === on ? ' aria-current="page"' : ""}>${esc(c.name)}</a>`)
    .join("")}</nav>`;
}

// MARK: Pages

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
  const title = `${p.name} at ${p.place}, ${cityName(p)} · ate10`;
  const description = `${p.name} at ${p.place} in ${cityName(p)}${avg != null ? `, rated ${label(avg)} out of 10` : ""} on ate10. See the photos, then get directions.`;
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
// The maker's own page: a few lines about ate10, then everything he's posted that web_feed shows (real restaurants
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
      title: "Roy Kim (@roy) · ate10",
      description: `Everything Roy Kim, who makes ate10, has eaten and rated: ${mine.length} dishes${first ? `, best first, from ${cities.slice(0, 3).map((c) => c.name).join(", ")}` : ""}.`,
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
  <p>Camera eats first. I take a photo of every dish before I dig in, so I built ate10 to remember what I ate, not just where. It’s a place to rate dishes out of 10, discover what people nearby are actually eating, and find your next great bite.</p>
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


// The feed pages' wordmark: "ate" as the app draws it, its 10 a small sphere in the score colours. The number sits on
// the sphere's face and turns toward the pointer (in perspective, as if the ball rolled to look at it); a tap counts
// it up from 1 to 10, each number in its own score colour.
// "ate" in General Sans Semibold, the app's wordmark face now (the Zodiak serif retired), outlined from the app's own
// font file with the app's -2% tracking; its viewBox is the ink with the baseline at 0, so the CSS places it by the
// letters themselves.
const ATE_D = "M380 0H493V-336C493 -467 411 -544 271 -544C142 -544 53 -464 45 -341H170C175 -401 211 -436 271 -436C329 -436 363 -401 363 -341V-309C330 -313 304 -315 274 -315C118 -315 34 -259 34 -155C34 -55 108 10 219 10C292 10 345 -16 380 -66ZM165 -159C165 -207 204 -232 283 -232C307 -232 330 -230 363 -225V-187C363 -125 320 -86 249 -86C197 -86 165 -114 165 -159ZM925 -135C905 -124 881 -118 855 -118C805 -118 777 -143 777 -205V-415H930V-534H777V-692H639V-534H531V-415H639V-173C639 -53 708 10 818 10C859 10 891 3 925 -14ZM1227 9C1357 9 1450 -60 1480 -181H1342C1326 -128 1285 -98 1224 -98C1153 -98 1111 -146 1102 -233H1481C1506 -407 1394 -544 1225 -544C1071 -544 960 -428 960 -269C960 -102 1067 9 1227 9ZM1222 -442C1288 -442 1330 -395 1334 -321H1104C1116 -400 1157 -442 1222 -442Z";
const BALL_TONES = Array.from({ length: 10 }, (_, i) => tone(i + 1));
const LOGO_BALL = `<span class="mark"><svg viewBox="34 -692 1450.5 702" width="46.1" height="22.3" aria-hidden="true"><path fill="currentColor" d="${ATE_D}"/></svg><span class="ball" id="ball" style="--c:${tone(10)}"><b id="ball-n">10</b></span></span>`;
// The wordmark's look is in assets/site.css (every page's header); the feed pages add the ball's motion (BALL_JS).
const BALL_CSS = "";
const BALL_JS = `
  {
    const ball = document.getElementById("ball"), n = document.getElementById("ball-n"), tones = ${JSON.stringify(BALL_TONES)};
    if (ball) {
      // Each number centred by its ink, not its text box (a type's figures sit low and a "1" leans right, which
      // at this size reads as off-centre): measured once per figure in the page's own font, then shifted by the
      // difference.
      const ink = {};
      const centre = () => {
        const text = n.textContent;
        if (!ink[text]) {
          const cs = getComputedStyle(n), c = document.createElement("canvas").getContext("2d");
          c.font = cs.fontWeight + " " + cs.fontSize + " " + cs.fontFamily;
          if ("letterSpacing" in c) c.letterSpacing = cs.letterSpacing;
          const m = c.measureText(text);
          // Horizontal: the ink's middle from the advance's middle (each figure its own). Vertical: General Sans's
          // figures all stand the same height, sitting a touch low in their line (measured: 3.5% of the size), so
          // they all lift by that.
          const dx = (m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2 - m.width / 2;
          ink[text] = [-dx, -parseFloat(cs.fontSize) * .035];
        }
        ball.style.setProperty("--cx", ink[text][0].toFixed(2) + "px");
        ball.style.setProperty("--cy", ink[text][1].toFixed(2) + "px");
      };
      (document.fonts?.ready || Promise.resolve()).then(centre);
      // The face turns toward the mouse: the number slides toward it on the ball's curve (foreshortened as it nears
      // the edge) and leans the same way.
      // Only a mouse is followed: on a phone the number looks straight ahead (a finger isn't something to watch).
      const fine = matchMedia("(hover: hover) and (pointer: fine)");
      addEventListener("pointermove", (e) => {
        if (e.pointerType !== "mouse" || !fine.matches) return;
        const r = ball.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
        const d = Math.hypot(dx, dy) || 1, reach = Math.min(1, d / 260), ang = Math.atan2(dy, dx), lean = reach * 0.9;
        const off = Math.sin(lean) * 4.2;
        ball.style.setProperty("--x", (Math.cos(ang) * off).toFixed(2) + "px");
        ball.style.setProperty("--y", (Math.sin(ang) * off).toFixed(2) + "px");
        ball.style.setProperty("--ry", (Math.cos(ang) * lean * 57).toFixed(1) + "deg");
        ball.style.setProperty("--rx", (-Math.sin(ang) * lean * 57).toFixed(1) + "deg");
        ball.style.setProperty("--k", (1 - reach * .12).toFixed(3));
      });
      // A tap counts 1 to 10, quick then easing into the 10, each number in its score colour.
      let counting = false;
      ball.addEventListener("click", (e) => {
        e.preventDefault(); e.stopPropagation();
        if (counting) return;
        counting = true;
        let i = 1;
        const step = () => {
          n.textContent = String(i);
          centre();
          ball.style.setProperty("--c", tones[i - 1]);
          ball.classList.remove("pop"); void ball.offsetWidth; ball.classList.add("pop");
          if (i < 10) { i++; setTimeout(step, 50 + i * i * 2.2); } else counting = false;
        };
        step();
      });
    }
  }`;

// MARK: The city page (and the home page, "Everywhere")
// A white, quieter take on a city's page. It opens on "People ate n dishes in x cities." in the middle of the screen,
// the feed's own photos floating in 3D space round it, turning slowly. A scroll (or a tap) and they organise
// themselves: each photo flies from where it floats to its own place in the feed's grid, the line settles into the
// page's title, and the feed is there.

function feedPage(c, posts, cities, all) {
  const root = c.key ? "../../" : "./";
  // The headline: everywhere's on the home page ("in 17 cities"), the city's own on its page ("in Los Angeles"), so
  // each page says what it holds (and no two pages share one).
  const n = c.key ? posts.length : all.length, x = cities.length, dishes = n === 1 ? "dish" : "dishes";
  const where = c.key ? c.city : `${x} ${x === 1 ? "city" : "cities"}`;
  const line = `People ate ${n.toLocaleString("en-US")} ${dishes} in ${where}.`;
  // A list of the page's dishes for search engines (schema.org ItemList): each links its dish page.
  const ld = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: c.key ? `Best dishes in ${c.name}` : "What people are eating",
    numberOfItems: Math.min(posts.length, 50),
    itemListElement: [...new Map(posts.map((p) => [p.dish, p])).values()].slice(0, 50).map((p, i) => ({
      "@type": "ListItem",
      position: i + 1,
      url: `${SITE}/dish/${p.dish}/`,
      name: `${p.name} at ${p.place}`,
    })),
  };
  // Photos for the cloud besides the feed's own first ones: everywhere's newest (each a real post's photo).
  const seen = new Set(posts.slice(0, 24).map((p) => p.photo)), extra = [];
  for (const p of all) {
    if (extra.length >= 24) break;
    if (seen.has(p.photo)) continue;
    seen.add(p.photo);
    extra.push(p.photo);
  }
  return (
    head({
      title: c.key ? `Best dishes in ${c.name} · ate10` : "ate10 · What people are eating",
      description: c.key
        ? `${posts.length} dish${posts.length === 1 ? "" : "es"} rated in ${c.name} on ate10: what to order at ${[...new Set(posts.map((p) => p.place))].slice(0, 3).join(", ")} and more.`
        : "Real dishes rated by real people at restaurants near you. See what to order, then get ate10 to rate your own.",
      logo: LOGO_BALL,
      store: false,
      path: c.key ? `/city/${c.key}/` : `/`,
      image: posts[0]?.photo,
      root,
      extra: `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>
<link rel="preload" as="image" href="${root}assets/icon.png" fetchpriority="high">
<link rel="preload" as="image" href="${BADGE}" fetchpriority="high">
<style>
  :root { --paper: #fff; --soft: #f2f2f2; }${BALL_CSS}
  body { background: #fff; }
  /* The bar: just the wordmark, centred (the App Store badge is the feed's first tile). */
  /* The bar: the app's profile glass. No white wash: the feed slides under it and goes progressively softer toward
     the top edge (one soft blur, full at the edge and easing away over its height, so there's no line where it
     stops), fading in over the first 32px of scroll so the page at rest runs clean. */
  .bar { justify-content: center; background: none; border-bottom: 0; -webkit-backdrop-filter: none; backdrop-filter: none; isolation: isolate;
    padding-top: calc(env(safe-area-inset-top) + 14px); padding-bottom: 14px; }
  .bar::before { content: ""; position: absolute; z-index: -1; inset: 0 0 -44px; pointer-events: none; opacity: var(--veil, 0);
    -webkit-backdrop-filter: blur(9px); backdrop-filter: blur(9px);
    -webkit-mask-image: linear-gradient(#000 0, #000 14%, rgba(0,0,0,.78) 30%, rgba(0,0,0,.5) 46%, rgba(0,0,0,.25) 62%, rgba(0,0,0,.08) 80%, transparent);
    mask-image: linear-gradient(#000 0, #000 14%, rgba(0,0,0,.78) 30%, rgba(0,0,0,.5) 46%, rgba(0,0,0,.25) 62%, rgba(0,0,0,.08) 80%, transparent); }
  /* One rhythm, in steps of 8: the bar to the title 40 (56 wide), the title to the cities 16, the cities to the
     feed 24 (32 wide), the cities' own line box kept tight so each gap is what it says. */
  .lead { padding: 48px 0 0; text-align: center; }
  /* The first tile is ate10's own: the app icon, a line, the App Store badge, on the feed's soft grey. */
  .tile.app { display: flex; flex-direction: column; justify-content: space-between; aspect-ratio: 3 / 4; padding: 18px; background: var(--soft); color: var(--ink); }
  .tile.app { text-decoration: none; }
  /* Until the icon and Apple's badge arrive, their shapes hold the place (ghosts in a darker grey), so the tile
     never shows half-empty. */
  .tile.app .icon { width: 64px; height: 64px; border-radius: 14.5px; box-shadow: 0 0 0 1px rgba(0,0,0,.06); background: #e4e4e4; }
  .tile.app .get img { border-radius: 7px; background: #e4e4e4; }
  .tile.app p { margin: 0; font-size: 19px; line-height: 1.15; font-weight: 500; letter-spacing: -.02em; text-wrap: balance; }
  .tile.app .get { display: inline-block; margin-top: 14px; line-height: 0; }
  .tile.app .get img { height: 40px; width: 120px; }
  @media (min-width: 720px) { .tile.app { padding: 22px; } .tile.app p { font-size: 22px; } .tile.app .icon { width: 80px; height: 80px; border-radius: 18px; } }
  .lead h1 { margin: 0 auto; max-width: 14em; text-wrap: balance; font-size: 30px; line-height: 1.1; font-weight: 600; letter-spacing: -.024em; }
  /* As the app's "Ate Japchae at Home": the joining words a step lighter, so the eye lands on what and where. */
  h1 .dim { color: #8d8d8d; }
  .cities { display: flex; justify-content: safe center; gap: 8px; overflow-x: auto; margin: 24px calc(-1 * var(--edge)) 20px; padding: 0 var(--edge); scrollbar-width: none; }
  .cities::-webkit-scrollbar { display: none; }
  /* The app's chips: a soft capsule, 40 tall, semibold; the one you're on in ink. */
  .cities a { flex: none; display: flex; align-items: center; height: 40px; padding: 0 16px; border-radius: 999px; background: var(--soft); color: var(--ink);
    text-decoration: none; white-space: nowrap; font-size: 15px; font-weight: 600; letter-spacing: -.005em; }
  .cities a[aria-current] { background: var(--ink); color: #fff; }
  .tile .cap { padding: 48px 54px 12px 14px; background: linear-gradient(transparent, rgba(0,0,0,.42)); }
  .tile .cap b { font-weight: 500; }
  /* What the person said about it, first, as a post reads: two lines at most, then the dish and the place. */
  .tile .cap q { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; margin-bottom: 6px; font-size: 14px; line-height: 1.3; quotes: "“" "”"; }
  .tile .cap q + b { font-size: 13px; }
  .tile:has(q) .cap { padding-top: 72px; background: linear-gradient(transparent, rgba(0,0,0,.58)); }
  .foot { color: var(--ink3); }
  @media (min-width: 720px) { .lead { padding-top: 64px; } .lead h1 { font-size: 44px; } .cities { margin: 32px calc(-1 * var(--edge)) 28px; } }

  /* The intro: the line in the middle, the photos floating round it in 3D. */
  .cloud { position: fixed; inset: 0; z-index: 30; background: #fff; overflow: hidden; perspective: 1100px; touch-action: none; cursor: pointer; }
  .cloud[hidden] { display: none; }
  .space { position: absolute; left: 50%; top: 50%; width: 0; height: 0; transform-style: preserve-3d; }
  .space img { position: absolute; object-fit: cover; background: var(--soft); will-change: transform; }
  .cloud h1 { position: absolute; left: 50%; top: 50%; width: min(16em, calc(100vw - 48px)); margin: 0; transform: translate(-50%, -50%);
    font-size: 32px; line-height: 1.1; font-weight: 600; letter-spacing: -.024em; text-align: center; text-wrap: balance; transform-origin: 50% 0; }
  /* The numbers tick up: each holds its final width the whole time (so the line never reflows), counting in
     even-width figures and settling into the type's own at the end. */
  .num { display: inline-block; text-align: center; white-space: nowrap; }
  .num.counting { font-variant-numeric: tabular-nums; }
  .cloud .hint { position: absolute; left: 50%; bottom: calc(env(safe-area-inset-bottom) + 28px); transform: translateX(-50%); color: var(--ink3);
    line-height: 0; animation: nudge 1.8s ease-in-out infinite; }
  @keyframes nudge { 50% { transform: translate(-50%, 6px); } }
  @media (min-width: 720px) { .cloud h1 { width: 14em; font-size: 44px; } }
  /* Photos on their way to the feed: out of the 3D space, on the page's own plane. */
  .flying { position: fixed; z-index: 31; object-fit: cover; pointer-events: none; }
  /* While the intro shows, the feed waits under it; the photos that fly land as its tiles, and the rest fade in. */
  .waiting body, .held body { overflow: hidden; }
  .waiting .lead h1, .waiting .cities, .waiting .grid .tile { opacity: 0; }
  .grid .tile.landed .cap, .grid .tile.landed .score { animation: rise .45s ease-out both; }
  .rise { animation: rise .6s cubic-bezier(.2,.8,.2,1) both; }
  @keyframes rise { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; } }
  @media (prefers-reduced-motion: reduce) { .cloud { display: none; } .waiting body { overflow: auto; } .waiting .lead h1, .waiting .cities, .waiting .grid .tile { opacity: 1; } }
</style>`,
    }) +
    `<div class="cloud" id="cloud" role="button" tabindex="0" aria-label="See the dishes">
  <div class="space" id="space"></div>
  <h1><span class="dim">People ate</span> <span class="num" data-n="${n}">${n.toLocaleString("en-US")}</span> ${dishes} <span class="dim">in</span> ${c.key ? esc(c.city) : `<span class="num" data-n="${x}">${x}</span> ${x === 1 ? "city" : "cities"}`}.</h1>
  <span class="hint" aria-hidden="true"><svg viewBox="0 0 256 256" width="22" height="22"><path fill="currentColor" d="M213.66,101.66l-80,80a8,8,0,0,1-11.32,0l-80-80A8,8,0,0,1,53.66,90.34L128,164.69l74.34-74.35a8,8,0,0,1,11.32,11.32Z"/></svg></span>
</div>
<main>
<section class="lead"><h1><span class="dim">People ate</span> ${n.toLocaleString("en-US")} ${dishes} <span class="dim">in</span> ${esc(where)}.</h1></section>
<nav class="cities" aria-label="Cities"><a href="${root}"${c.key ? "" : ' aria-current="page"'}>Everywhere</a>${cities
      .map((k) => `<a href="${root}city/${k.key}/"${k.key === c.key ? ' aria-current="page"' : ""}>${esc(k.city)}</a>`)
      .join("")}</nav>
${grid(posts, root, true).replace('<div class="grid" id="grid">', `<div class="grid" id="grid"><a class="tile app" id="app-tile" data-a="0.75" href="${APP_URL}" target="_blank" rel="noopener" aria-label="Get ate10 on the App Store"><img class="icon" src="${root}assets/icon.png" alt="" width="80" height="80" fetchpriority="high"><span><p>Rate every dish you eat, out of 10.</p><span class="get">${badge().replace("<img ", '<img fetchpriority="high" ')}</span></span></a>`)}
</main>
<script>${BALL_JS}
{
  // The bar's glass eases in over the first 32px of scroll.
  const bar = document.querySelector(".bar");
  const veil = () => bar.style.setProperty("--veil", String(Math.min(1, scrollY / 32)));
  addEventListener("scroll", veil, { passive: true }); veil();
}
// The app tile is a plain link to the App Store (the feed's tiles open a dish over the page instead).
document.getElementById("app-tile")?.addEventListener("click", (e) => e.stopPropagation());
{
  // The intro's numbers count up from 0 over a second and a half, quick at first and easing into their figures.
  const nums = [...document.querySelectorAll(".cloud .num")];
  // Each number holds the width of the widest figure it will pass through while it counts: the font's digits aren't
  // one width, so "109" is wider than "110", and a slot sized to the final figure let it run into the word after it.
  // Layout widths (scrollWidth), not on-screen boxes: the intro scales the title as it plays.
  const steps = (n) => { const out = new Set(); for (let i = 0; i <= 400; i++) out.add(Math.round(n * i / 400)); return out; };
  const hold = (el) => {
    const was = el.textContent;
    el.style.width = "";
    let w = 0;
    for (const v of steps(Number(el.dataset.n))) { el.textContent = v.toLocaleString("en-US"); w = Math.max(w, el.scrollWidth); }
    el.textContent = was;
    el.style.width = w + 1 + "px";
  };
  nums.forEach((el) => { el.classList.add("counting"); hold(el); el.textContent = "0"; });
  const show = (el, v) => { el.textContent = v.toLocaleString("en-US"); };
  let settled = false;
  // On landing, the slot eases from its held width to the final figure's, so the words beside it close in gently.
  const settle = () => { if (settled) return; settled = true; nums.forEach((el) => {
    show(el, Number(el.dataset.n)); el.classList.remove("counting");
    const held = el.style.width; el.style.width = ""; const end = el.scrollWidth; el.style.width = held;
    if (!held || matchMedia("(prefers-reduced-motion: reduce)").matches) { el.style.width = ""; return; }
    el.getBoundingClientRect();
    el.style.transition = "width .35s cubic-bezier(.2,.7,.2,1)"; el.style.width = end + "px";
    setTimeout(() => { el.style.transition = ""; el.style.width = ""; }, 400);
  }); };
  // Hold each number's width in the page's own font (measured once the font is in, not in the fallback before it).
  document.fonts?.ready.then(() => { if (settled) return; nums.forEach((el) => {
    hold(el); }); });
  const t0 = performance.now() + 400, T = 1500;
  const tick = (now) => {
    if (settled) return;
    const t = Math.min(1, Math.max(0, (now - t0) / T)), e = 1 - Math.pow(1 - t, 4);
    nums.forEach((el) => show(el, Math.round(Number(el.dataset.n) * e)));
    if (t < 1) requestAnimationFrame(tick); else settle();
  };
  requestAnimationFrame(tick);
  window.__rolled = settle;
}
{
  const cloud = document.getElementById("cloud"), space = document.getElementById("space"), doc = document.documentElement;
  const extra = ${JSON.stringify(extra).replace(/</g, "\\u003c")};
  // Once a visit, and again on every refresh: moving between cities (or back to a page) goes straight to the feed,
  // but a refresh is asking for the page afresh, so it plays.
  let seen = false;
  const nav = performance.getEntriesByType?.("navigation")[0]?.type;
  try { seen = nav !== "reload" && sessionStorage.getItem("ate10-intro") === "1"; sessionStorage.setItem("ate10-intro", "1"); } catch (e) {}
  if (seen || matchMedia("(prefers-reduced-motion: reduce)").matches) { cloud.hidden = true; window.__rolled?.(); }
  else {
    doc.classList.add("waiting");
    scrollTo(0, 0);
    // Once the feed's grid is laid out (site.js): the photos in its first screen are the ones that will land there,
    // so they float in the cloud first, then others from everywhere fill it out.
    addEventListener("DOMContentLoaded", () => {
      const tiles = [...document.querySelectorAll(".grid .tile")];
      const inView = tiles.filter((t) => !t.classList.contains("app") && t.getBoundingClientRect().top < innerHeight);
      const items = inView.map((t) => ({ src: t.querySelector("img").currentSrc || t.querySelector("img").src, a: parseFloat(t.dataset.a) || 1, tile: t }))
        .concat(extra.map((src) => ({ src, a: 1 })));
      // Lighter: 20 photos on a phone, 28 wide (the first screen's own, which the feed loads anyway, then others).
      const N = Math.min(items.length, innerWidth < 720 ? 20 : 28);
      const golden = Math.PI * (3 - Math.sqrt(5));
      // Each photo's place in the space: spread evenly over a sphere (a Fibonacci spiral), stretched to the screen's
      // shape, each a little nearer or farther than the next so it reads as depth, not a shell.
      const pts = items.slice(0, N).map((it, i) => {
        const y = 1 - 2 * (i + .5) / N, r = Math.sqrt(1 - y * y), th = i * golden;
        const depth = .78 + .32 * ((i * 7919) % 13) / 12;
        const im = new Image();
        im.alt = ""; im.decoding = "async";
        // The feed's own first-screen photos first; the others at low priority, after the page has painted.
        if (!it.tile) im.fetchPriority = "low";
        im.src = it.src;
        // Shown once it has loaded, growing in from a point (photos are never see-through).
        const p = { ...it, im, x: Math.cos(th) * r * depth, y: y * depth, z: Math.sin(th) * r * depth, k: 0, up: (y || (i % 2 ? 1 : -1)) > 0 ? 1 : -1 };
        // Only once it's decoded and ready to paint, so no empty grey square ever shows.
        im.decode().then(() => { p.shown = performance.now() + i * 25; }, () => {});
        space.appendChild(im);
        return p;
      });
      let W, H, size, tw = 0, th2 = 0;
      const title = cloud.querySelector("h1");
      let P = 1100;
      const measure = () => {
        W = innerWidth; H = innerHeight;
        // On a phone the camera comes closer and the photos are larger, so depth reads as it does wide: near ones
        // loom (up to about 1.8 times), far ones recede.
        const phone = W < 720;
        P = phone ? 720 : 1100;
        cloud.style.perspective = P + "px";
        size = phone ? W * .2 : Math.max(58, Math.min(124, Math.min(W, H) * .15));
        const box = title.getBoundingClientRect(); tw = box.width / 2; th2 = box.height / 2;
        for (const p of pts) {
          const w = p.a >= 1 ? size : size * p.a, h = p.a >= 1 ? size / p.a : size;
          Object.assign(p.im.style, { width: w + "px", height: h + "px", marginLeft: -w / 2 + "px", marginTop: -h / 2 + "px", borderRadius: Math.min(w, h) * .2 + "px" });
          p.w = w; p.h = h;
        }
      };
      measure();
      addEventListener("resize", measure);

      // The turn: slow, round the vertical, with a little tilt toward the pointer. Photos face the viewer always
      // (they turn round the line, not with it). One coming round in front of the line fades back so it stays legible.
      let angle = 0, tiltX = -.18, tiltY = 0, wantX = -.18, wantY = 0, last = performance.now(), running = true;
      addEventListener("pointermove", (e) => { wantY = (e.clientX / W - .5) * .5; wantX = -.18 - (e.clientY / H - .5) * .3; });
      function frame(now) {
        if (!running) return;
        const dt = Math.min(48, now - last) / 1000; last = now;
        angle += dt * .16;
        tiltX += (wantX - tiltX) * .04; tiltY += (wantY - tiltY) * .04;
        const ca = Math.cos(angle + tiltY), sa = Math.sin(angle + tiltY), cx = Math.cos(tiltX), sx = Math.sin(tiltX);
        const rx = W * .5, ry = H * .38, rz = W < 720 ? P * .4 : Math.min(W, H) * .65;
        const smooth = (e0, e1, v) => { const t = Math.min(1, Math.max(0, (v - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
        for (const p of pts) {
          let X = p.x * ca + p.z * sa, Z = -p.x * sa + p.z * ca, Y = p.y;
          const Y2 = Y * cx - Z * sx; Z = Y * sx + Z * cx; Y = Y2;
          const px = X * rx, pz = Z * rz;
          let py = Y * ry;
          // The words keep a clear space: where a photo would cross the line (in front or behind), its path bends
          // over or under it, smoothly, as on screen (seen through the perspective), so nothing ever covers the text.
          const k = P / (P - pz), sxp = px * k, half = (p.h / 2) * k, halfW = (p.w / 2) * k;
          const inside = 1 - smooth(tw + halfW * .2, tw + halfW + 28, Math.abs(sxp));
          const clear = th2 + half + 18;
          let syp = py * k;
          if (inside > 0) syp = syp + (p.up * Math.max(Math.abs(syp), clear) - syp) * inside;
          py = syp / k;
          // Growing in once loaded.
          if (p.shown && p.k < 1) p.k = Math.min(1, Math.max(0, (now - p.shown) / 520));
          const g = p.k ? 1 - Math.pow(1 - p.k, 3) : 0;
          p.im.style.transform = "translate3d(" + px + "px," + py + "px," + pz + "px) scale(" + g + ")";
          // Depth: the farther back, the more ambient (a little blurred, quieter colour, toward the page's white),
          // never see-through. In 4 steps, set only when a photo crosses one, so the browser isn't refiltering
          // every photo on every frame.
          const far = Math.min(1, Math.max(0, (-pz / rz + .15) / 1.15)), step = Math.round(far * 3);
          if (step !== p.step) {
            p.step = step;
            p.im.style.filter = step ? "blur(" + (step * .8).toFixed(1) + "px) saturate(" + (1 - step * .14).toFixed(2) + ") brightness(" + (1 + step * .05).toFixed(2) + ")" : "none";
          }
        }
        requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);

      // Organise: each photo flies from where it floats (its place on screen right now) to its tile in the feed,
      // nearest the top first; the others drift off. The line moves up into the page's title as it goes.
      let gone = false;
      function organise() {
        if (gone) return;
        gone = true;
        window.__rolled?.();
        running = false;
        // The page holds still until everything has landed: the scroll that set this off (a trackpad's keeps coasting
        // for a second or two) would otherwise move the page under the flying photos and the title, so they land
        // where their places were, then jump.
        doc.classList.add("held");
        scrollTo(0, 0);
        const hold = (e) => e.preventDefault();
        addEventListener("wheel", hold, { passive: false });
        addEventListener("touchmove", hold, { passive: false });
        const spring = "cubic-bezier(.22,1,.36,1)";
        const order = pts.filter((p) => p.tile).sort((a, b) => a.tile.getBoundingClientRect().top - b.tile.getBoundingClientRect().top);
        pts.forEach((p) => {
          const from = p.im.getBoundingClientRect(), op = 1;
          document.body.appendChild(p.im);
          p.im.className = "flying";
          Object.assign(p.im.style, { left: from.left + "px", top: from.top + "px", width: from.width + "px", height: from.height + "px", margin: 0, transform: "none", opacity: op });
          if (p.tile) {
            const to = p.tile.getBoundingClientRect(), k = order.indexOf(p);
            // Comes into focus as it lands: a far photo's softness clears on the way to its tile.
            p.im.animate([
              { left: from.left + "px", top: from.top + "px", width: from.width + "px", height: from.height + "px", borderRadius: p.im.style.borderRadius, opacity: op, filter: p.im.style.filter || "none" },
              { left: to.left + "px", top: to.top + "px", width: to.width + "px", height: to.height + "px", borderRadius: "28px", opacity: 1, filter: "none" },
            ], { duration: 900, delay: k * 40, easing: spring, fill: "forwards" });
          } else {
            const cx = innerWidth / 2, cy = innerHeight / 2, mx = from.left + from.width / 2 - cx, my = from.top + from.height / 2 - cy;
            // The rest leave the way they're facing: out past the screen's edge, never fading.
            const far = Math.max(innerWidth, innerHeight) / Math.max(1, Math.hypot(mx, my));
            p.im.animate([{ transform: "none" }, { transform: "translate(" + mx * far * 1.1 + "px," + my * far * 1.1 + "px) scale(1.3)" }],
              { duration: 750, easing: "cubic-bezier(.55,0,.75,.2)", fill: "forwards" });
          }
        });
        // The line glides up into the page's title: the same words, centred in both, so it moves and settles to
        // its size rather than fading from one to the other.
        const h = cloud.querySelector("h1"), target = document.querySelector(".lead h1");
        const a = h.getBoundingClientRect(), b = target.getBoundingClientRect();
        const scale = parseFloat(getComputedStyle(target).fontSize) / parseFloat(getComputedStyle(h).fontSize);
        h.animate([{ transform: "translate(-50%, -50%)" }, { transform: "translate(-50%, calc(-50% + " + (b.top - a.top - (a.height - a.height * scale) / 2) + "px)) scale(" + scale + ")" }],
          { duration: 820, easing: "cubic-bezier(.65,0,.25,1)", fill: "forwards" });
        target.style.visibility = "hidden";
        cloud.querySelector(".hint").style.opacity = "0";
        cloud.animate([{ backgroundColor: "#fff" }, { backgroundColor: "rgba(255,255,255,0)" }], { duration: 500, delay: 250, fill: "forwards" });
        cloud.style.pointerEvents = "none";
        setTimeout(() => { document.querySelector(".cities").classList.add("rise"); doc.classList.remove("waiting"); 
          // The app tile comes straight in with the cities (no empty slot while the photos fly); the rest of
          // the feed waits for them to land.
          const app = document.getElementById("app-tile");
          if (app) { app.classList.add("rise", "landed"); app.style.animationDelay = "40ms"; }
          tiles.forEach((t) => { if (t !== app && !order.some((p) => p.tile === t)) { t.style.opacity = "0"; } }); }, 300);
        const end = 900 + order.length * 40;
        setTimeout(() => {
          order.forEach((p) => { p.tile.style.opacity = "1"; p.tile.classList.add("landed"); });
          tiles.forEach((t, i) => { if (!t.classList.contains("landed")) { t.style.opacity = ""; t.classList.add("rise"); } });
          pts.forEach((p) => p.im.remove());
          target.style.visibility = "";
          cloud.hidden = true;
          removeEventListener("wheel", hold); removeEventListener("touchmove", hold);
          doc.classList.remove("held");
        }, end);
        // While they fly, the tiles they're landing on stay hidden (no double).
        order.forEach((p) => { p.tile.style.opacity = "0"; });
      }
      cloud.addEventListener("click", organise);
      cloud.addEventListener("keydown", (e) => { if (["Enter", " ", "ArrowDown", "PageDown"].includes(e.key)) { e.preventDefault(); organise(); } });
      addEventListener("wheel", (e) => { if (e.deltaY > 4) organise(); }, { passive: true });
      let y0 = null;
      cloud.addEventListener("touchstart", (e) => { y0 = e.touches[0].clientY; }, { passive: true });
      cloud.addEventListener("touchmove", (e) => { if (y0 != null && y0 - e.touches[0].clientY > 12) organise(); }, { passive: true });
    });
  }
}
</script>
` +
    foot(root)
  );
}

// MARK: Build

async function main() {
  const rows = await load();
  const posts = tidy(rows);
  const kept = new Set(posts.map((p) => p.id));
  console.log(`web_feed gave ${rows.length} rows, newest ${rows.map((r) => r.created_at).sort().pop()}`);
  for (const r of rows.filter((r) => !kept.has(r.id)).slice(0, 20))
    console.log("dropped:", JSON.stringify({ at: r.created_at, name: r.name, place: r.place, city: r.city, lat: r.lat, lng: r.lng, photo: String(r.photo ?? "").slice(0, 30), dish: !!r.dish_id, id: !!r.id }));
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

  // The home page and every city's page: the new design (the intro, the feed, captions, the app tile).
  await writeFile(join(ROOT, "index.html"), feedPage({ key: "", name: "Everywhere", city: "Everywhere" }, posts, cities, posts));
  for (const c of cities) {
    await mkdir(join(ROOT, "city", c.key), { recursive: true });
    await writeFile(join(ROOT, "city", c.key, "index.html"), feedPage(c, c.posts, cities, posts));
  }
  // The preview is the real page now: its old address goes.
  await rm(join(ROOT, "preview"), { recursive: true, force: true });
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
