// Turns the WooCommerce Store API dumps of sofd.ma into the new site's catalogue, and downloads the images.
//   node build_data.mjs <site dir>      (run from the folder holding api/ and node-html-parser; see README.md)
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
const { parse } = createRequire(process.cwd() + '/')('node-html-parser');

const SITE = process.argv[2];
const RAW = join(process.cwd(), 'raw');
mkdirSync(RAW, { recursive: true });

const products = [1, 2]
  .map((i) => join('api', `products_${i}.json`))
  .filter(existsSync)
  .flatMap((f) => JSON.parse(readFileSync(f, 'utf8')));
const cats = JSON.parse(readFileSync('api/cats.json', 'utf8'));
const brands = JSON.parse(readFileSync('api/brands.json', 'utf8'));

const ent = (s) =>
  s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&rsquo;/g, '’').replace(/&lsquo;/g, '‘').replace(/&ldquo;/g, '“').replace(/&rdquo;/g, '”')
    .replace(/&nbsp;/g, ' ').replace(/&laquo;/g, '«').replace(/&raquo;/g, '»').replace(/&hellip;/g, '…')
    .replace(/&ndash;/g, '–').replace(/&mdash;/g, '—').replace(/&quot;/g, '"').replace(/&#039;/g, "'")
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const text = (html) => ent(parse(html || '').text).replace(/\s+/g, ' ').trim();
const pathOf = (url) => new URL(url).pathname.replace(/\/?$/, '/');

// ---------- Names ----------
// Most product names are typed in capitals ("AUTOCLAVE ARIES CLASS B 23L WOSON"). They are set in
// sentence case for reading, with accents put back, model codes and acronyms kept as they are.
const BRAND_NAMES = {
  '4tek': '4TEK', 'airel-quetin': 'Airel-Quetin', ardet: 'Ardet', beto: 'Beto', collin: 'Collin', coxo: 'COXO', gnatus: 'Gnatus',
  hongrun: 'Hongrun', kavo: 'KaVo', nxop: 'NXOP', owandy: 'Owandy', phillips: 'Philips', pratika: 'Pratika', proair: 'ProAir',
  saevo: 'Saevo', 'shanghai-dynamics': 'Shanghai Dynamics', sonz: 'Sonz', vimel: 'Vimel', vitali: 'Vitali', wh: 'W&H',
  woodpecker: 'Woodpecker', woson: 'Woson', 'xpect-vision': 'Xpect Vision',
};
const WORDS = {
  a: 'à', avec: 'avec', sans: 'sans', pour: 'pour', de: 'de', du: 'du', des: 'des', et: 'et', en: 'en', sur: 'sur',
  piece: 'pièce', main: 'main', lumiere: 'lumière', detartreur: 'détartreur', ecran: 'écran', camera: 'caméra', numerique: 'numérique',
  electrique: 'électrique', tete: 'tête', mobile: 'mobile', murale: 'murale', dentaire: 'dentaire', chirurgicale: 'chirurgicale',
  capsule: 'capsule', huile: 'huile', litres: 'litres', interne: 'interne', externe: 'externe', rouge: 'rouge', bleu: 'bleu',
  fibre: 'fibre', optique: 'optique', tiroirs: 'tiroirs', portes: 'portes', chariot: 'chariot', carte: 'carte', cordon: 'cordon',
  kit: 'kit', fil: 'fil', localisateur: 'localisateur', classe: 'classe', tabouret: 'tabouret', docteur: 'docteur', moteur: 'moteur',
  implant: 'implant', scanner: 'scanner', intraoral: 'intra-oral', intraorale: 'intra-orale', intrabuccale: 'intrabuccale', radio: 'radio',
  portable: 'portable', panoramique: 'panoramique', panoramic: 'panoramique', porte: 'porte', cannule: 'canule', micromoteur: 'micromoteur',
  meuble: 'meuble', lubrifiant: 'lubrifiant', automatique: 'automatique', lampe: 'lampe', photo: 'photo', blanchiment: 'blanchiment',
  fauteuil: 'fauteuil', distilleur: 'distilleur', contre: 'contre', angle: 'angle', compresseur: 'compresseur', dissicateur: 'dessiccateur',
  dessicateur: 'dessiccateur', cache: 'cache', bain: 'bain', ultrason: 'à ultrasons', aspiration: 'aspiration', autoclave: 'autoclave',
  soudeuse: 'soudeuse', thermo: 'thermo', thermosoudeuse: 'thermosoudeuse', turbine: 'turbine', rotor: 'rotor', mini: 'mini',
  sensor: 'sensor', blanc: 'blanc', endo: 'endo', amalgamateur: 'amalgamateur', microscope: 'microscope', model: 'modèle', ref: 'réf.',
  cone: 'cone', beam: 'beam', pano: 'pano', zoom: 'zoom', stepless: 'stepless', unite: 'unité', type: 'type', class: 'classe', portes: 'portes',
};
const UPPER = new Set(['LED', 'RVG', 'USB', 'LCD', 'CCD', 'VGA', 'BP', 'PB', 'TB', 'NC', 'LG', 'KV', 'FG', 'CR2', 'CEPH', 'IB', 'NV', 'RX-DC', 'DS3701CS', 'II', 'VI', 'HP', 'IMPR', 'MTO-3', 'OC-1T', 'CX207', 'CX207G', 'CX207-G', 'S-2', 'S-2B', 'S-2C', 'H01-SP', 'H16-KSPQ', 'EP-PRO', 'NXOP-100E', 'B', 'N', 'L', 'X1', 'X2', '2D', '3D', 'TM-ULTRA', 'TO101', 'TO102', 'TO-CART', 'DB-338', 'DB686', 'A006', 'SL-30', 'SL06/8M', 'E23', 'MP', 'RAC', 'USB/IMPR']);
const BRAND_WORDS = Object.fromEntries(Object.values(BRAND_NAMES).flatMap((n) => n.split(' ').map((w) => [w.toUpperCase(), w])));
BRAND_WORDS.PHILLIPS = 'Philips';
function word(bare, first) {
  const key = bare.toLowerCase();
  let v;
  if (!bare || bare === 'mW') return bare;
  if (BRAND_WORDS[bare]) v = BRAND_WORDS[bare];
  else if (UPPER.has(bare) || /\d/.test(bare) || /^[A-Z]-[A-Z]+$/.test(bare)) v = bare;
  else if (WORDS[key]) v = WORDS[key];
  else if (!/[A-Z]/.test(bare) || bare.length < 2) v = bare;
  else v = bare.charAt(0) + bare.slice(1).toLowerCase().replace(/-(\w)/g, (m, c) => '-' + c.toUpperCase());
  return first ? v.charAt(0).toUpperCase() + v.slice(1) : v;
}
function nice(raw) {
  let name = ent(raw)
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/(\S)\((\d+)\s*(wm|mw)\)/gi, '$1 ($2 mW)')
    .replace(/\((plus) (\d+)(wm|mw)\)/gi, '(Plus $2 mW)')
    .replace(/4\s?TEK/gi, '4TEK')
    .replace(/(\S)\(/g, '$1 (');
  const upper = (name.match(/[A-Z]/g) || []).length;
  const lower = (name.match(/[a-zà-ÿ]/g) || []).length;
  const allCaps = upper > lower * 2;
  // Mixed-case names keep their words; only the words typed in capitals are set like the rest.
  name = name
    .split(' ')
    .map((w, i) => {
      if (!allCaps && !(w.length > 2 && w === w.toUpperCase() && /[A-Z]{3}/.test(w))) return w;
      return w
        .split('/')
        .map((part, k) => {
          const m = part.match(/^([(]?)(.*?)([)]?)$/);
          return m[1] + word(m[2], allCaps && i === 0 && k === 0) + m[3];
        })
        .join('/');
    })
    .join(' ');
  return name
    .replace(/^Contre angle/, 'Contre-angle')
    .replace(/^Porte canule/, 'Porte-canule')
    .replace(/scanner intra-orale/i, 'scanner intra-oral')
    .replace(/^Caméra intra-oral /, 'Caméra intra-orale ')
    .replace(/ \/(?=\S)/g, ' / ')
    .replace(/\s+/g, ' ');
}

// ---------- Categories (in the order of the current menu: alphabetical) ----------
const catById = new Map(cats.map((c) => [c.id, c]));
const catOut = cats
  .filter((c) => c.slug !== 'non-classe')
  .map((c) => ({
    slug: c.slug,
    name: ent(c.name).replace(/\s+/g, ' ').trim().replace(/^imagerie extra-orale$/, 'Imagerie extra-orale'),
    parent: c.parent ? catById.get(c.parent).slug : null,
    path: pathOf(c.permalink), // /categorie-produit/sterilisation/autoclave/
  }));

// ---------- Images ----------
const jobs = new Map(); // remote url -> { out, thumb, raw }
function original(img) {
  // WordPress keeps the upload itself as `src`; the srcset lists its smaller copies.
  return img.src;
}
function localFor(url, dir) {
  if (jobs.has(url)) return jobs.get(url);
  const h = createHash('md5').update(url).digest('hex').slice(0, 10);
  const j = { out: `/img/${dir}/${h}.webp`, thumb: `/img/${dir}/${h}-s.webp`, raw: join(RAW, h) };
  jobs.set(url, j);
  return j;
}

// ---------- Rich text ----------
const productPaths = new Set(products.map((p) => pathOf(p.permalink)));
const catPaths = new Set(catOut.map((c) => c.path));
function mapHref(href) {
  if (!href || href.startsWith('#')) return null;
  try {
    const u = new URL(href, 'https://sofd.ma/');
    if (!/sofd\.ma$/.test(u.hostname)) return /^https?:/.test(u.protocol) ? u.href : null;
    const p = u.pathname.replace(/\/?$/, '/');
    if (productPaths.has(p) || catPaths.has(p)) return p;
    return null;
  } catch {
    return null;
  }
}
const KEEP = new Set(['h2', 'h3', 'h4', 'h5', 'h6', 'p', 'ul', 'ol', 'li', 'strong', 'b', 'em', 'i', 'br', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'a', 'blockquote', 'sup', 'sub']);
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function clean(html) {
  if (!html || !html.trim()) return '';
  const root = parse(html);
  const out = [];
  const walk = (node, acc) => {
    for (const c of node.childNodes) {
      if (c.nodeType === 3) {
        acc.push(esc(ent(c.rawText)));
        continue;
      }
      if (c.nodeType !== 1) continue;
      let tag = c.tagName.toLowerCase();
      if (['script', 'style', 'svg', 'button', 'form', 'noscript', 'video', 'input', 'img', 'iframe'].includes(tag)) continue;
      if (tag === 'h1') tag = 'h2';
      if (!KEEP.has(tag)) {
        walk(c, acc);
        continue;
      }
      if (tag === 'br') {
        acc.push('<br>');
        continue;
      }
      const inner = [];
      walk(c, inner);
      const body = inner.join('');
      if (tag === 'a') {
        const h = mapHref(c.getAttribute('href') || '');
        acc.push(h ? `<a href="${esc(h)}"${/^https?:/.test(h) ? ' target="_blank" rel="noopener"' : ''}>${body}</a>` : body);
        continue;
      }
      const plain = body.replace(/<[^>]+>/g, '').replace(/&nbsp;|\s/g, '');
      if (!plain && !['td', 'th', 'tr'].includes(tag)) continue;
      acc.push(`<${tag}>${body}</${tag}>`);
    }
  };
  walk(root, out);
  return out
    .join('')
    .replace(/ /g, ' ')
    .replace(/(<br>\s*)+<\/(p|li)>/g, '</$2>')
    .replace(/<p>(<br>\s*)+/g, '<p>')
    // A list item holding a single paragraph (ChatGPT-style markup): keep the text only.
    .replace(/<li><p>([\s\S]*?)<\/p><\/li>/g, '<li>$1</li>')
    .trim();
}
/** The short description: one line per feature ("Petite tête, pivotante à 360 °…"). */
const lines = (html) =>
  ent(
    (html || '')
      .replace(/<br\s*\/?>|<\/p>|<\/li>/gi, '\n')
      .replace(/<[^>]+>/g, ''),
  )
    .split('\n')
    .map((s) =>
      s
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/(\d) ?mw\/cm/gi, '$1 mW/cm')
        // A run of words typed in capitals reads as shouting: it is set in lower case.
        .replace(/[A-ZÀ-Ý]{2,}(?:[ «»]+[A-ZÀ-Ý]{2,}){2,}/g, (m) => m.toLowerCase().replace('boost', 'Boost')),
    )
    .filter(Boolean);

