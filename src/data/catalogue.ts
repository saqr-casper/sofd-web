import rawProducts from './catalogue/products.json';
import rawCategories from './catalogue/categories.json';
import rawBrands from './catalogue/brands.json';
import { norm as fold } from '../scripts/shop';

/**
 * The catalogue, captured from sofd.ma (WooCommerce, scripts/catalog/): products, the category
 * tree and the brands. Pages keep the current addresses (/categorie-produit/…/, /produit/…/, /marque/…/).
 */

export type Product = {
  id: number;
  slug: string;
  name: string;
  ref: string;
  brand: string | null;
  cats: string[];
  /** The short description, one line per feature. */
  features: string[];
  description: string;
  excerpt: string;
  price: number | null;
  regular: number | null;
  onSale: boolean;
  images: { src: string; thumb: string }[];
};
export type Category = { slug: string; name: string; parent: string | null; path: string };
export type Brand = { slug: string; name: string; logo: string | null; count: number };

export const PRODUCTS = rawProducts as Product[];
export const CATEGORIES = rawCategories as Category[];
export const BRANDS = rawBrands as Brand[];

export const productPath = (p: Product) => `/produit/${p.slug}/`;
export const brandOf = (p: Product) => BRANDS.find((b) => b.slug === p.brand) ?? null;
export const brandBySlug = (slug: string) => BRANDS.find((b) => b.slug === slug) ?? null;
export const brandPath = (b: Brand) => `/marque/${b.slug}/`;
export const productBySlug = (slug: string) => PRODUCTS.find((p) => p.slug === slug)!;

/** Prices are in dirhams; most equipment is on quote. */
export const mad = (n: number) => `${n.toLocaleString('fr-FR').replace(/ | /g, ' ')} MAD`;

/** An icon and a short line for each top-level category (the "rayons" of the shop). */
export const RAYONS: Record<string, { icon: string; lead: string }> = {
  'fauteuil-dentaire': { icon: 'chair', lead: 'Gnatus, Vitali, Woson, Sonz, Airel-Quetin' },
  imagerie: { icon: 'xray', lead: 'Radio, panoramique, cone beam, RVG, scanners, caméras' },
  sterilisation: { icon: 'steril', lead: 'Autoclaves, soudeuses, distilleur, bain à ultrasons' },
  'instruments-rotatifs-dentaires': { icon: 'handpiece', lead: 'Turbines, contre-angles, rotors, pièces à main' },
  'aspiration-et-compresseur': { icon: 'air', lead: 'Compresseurs sans huile et aspirations' },
  'lampe-photo': { icon: 'lamp', lead: 'Lampes à photopolymériser LED' },
  endodontie: { icon: 'endo', lead: 'Moteurs d’endodontie, localisateur' },
  'detartreur-dentaire': { icon: 'scaler', lead: 'Détartreurs à ultrasons' },
  'implantologie-dentaire': { icon: 'implant', lead: 'Moteur d’implantologie et chariot' },
  'meuble-dentaire': { icon: 'cabinet', lead: 'Mobilier de cabinet Pratika' },
  'amalgamateur-a-capsule': { icon: 'capsule', lead: 'Amalgamateur à capsule' },
  'lampe-blanchiment-dentaire': { icon: 'spark', lead: 'Lampe de blanchiment LED' },
};

export const childrenOf = (slug: string) => CATEGORIES.filter((c) => c.parent === slug);
export const categoryBySlug = (slug: string) => CATEGORIES.find((c) => c.slug === slug);

/** Products filed in a category or in one of its sub-categories. */
export function productsIn(slug: string) {
  const slugs = new Set([slug, ...childrenOf(slug).map((c) => c.slug)]);
  return PRODUCTS.filter((p) => p.cats.some((c) => slugs.has(c)));
}
export const countIn = (slug: string) => productsIn(slug).length;

/** Top-level categories, the largest first. */
export const TOP = CATEGORIES.filter((c) => !c.parent).sort((a, b) => countIn(b.slug) - countIn(a.slug));

/** The most precise category of a product (a sub-category when it has one). */
export function mainCategory(p: Product) {
  const own = p.cats.map(categoryBySlug).filter(Boolean) as Category[];
  return own.find((c) => c.parent) ?? own[0] ?? null;
}

export const bySlugs = (slugs: string[]) => slugs.map((s) => PRODUCTS.find((p) => p.slug === s)).filter(Boolean) as Product[];

/** A selection for the home page, one per rayon. */
export const FEATURED = bySlugs([
  'fauteuil-dentaire-gnatus-s500-g3h-avec-tabouret-docteur',
  'radio-cone-beam-pano-ceph-imax-3d-xpro-owandy',
  'scanner-intraoral-coxo-dl300',
  'autoclave-aries-class-b-23l-woson',
  'lampe-photo-coxo-db686-swiftplus-2000wm',
  'turbine-gnatus-cobra-led-tm-ultra-vision',
  'compresseur-sonz-sans-huile-2hp-65-l-avec-dissicateur',
  'moteur-endo-c-smart-i-pilot-coxo-sans-fil',
]);
export const PROMOTIONS = PRODUCTS.filter((p) => p.onSale);
export const PRICED = PRODUCTS.filter((p) => p.price && !p.onSale);

export function related(p: Product, n = 4) {
  const c = mainCategory(p);
  const pool = c ? productsIn(c.slug) : PRODUCTS;
  const i = pool.findIndex((x) => x.slug === p.slug);
  return [...pool.slice(i + 1), ...pool.slice(0, Math.max(0, i))].filter((x) => x.slug !== p.slug).slice(0, n);
}

/** A product's categories and their parents (filters match either). */
export function allCats(p: Product) {
  const set = new Set(p.cats);
  for (const c of p.cats) {
    const parent = categoryBySlug(c)?.parent;
    if (parent) set.add(parent);
  }
  return [...set];
}

/** What the catalogue search looks through: name, brand, reference, features, categories. */
export const searchText = (p: Product) =>
  fold([p.name, brandOf(p)?.name ?? '', p.ref, ...p.features, ...allCats(p).map((c) => categoryBySlug(c)?.name ?? '')].join(' '));
