/** Lower case, no accents: "Échographe" and "echographe" match. */
export const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

/**
 * A product grid: every card is already in the page (search engines read it all); search, rayon
 * and brand only show and hide them, 24 at a time.
 */
export function mountShop(root: HTMLElement) {
  const grid = root.querySelector<HTMLElement>('.products')!;
  const cards = [...grid.querySelectorAll<HTMLElement>('.pcard')];
  const input = root.querySelector<HTMLInputElement>('[data-shop-search]');
  const brandSel = root.querySelector<HTMLSelectElement>('[data-shop-brand]');
  const chips = [...root.querySelectorAll<HTMLButtonElement>('[data-shop-cat]')];
  const countEl = root.querySelector<HTMLElement>('[data-shop-count]');
  const empty = root.querySelector<HTMLElement>('[data-shop-empty]');
  const more = root.querySelector<HTMLButtonElement>('[data-shop-more]');
  const PAGE = 24;
  let limit = PAGE;
  let cat = '';

  // Arriving with ?q=… or ?rayon=… (a shared link).
  const params = new URLSearchParams(location.search);
  if (input && params.get('q')) input.value = params.get('q')!;
  if (chips.some((c) => c.dataset.shopCat === params.get('rayon'))) cat = params.get('rayon')!;
  if (brandSel && params.get('marque')) brandSel.value = params.get('marque')!;

  const apply = (reset = true) => {
    if (reset) limit = PAGE;
    const terms = norm(input?.value.trim() ?? '')
      .split(/\s+/)
      .filter(Boolean);
    const brand = brandSel?.value ?? '';
    let shown = 0;
    for (const c of cards) {
      const ok =
        (!cat || c.dataset.cats!.split(' ').includes(cat)) && (!brand || c.dataset.brand === brand) && terms.every((t) => c.dataset.search!.includes(t));
      c.hidden = !ok || shown >= limit;
      if (ok) {
        c.style.setProperty('--d', `${(shown % 4) * 0.05}s`);
        c.classList.add('is-in');
        shown++;
      }
    }
    if (countEl) countEl.textContent = String(shown);
    if (empty) empty.hidden = shown > 0;
    if (more) more.hidden = shown <= limit;
    chips.forEach((c) => {
      const on = c.dataset.shopCat === cat;
      c.classList.toggle('is-on', on);
      c.setAttribute('aria-pressed', String(on));
    });
  };

  let t = 0;
  input?.addEventListener('input', () => {
    clearTimeout(t);
    t = window.setTimeout(() => apply(), 120);
  });
  brandSel?.addEventListener('change', () => apply());
  chips.forEach((c) =>
    c.addEventListener('click', () => {
      cat = c.dataset.shopCat!;
      const url = new URL(location.href);
      if (cat) url.searchParams.set('rayon', cat);
      else url.searchParams.delete('rayon');
      history.replaceState(null, '', url);
      apply();
    }),
  );
  more?.addEventListener('click', () => {
    limit += PAGE;
    apply(false);
  });
  root.classList.add('is-live');
  apply();
}
