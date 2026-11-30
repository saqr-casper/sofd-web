# SOFD — nouvelle version du site

Astro 7 (sortie statique), Three.js, Lenis. Tout le contenu de sofd.ma, sur les mêmes adresses
(`/vente-materiel-et-fourniture-dentaire-dans-tous-le-maroc/`, `/categorie-produit/…/`, `/produit/…/`, `/marque/…/`,
`/promotions/`, `/nos-partenaires/`, `/a-propos/`, `/contactez-nous/`, `/panier/`).

| Contenu | Fichier |
|---|---|
| Coordonnées, horaires, menu, marques partenaires | `src/data/site.ts` |
| Histoire, engagements, étapes | `src/data/about.ts` |
| Catalogue : 109 produits, 25 catégories, 23 marques | `src/data/catalogue/*.json` (+ `src/data/catalogue.ts`) |
| Lampe 3D de la page d’accueil | `src/scripts/lamp-geometry.ts`, `src/scripts/lamp-scene.ts` |
| Couleurs (bleu du logo #1486C8) | `src/styles/global.css` (jetons en haut), `sofd.css`, `pages.css` |
| Photos, logos | `public/img/` |

Mettre le catalogue à jour depuis sofd.ma (API WooCommerce publique) : voir `scripts/catalog/` —
dans un dossier de travail contenant `api/` (exports `wp-json/wc/store/v1/products`, `…/categories`, `…/brands`)
et `node-html-parser` :

```bash
node <site>/scripts/catalog/build_data.mjs <site>
python -P <site>/scripts/catalog/convert.py <site>
```

Demande de devis : la sélection est gardée dans le navigateur du visiteur, puis envoyée par e-mail ou WhatsApp
depuis `/panier/` (aucun serveur nécessaire).

Commandes : `npm install`, `npm run build`, `npm run preview`, `python scripts/serve_lan.py 4337`
(aperçu sur téléphone, même Wi-Fi). `?lite=1` / `?lite=0` forcent la version légère ou complète.
