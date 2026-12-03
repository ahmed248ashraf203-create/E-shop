# Dar Home

A responsive, bilingual (English/Arabic) home store frontend. English is the default; use the language control in the header to switch language and text direction. Categories, category photos/counts, products, prices, product photos, and product attributes load from the public WooCommerce Store API.

## Run locally

```sh
npm install
npm run dev
```

## Connect WordPress / WooCommerce

Copy `.env.example` to `.env.local` for a local setup. `VITE_WP_URL` is the WordPress REST API root, including `/wp-json`. For local development through the Vite proxy, set it to `/wp-api/wp-json` and set `VITE_WP_PROXY_TARGET` to the WordPress installation base without `/wp-json`; restart Vite after changing environment variables. The frontend uses public WooCommerce Store API and WordPress REST endpoints, so WooCommerce API keys must not be put in frontend environment variables. The production build uses the configured REST API root directly. If the URL is unset, the local demo catalog is used. If WordPress is configured but unavailable, catalog sections show no products instead of silently substituting demo inventory.

## Rovandaa.com deployment

The current production API root is configured as `https://rovandaa.com/wp/wp-json`, retaining the existing WordPress `/wp` subdirectory. The local Vite proxy also targets `https://rovandaa.com`. If WordPress was moved to the domain root, change the production API root to `https://rovandaa.com/wp-json` and update the Vite proxy rewrite in `vite.config.ts` to match. Upload the contents of `dist/` to the frontend document root; `public/.htaccess` is copied into `dist/` automatically. The rewrite leaves real files and directories (including `/wp`) alone and falls back to `index.html` for React routes. The WordPress CORS origin must be `https://rovandaa.com` only if the frontend and WordPress API are on different origins; same-origin hosting needs no CORS entry.

The homepage carousel reads the published WordPress `banners` content type and its ACF fields (`subtitle`, `banner_image`, `button_text`, `button_link`, `sort_order`) from `/wp-json/wp/v2/banners`. The image attachment is resolved through the WordPress media endpoint. An alternate public JSON endpoint can be set in `VITE_WP_HERO_ENDPOINT`; return an array like:

```json
[
  {
    "image": "https://shop.example.com/wp-content/uploads/banner.jpg",
    "title": { "en": "A softer home", "ar": "بيت أكثر دفئًا" },
    "copy": { "en": "Thoughtful textures for every room.", "ar": "خامات مختارة لكل غرفة." },
    "eyebrow": { "en": "NEW COLLECTION", "ar": "تشكيلة جديدة" },
    "href": "/collections/living-room"
  }
]
```

This endpoint can be provided by a WordPress page or a small custom plugin/ACF REST response. The hero uses catalog category/product images as a dynamic fallback when no banner endpoint is configured. Category parent/child relationships from WooCommerce are kept in the Shop menu, and parent category pages include products assigned to their descendants. The catalog requests English and Arabic data separately with `lang=en` and `lang=ar`, then combines translated names/descriptions while keeping English product IDs and slugs for stable cart operations and URLs. Arabic translation matching uses shared product SKU first, followed by matching ID or slug. Enable WPML or Polylang REST language support in WordPress and keep translation SKUs aligned where possible. If an Arabic product translation is not returned, the UI displays the available English copy and labels the missing Arabic translation instead of pretending the English copy is Arabic.

## Routes

- `/` — Home
- `/collections` and `/collections/:slug` — rug collections with search, sort, room, material, and color filters
- `/products/:slug` — product details
- `/build-your-set` — choose multiple rugs and add a discounted set
- `/cart` — persisted shopping bag, quantities, promo code, and totals
- `/checkout` — shipping form and mock payment options
- `/account` — frontend demo sign in

## Structure

- `src/pages/` — route-level page components
- `src/components/` — shared product cards and storefront header/footer
- `src/context/` — language/cart state and lightweight client-side route state
- `src/data/catalog.ts` — demo catalog and storefront data types
- `src/data/wordpress.ts` — WooCommerce Store API and managed homepage banner adapters
- `src/i18n.ts` — typed English and Arabic interface copy
- `src/App.css` / `src/index.css` — storefront and responsive styles

The checkout and sign-in are frontend demos. No card data is requested or stored and no order is sent to a backend yet.
