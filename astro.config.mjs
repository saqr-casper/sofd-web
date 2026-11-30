import { defineConfig } from 'astro/config';

// Pages build to /a-propos/index.html, /produit/<slug>/index.html…: served as /a-propos/,
// /produit/<slug>/, the same addresses as the current WordPress site, so existing links and
// search results keep working.
export default defineConfig({
  site: 'https://sofd.ma',
  build: { format: 'directory' },
  trailingSlash: 'ignore',
});
