# Rovanda Storefront API

A WordPress plugin for the Rovanda React storefront. WordPress and WooCommerce remain the source of truth for customers, catalog, carts, shipping, and orders. The plugin adds customer account/profile/order endpoints and keeps the older routes used by the current frontend.

## Requirements

- WordPress REST API and WooCommerce enabled.
- PHP 7.4 or newer.
- HTTPS in production (required for registration and login).
- React app pointed at the WordPress REST API root, for example `https://shop.example.com/wp/wp-json`.
- For cross-origin production apps, configure one exact frontend origin as described below. Same-origin/reverse-proxy deployment is preferred.
- Configure WordPress mail delivery (SMTP or a transactional mail provider) so password reset messages reach customers.

## Install and activate

1. Upload `rovanda-storefront-api.zip` through **WordPress Admin → Plugins → Add New Plugin → Upload Plugin**, or copy the `rovanda-storefront-api` directory to `wp-content/plugins/`.
2. Activate **Rovanda Storefront API**.
3. Confirm WooCommerce is active and the WordPress site is served over HTTPS.
4. Configure the frontend API root. In Vite, `VITE_WP_URL` must be the REST API root (not the site home URL), such as `https://shop.example.com/wp/wp-json`. The frontend appends `/wc/store/v1` and `/rovanda/v1`.
5. In production rebuild/redeploy the frontend after changing its API root. The local Vite proxy settings are development-only.

## Deploy

After changing this plugin, upload the new `rovanda-storefront-api.zip` from this repository in WordPress Admin → Plugins → Add New Plugin → Upload Plugin, replace the existing version if prompted, and activate the updated plugin. Then confirm `/wp-json/rovanda/v1/reviews?product={id}&page=1&per_page=10` returns reviews and the `X-WP-Total` header.

## Authentication model

Registration and login set WordPress's HttpOnly auth cookies and return a `wp_rest` nonce. The frontend sends that nonce in `X-WP-Nonce` for authenticated REST requests, with `credentials: include`. The login secret and session cookie are never saved to localStorage. The nonce is kept in memory; a non-secret session marker in sessionStorage is used only by existing guest-order UI logic. On a fresh tab, call `GET /session` to validate the cookie and get a fresh nonce.

Postman keeps cookies in its cookie jar automatically. After login or registration, save the returned nonce as the `wpNonce` collection variable and send it as `X-WP-Nonce` on protected routes. Logout clears the WordPress session.

## Routes

Base URL: `{{baseUrl}}/rovanda/v1`, where `baseUrl` is the WordPress REST root, e.g. `https://shop.example.com/wp/wp-json`.

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| POST | `/register` | Public, HTTPS | Create WooCommerce customer and sign them in. Body: `first_name`, `last_name`, `email`, `password`. |
| POST | `/login` | Public, HTTPS | Sign in by email/password. Body: `email`, `password`. |
| GET | `/session` | Cookie, if present | Check current session and obtain a fresh REST nonce. |
| POST | `/logout` | Signed-in customer + nonce | End the current WordPress session. |
| POST | `/password-reset` | Public | Request WordPress's password reset email. Always returns the same generic message. Body: `email`. |
| GET | `/reviews?product={id}` | Public | List approved WooCommerce product reviews, with rating and verified-owner status. |
| POST | `/reviews` | Public, rate limited | Submit a WooCommerce product review. Multipart fields: `product`, `name`, `email`, `rating` (1–5), `body`, and optional `images[]` (up to 3 JPG / PNG / WebP files, 5 MB each). WordPress comment moderation controls publication. |
| GET | `/customer` or `/me` | Signed-in customer + nonce | Current customer and saved billing/shipping details. `/me` preserves the existing frontend response. |
| PUT | `/customer` | Signed-in customer + nonce | Update allowed name, email, and billing/shipping fields. Customer roles/permissions cannot be changed. |
| GET | `/customer/orders?page=1&per_page=10` | Signed-in customer + nonce | Paginated orders owned by the current customer. |
| GET | `/customer/orders/{id}` | Signed-in customer + nonce | One order, only if it belongs to the current customer. |
| GET | `/orders` | Signed-in customer + nonce | Legacy flat order array for the existing account page. |
| GET | `/governorates` | Public | Egypt state/governorate codes configured by WooCommerce. |
| POST | `/claim-order` | Signed-in customer + nonce | Link an eligible guest order after order key and billing email/phone verification. |
| POST | `/guest-order-contact` | Public + order key | Save the secondary guest contact phone. |

### Examples

Register:

```http
POST {{baseUrl}}/rovanda/v1/register
Content-Type: application/json

{"first_name":"Mona","last_name":"Ali","email":"mona@example.com","password":"Example-Password-29"}
```

Successful register/login response (the session cookie is set separately). The frontend calls `GET /session` after login and uses that nonce before it requests protected customer data:

```json
{"authenticated":true,"nonce":"...","customer":{"id":42,"first_name":"Mona","last_name":"Ali","email":"mona@example.com"}}
```

Update profile:

