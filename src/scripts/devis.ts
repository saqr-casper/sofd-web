/**
 * The quote request ("Ajouter au devis", as on the current site): products are collected in the
 * visitor's browser, then sent from /panier/ by e-mail or WhatsApp with their details.
 */

type Item = { slug: string; name: string; ref: string; thumb: string; qty: number };
const KEY = 'devis';

const read = (): Item[] => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
};
const write = (items: Item[]) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(items));
  } catch {}
  render();
};

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

let toastTimer = 0;
function toast(name: string) {
  let t = document.querySelector<HTMLElement>('.toast');
  if (!t) {
    t = document.createElement('div');
    t.className = 'toast';
    t.setAttribute('role', 'status');
    document.body.append(t);
  }
  t.innerHTML = `<span><small>Ajouté à votre demande de devis</small><strong>${esc(name)}</strong></span><a href="/panier/">Voir</a>`;
  t.classList.add('is-on');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => t!.classList.remove('is-on'), 3600);
}

function render() {
  const items = read();
  const n = items.reduce((s, i) => s + i.qty, 0);
  document.querySelectorAll<HTMLElement>('[data-devis-count]').forEach((b) => {
    b.textContent = String(n);
    b.hidden = n === 0;
  });
  document.querySelectorAll<HTMLButtonElement>('[data-devis-add]').forEach((b) => {
    const on = items.some((i) => i.slug === b.dataset.slug);
    b.classList.toggle('is-added', on);
    const label = b.querySelector('[data-label]');
    if (label) label.textContent = on ? 'Ajouté au devis' : b.dataset.labelOff || 'Ajouter au devis';
  });

  const list = document.querySelector<HTMLElement>('[data-devis-list]');
  if (!list) return;
  document.querySelectorAll<HTMLElement>('[data-devis-empty]').forEach((e) => (e.hidden = items.length > 0));
  document.querySelectorAll<HTMLElement>('[data-devis-full]').forEach((e) => (e.hidden = items.length === 0));
  list.innerHTML = items
    .map(
      (i) => `<li class="devis-item" data-slug="${esc(i.slug)}">
        <a class="devis-item__media" href="/produit/${esc(i.slug)}/"><img src="${esc(i.thumb)}" alt="" loading="lazy" /></a>
        <div class="devis-item__body"><a href="/produit/${esc(i.slug)}/"><strong>${esc(i.name)}</strong></a>${i.ref ? `<small>Réf. ${esc(i.ref)}</small>` : ''}</div>
        <div class="qty" aria-label="Quantité">
          <button type="button" data-qty="-1" aria-label="Retirer un">−</button><output>${i.qty}</output><button type="button" data-qty="1" aria-label="Ajouter un">+</button>
        </div>
        <button type="button" class="devis-item__remove" data-remove aria-label="Retirer ${esc(i.name)}">×</button>
      </li>`,
    )
    .join('');
}

document.addEventListener('click', (e) => {
  const t = e.target as HTMLElement;
  const add = t.closest<HTMLButtonElement>('[data-devis-add]');
  if (add) {
    e.preventDefault();
    const items = read();
    const at = items.findIndex((i) => i.slug === add.dataset.slug);
    if (at >= 0) items.splice(at, 1);
    else {
      items.push({ slug: add.dataset.slug!, name: add.dataset.name!, ref: add.dataset.ref || '', thumb: add.dataset.thumb || '', qty: 1 });
      toast(add.dataset.name!);
    }
    write(items);
    return;
  }
  const row = t.closest<HTMLElement>('.devis-item');
  if (!row) return;
  const items = read();
  const it = items.find((i) => i.slug === row.dataset.slug);
  if (!it) return;
  const q = t.closest<HTMLElement>('[data-qty]');
  if (q) it.qty = Math.max(1, Math.min(99, it.qty + Number(q.dataset.qty)));
  if (t.closest('[data-remove]')) items.splice(items.indexOf(it), 1);
  write(items);
});

// Sending: the visitor's mail app (or WhatsApp) opens with the request written out.
const form = document.querySelector<HTMLFormElement>('[data-devis-form]');
if (form) {
  const message = () => {
    const d = new FormData(form);
    const lines = read().map((i) => `• ${i.qty} × ${i.name}${i.ref ? ` (réf. ${i.ref})` : ''}`);
    return [
      'Bonjour,',
      '',
      'Je souhaite recevoir un devis pour :',
      ...lines,
      '',
      d.get('message') ? `${d.get('message')}\n` : '',
      `Nom : ${d.get('nom') || ''}`,
      `Cabinet / clinique : ${d.get('societe') || ''}`,
      `Ville : ${d.get('ville') || ''}`,
      `Téléphone : ${d.get('tel') || ''}`,
      `E-mail : ${d.get('email') || ''}`,
    ].join('\n');
  };
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!form.reportValidity()) return;
    location.href = `mailto:${form.dataset.devisForm}?subject=${encodeURIComponent('Demande de devis depuis sofd.ma')}&body=${encodeURIComponent(message())}`;
    form.querySelector('[data-sent]')?.removeAttribute('hidden');
  });
  form.querySelector('[data-whatsapp]')?.addEventListener('click', () => {
    if (!form.reportValidity()) return;
    window.open(`${(form.querySelector('[data-whatsapp]') as HTMLElement).dataset.whatsapp}?text=${encodeURIComponent(message())}`, '_blank', 'noopener');
  });
}

render();
addEventListener('storage', (e) => e.key === KEY && render());
