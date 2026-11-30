export const SITE = {
  name: 'SOFD',
  tagline: 'Matériel et fournitures dentaires',
  title: 'SOFD Dental · Matériel dentaire de qualité pour professionnels, Rabat',
  description:
    'Sur notre site tout le matériel et les fournitures dentaires nécessaires pour votre pratique. Des solutions performantes pour optimiser vos soins dentaires au meilleur prix du marché',
  /** The footer line of the current site. */
  pitch: 'Fournisseur de matériel dentaire de qualité pour les professionnels. Équipements certifiés garantissant performance et fiabilité dans chaque cabinet.',
};

export const telHref = (t: string) => `tel:+212${t.replace(/\D/g, '').replace(/^0/, '')}`;

export const CONTACT = {
  company: 'SOFD',
  street: '16, Rue Casablanca (Quartier Hassan)',
  city: 'Rabat',
  zip: '10020',
  country: 'Maroc',
  email: 'info@sofd.ma',
  phones: ['05 37 70 50 27', '05 37 70 45 50'],
  tel: '05 37 70 50 27',
  telHref: telHref('05 37 70 50 27'),
  fax: '05 37 70 50 66',
  mobile: '06 61 10 00 31',
  mobileHref: telHref('06 61 10 00 31'),
  whatsapp: 'https://wa.me/212661100031',
  hours: { days: 'Lundi au Vendredi', time: '8:30 – 13:00 / 14:00 – 17:30' },
  maps: 'https://www.google.com/maps/search/?api=1&query=SOFD+16+Rue+Casablanca+Quartier+Hassan+Rabat',
};

export const SOCIAL = [
  { name: 'Facebook', href: 'https://www.facebook.com/p/SOFD-100057442068508/' },
  { name: 'Instagram', href: 'https://www.instagram.com/sofd_dental/' },
];

/** The current site's menu: Boutique, Promotions, Nos marques, À propos, Contact. */
export const SHOP_PATH = '/vente-materiel-et-fourniture-dentaire-dans-tous-le-maroc/';
export const NAV = [
  { label: 'Boutique', href: SHOP_PATH, mega: true },
  { label: 'Promotions', href: '/promotions/' },
  { label: 'Nos marques', href: '/nos-partenaires/' },
  { label: 'À propos', href: '/a-propos/' },
  { label: 'Contact', href: '/contactez-nous/' },
];

/**
 * The partners shown on /nos-partenaires/, with what SOFD carries from each, as written there.
 * The other brands of the catalogue follow them on that page.
 */
export const PARTNERS: { slug: string; note: string }[] = [
  { slug: 'owandy', note: 'Imagerie 3D, 2D' },
  { slug: 'airel-quetin', note: 'Unité dentaire' },
  { slug: 'gnatus', note: 'Unité dentaire' },
  { slug: 'saevo', note: 'Unité dentaire' },
  { slug: 'woson', note: 'Unité dentaire, stérilisation, RVG' },
  { slug: 'ardet', note: 'Rx intraoraux, RVG' },
  { slug: 'coxo', note: 'Endo, lampes photo, instruments rotatifs' },
  { slug: '4tek', note: 'Compresseur, aspiration' },
  { slug: 'sonz', note: 'Unité dentaire, stérilisation' },
];