// ---------- Products ----------
const prodOut = products
  .filter((p) => p.status !== 'draft')
  .map((p) => {
    const pr = p.prices;
    const u = pr.currency_minor_unit ?? 0;
    const price = Number(pr.price) / 10 ** u;
    const regular = Number(pr.regular_price) / 10 ** u;
    const images = p.images.map((im) => {
      const j = localFor(original(im), 'p');
      return { src: j.out, thumb: j.thumb };
    });
    const brand = p.brands[0]?.slug ?? null;
    return {
      id: p.id,
      slug: p.slug,
      name: nice(p.name),
      ref: p.sku || '',
      brand,
      cats: p.categories.map((c) => c.slug).filter((s) => s !== 'non-classe'),
      features: lines(p.short_description),
      description: clean(p.description),
      excerpt: text(p.description).slice(0, 200),
      price: price > 0 ? price : null,
      regular: p.on_sale && regular > price ? regular : null,
      onSale: !!p.on_sale && price > 0,
      images,
    };
  });

// ---------- Brands ----------
// Logos missing from the brand records but shown on the current /nos-partenaires/ page.
const PARTNER_LOGOS = { ardet: 'https://sofd.ma/wp-content/uploads/2024/01/Logo-Ardet.png' };
const brandOut = brands
  .map((b) => ({
    slug: b.slug,
    name: BRAND_NAMES[b.slug] ?? ent(b.name),
    logo: (b.image?.src ?? PARTNER_LOGOS[b.slug]) ? localFor(b.image?.src ?? PARTNER_LOGOS[b.slug], 'marques').out : null,
    count: prodOut.filter((p) => p.brand === b.slug).length,
  }))
  .filter((b) => b.count > 0);