```http
PUT {{baseUrl}}/rovanda/v1/customer
X-WP-Nonce: {{wpNonce}}
Content-Type: application/json

{"first_name":"Mona","billing_phone":"+201001234567","billing_state":"C","billing_country":"EG"}
```

Orders response:

```json
{"orders":[{"id":123,"number":"123","status":"processing","date":"2026-01-20T12:00:00+00:00","total":"2500.00","currency":"EGP","items":[]}],"pagination":{"page":1,"per_page":10,"total":1,"total_pages":1}}
```

Legacy `/orders` returns the `orders` array directly for the current frontend.

## WooCommerce and guest checkout

- Guest checkout remains handled by the WooCommerce Store API at `/wc/store/v1`; this plugin does not replace or proxy cart/checkout behavior.
- Coupon codes are managed in WooCommerce (**Marketing → Coupons**, or **WooCommerce → Coupons** depending on the WooCommerce version). The storefront sends entered codes to the Store API cart coupon routes; discount amount, usage limits, expiry, minimum spend, product/category restrictions, and order totals remain controlled and calculated by WooCommerce. No coupon codes or discount percentages are hardcoded in the frontend.
- To verify coupon setup, create and publish a test coupon in WooCommerce, add eligible products to the cart, apply the code on the storefront cart page, and confirm the Store API cart total and created order show the same discount. Check coupon expiry, usage limits, and allowed products if WooCommerce rejects the code.
- Registered checkout uses the WordPress cookie session. Cart and checkout remain usable without signing in.
- This plugin limits Store API checkout payment gateways to Cash on Delivery (`cod`). Ensure COD is enabled in WooCommerce. If it is unavailable, checkout reports that no payment method is enabled.
- Billing email is marked optional for classic checkout and the Store API checkout schema. If a customer omits it, order email notifications and guest order lookup by email may not be available; collect a phone number instead.
- Governorates come from WooCommerce's Egypt (`EG`) states list. Configure state names/codes and shipping zones/rates in WooCommerce.

## CORS

Same-origin deployment needs no CORS configuration. For a separate frontend origin, add this to `wp-config.php` with the exact origin (scheme and optional port, no path). Multiple exact origins can be comma-separated for local development aliases:

```php
define( 'ROVANDA_FRONTEND_ORIGIN', 'https://shop.example.com' );
```

The plugin reflects only the configured origin(s) and allows credentialed requests for its account routes and WooCommerce Store API. Never use `*` with credentials. For configured cross-origin HTTPS requests, WordPress auth cookies use `SameSite=None; Secure`; browsers may still block third-party cookies, so same-origin/reverse proxy is preferred. Ensure OPTIONS preflight requests are passed through by the host.

## Rate limits and security

- Registration: 5 attempts per IP per hour; login: 10 per IP per 15 minutes; reset: 5 per IP per hour; guest secondary phone: 20 updates per IP per hour. Limits use WordPress transients and may need a persistent object cache for consistent behavior across multiple web nodes.
- Passwords must be at least 10 characters and contain at least three character classes.
- Protected endpoints use WordPress cookie authentication, `X-WP-Nonce`, `permission_callback`, current-user ownership checks, and WooCommerce CRUD APIs (HPOS compatible).
- Password reset uses WordPress `retrieve_password()` and returns a non-enumerating response.
- Product review submission is limited to 5 attempts per IP per hour and uses WordPress comment moderation. Enable product reviews in WooCommerce (**Settings → Products → Reviews**) and configure comment moderation as desired. Approved review responses include `images: [{ id, url, thumb }]`; uploaded image attachment ids are stored in `rovanda_review_images` comment meta.
- Do not expose WooCommerce consumer keys/secrets in the browser. This frontend uses the public Store API and customer cookie session.

## Postman

Import `Rovanda-Storefront-API.postman_collection.json`. Set collection variable `baseUrl` to the WordPress REST root. Run **Register** or **Login** first; its test script stores `wpNonce`. Postman stores the HttpOnly auth cookie in its cookie jar. Then try **Session**, **Current customer**, **Update customer**, **List orders**, **Order details**, and **Logout**. For a safe reset-email check use an address you control.

## Deployment checklist

1. Install/activate the plugin and confirm `/wp-json/rovanda/v1/session` responds.
2. Enable HTTPS and set the frontend REST root correctly.
3. Enable COD and configure shipping zones and Egypt states in WooCommerce.
4. Test guest checkout and registered checkout separately; confirm the resulting order customer association.
5. Configure and test reset-email delivery.
6. For cross-origin setups, set the exact frontend origin and test credentialed preflight requests for both account and Woo Store API routes.
7. Deploy the matching frontend build and test register, login, reload/session restore, profile, order history, logout, and guest checkout.

## Frontend integration

The existing React API service uses the legacy `/me` and `/orders` routes and the new `/session` cookie flow. The plugin keeps those routes available while adding `/customer` and paginated order endpoints. The frontend should use the WordPress REST root in `VITE_WP_URL`, not append `/rovanda/v1` itself.