mkdirSync(join(SITE, 'src/data/catalogue'), { recursive: true });
writeFileSync(join(SITE, 'src/data/catalogue/products.json'), JSON.stringify(prodOut, null, 1));
writeFileSync(join(SITE, 'src/data/catalogue/categories.json'), JSON.stringify(catOut, null, 1));
writeFileSync(join(SITE, 'src/data/catalogue/brands.json'), JSON.stringify(brandOut, null, 1));
console.log(`products ${prodOut.length}, categories ${catOut.length}, brands ${brandOut.length}, images ${jobs.size}`);
for (const p of prodOut) console.log(' ', p.name);

// ---------- Download ----------
const list = [...jobs].map(([url, j]) => ({ url, ...j }));
writeFileSync('image_jobs.json', JSON.stringify(list));
let done = 0, fail = 0;
async function worker() {
  while (list.length) {
    const j = list.shift();
    if (existsSync(j.raw)) { done++; continue; }
    try {
      const r = await fetch(encodeURI(decodeURI(j.url)), { headers: { 'user-agent': 'Mozilla/5.0' } });
      if (!r.ok) throw new Error(r.status);
      writeFileSync(j.raw, Buffer.from(await r.arrayBuffer()));
      done++;
    } catch (e) {
      fail++;
      console.log('fail', j.url, e.message);
    }
  }
}
await Promise.all(Array.from({ length: 8 }, worker));
console.log(`downloaded ${done}, failed ${fail}`);
