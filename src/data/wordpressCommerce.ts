import type { CartItem } from "../context/store-context";

const root = (import.meta.env.VITE_WP_URL as string | undefined)?.replace(
  /\/$/,
  "",
);
const storeApi = root ? root + "/wc/store/v1" : "";
const accountApi = root ? root + "/rovanda/v1" : "";
const cartKey = "rovanda-store-cart-token";
const guestOrderKey = "rovanda-guest-order";
const authenticatedKey = "rovanda-customer-authenticated";
const publicAccountPaths = new Set([
  "register",
  "login",
  "session",
  "password-reset",
  "governorates",
  "guest-order-contact",
]);
let wpRestNonce = "";
let cartQueue: Promise<void> = Promise.resolve();
let customerSessionRequest: Promise<SessionResult> | null = null;

if (typeof localStorage !== "undefined") {
  // Remove credentials from the previous bearer-token implementation.
  localStorage.removeItem("rovanda-customer-token");
  localStorage.removeItem("rovanda-customer");
}

function withCartLock<T>(operation: () => Promise<T>): Promise<T> {
  const result = cartQueue.then(operation, operation);
  cartQueue = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
}

export type Customer = {
  id: number;
  email: string;
  first_name: string;
  last_name: string;
};
export type AuthResult = {
  authenticated: true;
  nonce: string;
  customer: Customer;
};
export type SessionResult = {
  authenticated: boolean;
  nonce?: string;
  customer?: Customer;
};
export type Governorate = { code: string; name: string };
export type StoreAddress = {
  first_name: string;
  last_name: string;
  company: string;
  address_1: string;
  address_2: string;
  city: string;
  state: string;
  postcode: string;
  country: string;
  phone: string;
  phone_secondary?: string;
  email: string;
};
export type ShippingRate = {
  package_id: number;
  rate_id: string;
  name: string;
  price: string;
  currency_minor_unit: number;
  selected: boolean;
};
export type StoreCart = {
  items: Array<{
    key: string;
    id: number;
    quantity: number;
    name: string;
    totals?: { line_subtotal?: string };
  }>;
  coupons?: Array<{
    code: string;
    type?: string;
    discount_type?: string;
    totals?: { total_discount?: string; currency_minor_unit?: number };
  }>;
  shipping_rates?: Array<{
    package_id: number;
    shipping_rates: Array<{
      rate_id: string;
      name: string;
      price: string;
      currency_minor_unit: number;
      selected: boolean;
    }>;
  }>;
  totals?: {
    total_price: string;
    total_items?: string;
    total_discount?: string;
    currency_minor_unit: number;
  };
  payment_methods?: string[];
  needs_shipping?: boolean;
};

export function summarizeStoreCoupon(cart: StoreCart) {
  const coupon = cart.coupons?.[0];
  const minorUnit = cart.totals?.currency_minor_unit ?? 2;
  const divisor = 10 ** minorUnit;
  const discount =
    Number(cart.totals?.total_discount ?? coupon?.totals?.total_discount ?? 0) /
    divisor;
  const subtotalMinor =
    Number(cart.totals?.total_items ?? 0) ||
    cart.items.reduce(
      (sum, item) => sum + Number(item.totals?.line_subtotal ?? 0),
      0,
    );
  const subtotal = subtotalMinor / divisor;
  const type = coupon?.discount_type ?? coupon?.type ?? "";
  const percent =
    type === "percent" && subtotal > 0
      ? Math.min(100, Math.round((discount / subtotal) * 100))
      : 0;
  return { code: coupon?.code ?? "", type, percent, discount, subtotal };
}
export type PlacedOrder = {
  order_id: number;
  order_key: string;
  status?: string;
  shipping_total?: string;
  shipping_method_title?: string;
  shipping_state?: string;
  payment_method_title?: string;
};
export type GuestOrder = PlacedOrder & { email: string; phone: string };
export type CustomerOrder = {
  id: number;
  number: string;
  status: string;
  date: string;
  total: string;
  currency: string;
  shipping_total?: string;
  shipping_method_title?: string;
  shipping_state?: string;
  payment_method_title?: string;
  items: Array<{
    name: string;
    quantity: number;
    total: string;
    image: string;
  }>;
};

export class WordPressApiError extends Error {
  status: number;
  code: string;

  constructor(message: string, status: number, code = "") {
    super(message);
    this.name = "WordPressApiError";
    this.status = status;
    this.code = code;
  }
}
const CACHE_TTL = 5 * 60 * 1000;
const variationPriceCache = new Map<number, { price: number; at: number }>();

export type StoreVariation = {
  variationId: number;
  label: string;
  price: number;
  regularPrice?: number;
  available: boolean;
  stockQuantity?: number;
  variation: { attribute: string; value: string }[];
  image?: string;
};
const productVariationCache = new Map<string, { request: Promise<StoreVariation[]>; at: number }>();

type VariationAttribute = { attribute: string; value: string };

type VariationSource = {
  attributes?: {
    name?: string;
    attribute?: string;
    value?: string;
    option?: string;
  }[];
  permalink?: string;
  variation?: string;
};

/**
 * Builds the `{ attribute, value }` list for one Store API variation item.
 * 1) item.attributes (populated on some WooCommerce versions)
 * 2) permalink query string: ?attribute_size=200X300 -> { attribute: "size", value: "200X300" }
 * 3) variation string: "SIZE: 200X300" (parts separated by ", ")
 * The attribute stays the lowercase slug because it is sent later in cart/add-item.
 */
export function extractVariationAttributes(
  item: VariationSource,
): VariationAttribute[] {
  const fromAttributes = (item.attributes ?? []).flatMap((attr) => {
    const attribute = attr.attribute ?? attr.name ?? "";
    const value = attr.value ?? attr.option ?? "";
    return attribute && value ? [{ attribute, value }] : [];
  });
  if (fromAttributes.length) return fromAttributes;

  if (item.permalink) {
    try {
      const fromPermalink: VariationAttribute[] = [];
      new URL(item.permalink).searchParams.forEach((value, key) => {
        if (!key.startsWith("attribute_")) return;
        const attribute = key.slice("attribute_".length);
        if (attribute && value) fromPermalink.push({ attribute, value });
      });
      if (fromPermalink.length) return fromPermalink;
    } catch {
      // Invalid permalink: fall through to the variation string.
    }
  }

  if (item.variation) {
    return item.variation.split(", ").flatMap((part) => {
      const separator = part.indexOf(":");
      if (separator < 1) return [];
      const attribute = part.slice(0, separator).trim().toLowerCase();
      const value = part.slice(separator + 1).trim();
      return attribute && value ? [{ attribute, value }] : [];
    });
  }

  return [];
}

function firstNumberInLabel(label: string) {
  const match = label.match(/\d+(?:\.\d+)?/);
  return match ? Number(match[0]) : Number.POSITIVE_INFINITY;
}

function sortVariationsBySize<T extends { label: string }>(options: T[]): T[] {
  return options
    .map((option, index) => ({
      option,
      index,
      size: firstNumberInLabel(option.label),
    }))
    .sort((a, b) => (a.size === b.size ? a.index - b.index : a.size - b.size))
    .map(({ option }) => option);
}

export function fetchProductVariations(
  productId: string,
  language: "en" | "ar",
) {
  const key = `${productId}:${language}`;
  const cached = productVariationCache.get(key);
  if (cached && Date.now() - cached.at < CACHE_TTL) return cached.request;
  const request = (async () => {
    if (!storeApi) return [];
    const url = new URL(`${storeApi}/products`);
    url.searchParams.set("type", "variation");
    url.searchParams.set("parent", productId);
    url.searchParams.set("per_page", "100");
    const response = await fetch(url, {
      headers: { Accept: "application/json" },
      credentials: "include",
    });
    if (!response.ok)
      throw new Error(`Could not load product variations (${response.status})`);
    const variations = (await response.json()) as {
      id: number;
      attributes?: {
        name?: string;
        attribute?: string;
        value?: string;
        option?: string;
      }[];
      permalink?: string;
      variation?: string;
      images?: { src?: string }[];
      prices?: {
        price?: string;
        regular_price?: string;
        currency_minor_unit?: number;
      };
      is_in_stock?: boolean;
      stock_status?: string;
      stock_quantity?: number | null;
    }[];
    const options = variations.flatMap((item) => {
      const attrs = extractVariationAttributes(item);
      if (!attrs.length) return [];
      const rawPrice = Number(item.prices?.price);
      const price =
        Number.isFinite(rawPrice) && rawPrice > 0
          ? rawPrice / 10 ** (item.prices?.currency_minor_unit ?? 2)
          : 0;
      const sizeAttr = attrs.find((attr) =>
        /size|length|pa_size|المقاس|الطول|العرض/i.test(attr.attribute),
      );
      const label =
        attrs.length > 1
          ? attrs.map((attr) => attr.value).join(" / ")
          : (sizeAttr?.value ?? attrs[0].value);
      const rawRegularPrice = Number(item.prices?.regular_price);
      const regularPrice =
        Number.isFinite(rawRegularPrice) && rawRegularPrice > 0
          ? rawRegularPrice / 10 ** (item.prices?.currency_minor_unit ?? 2)
          : undefined;
      return [
        {
          variationId: item.id,
          label,
          price,
          ...(regularPrice ? { regularPrice } : {}),
          available: item.is_in_stock ?? item.stock_status !== "outofstock",
          ...(typeof item.stock_quantity === "number"
            ? { stockQuantity: item.stock_quantity }
            : {}),
          variation: attrs,
          ...(item.images?.[0]?.src ? { image: item.images[0].src } : {}),
        },
      ];
    });
    const pricedOptions = await fetchVariationPrices(options);
    return sortVariationsBySize(
      pricedOptions.filter(
        (option) => Number.isFinite(option.price) && option.price > 0,
      ),
    );
  })();
  productVariationCache.set(key, { request, at: Date.now() });
  request.catch(() => productVariationCache.delete(key));
  return request;
}

export async function fetchVariationPrices<
  T extends { variationId?: number; price: number },
>(sizes: T[]): Promise<T[]> {
  if (!storeApi) return sizes;
  return Promise.all(
    sizes.map(async (size) => {
      if (!size.variationId) return size;
      if (Number.isFinite(size.price) && size.price > 0) return size;
      const cached = variationPriceCache.get(size.variationId);
      if (cached && Date.now() - cached.at < CACHE_TTL) return { ...size, price: cached.price };
      try {
        const response = await fetch(
          `${storeApi}/products/${size.variationId}`,
          { headers: { Accept: "application/json" }, credentials: "include" },
        );
        if (!response.ok) return size;
        const variation = (await response.json()) as {
          prices?: {
            price?: string;
            regular_price?: string;
            currency_minor_unit?: number;
          };
        };
        const rawPrice = Number(variation.prices?.price);
        if (!Number.isFinite(rawPrice)) return size;
        const price =
          rawPrice / 10 ** (variation.prices?.currency_minor_unit ?? 2);
        variationPriceCache.set(size.variationId, { price, at: Date.now() });
        const rawRegularPrice = Number(variation.prices?.regular_price);
        const regularPrice =
          Number.isFinite(rawRegularPrice) && rawRegularPrice > 0
            ? rawRegularPrice /
              10 ** (variation.prices?.currency_minor_unit ?? 2)
            : undefined;
        return { ...size, price, ...(regularPrice ? { regularPrice } : {}) };
      } catch {
        return size;
      }
    }),
  );
}

export function getCustomerToken() {
  return sessionStorage.getItem(authenticatedKey) ?? "";
}

export function saveCustomerSession(session: AuthResult) {
  wpRestNonce = session.nonce;
  sessionStorage.setItem(authenticatedKey, "1");
}

export function clearCustomerSession() {
  wpRestNonce = "";
  sessionStorage.removeItem(authenticatedKey);
  localStorage.removeItem("rovanda-customer-token");
  localStorage.removeItem("rovanda-customer");
}

export function getGuestOrder(): GuestOrder | null {
  try {
    return JSON.parse(
      sessionStorage.getItem(guestOrderKey) ?? "null",
    ) as GuestOrder | null;
  } catch {
    return null;
  }
}

export function clearGuestOrder() {
  sessionStorage.removeItem(guestOrderKey);
}

async function responseJson<T>(response: Response, path: string): Promise<T> {
  const raw = await response.text();
  let result: unknown;
  try {
    result = JSON.parse(raw) as unknown;
  } catch {
    // Hosts sometimes return an HTML error page (for example, a PHP fatal or proxy 502).
  }
  if (!response.ok) {
    const body =
      result && typeof result === "object"
        ? (result as {
            message?: string;
            code?: string;
            data?: { status?: number };
          })
        : {};
    const status = body.data?.status ?? response.status;
    const message = body.message?.replace(/<[^>]*>/g, "").trim();
    const code = body.code ?? "";
    if (import.meta.env.DEV)
      console.debug("[wp-api] response", { path, status, code });
    throw new WordPressApiError(
      message ||
        `WordPress could not complete the request (HTTP ${status}). Check that the plugin is active and review the hosting PHP error log.`,
      status,
      code,
    );
  }
  if (result === undefined)
    throw new Error(
      "WordPress returned an unexpected response. Check the API URL and hosting error log.",
    );
  if (import.meta.env.DEV)
    console.debug("[wp-api] response", {
      path,
      status: response.status,
      code: "",
    });
  return result as T;
}

async function requestAccount<T>(
  path: string,
  body: unknown,
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | undefined,
  canRefreshAuth: boolean,
): Promise<T> {
  if (!accountApi)
    throw new Error("WordPress is not configured for customer accounts.");
  const headers: Record<string, string> = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (wpRestNonce && !publicAccountPaths.has(path))
    headers["X-WP-Nonce"] = wpRestNonce;
  // Cache-bust the session check so host/CDN caches (e.g. Hostinger LiteSpeed) never serve a stale guest response.
  const url =
    accountApi + "/" + path + (path === "session" ? "?_=" + Date.now() : "");
  const response = await fetch(url, {
    method: method ?? (body === undefined ? "GET" : "POST"),
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: "include",
    cache: "no-store",
  });
  const refreshedNonce = response.headers.get("X-WP-Nonce");
  if (refreshedNonce) wpRestNonce = refreshedNonce;
  if (
    import.meta.env.DEV &&
    (response.status === 401 || response.status === 403)
  ) {
    const failedBody = (await response
      .clone()
      .json()
      .catch(() => ({}))) as { code?: string };
    console.debug("[wp-api] auth response", {
      path,
      status: response.status,
      code: failedBody.code ?? "",
    });
  }
  if (
    canRefreshAuth &&
    path !== "session" &&
    (response.status === 401 || response.status === 403)
  ) {
    const errorBody = (await response
      .clone()
      .json()
      .catch(() => ({}))) as { code?: string };
    if (
      [
        "rest_cookie_invalid_nonce",
        "rest_not_logged_in",
        "rest_forbidden",
      ].includes(errorBody.code ?? "")
    ) {
      try {
        const session = await refreshCustomerSession();
        if (session.authenticated && session.nonce)
          return requestAccount<T>(path, body, method, false);
      } catch {
        // Preserve the original protected-request error if session refresh itself fails.
      }
    }
  }
  return responseJson<T>(response, path);
}

export function accountRequest<T>(
  path: string,
  body?: unknown,
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
): Promise<T> {
  return requestAccount<T>(path, body, method, true);
}

export async function refreshCustomerSession() {
  if (customerSessionRequest) return customerSessionRequest;
  customerSessionRequest = accountRequest<SessionResult>("session")
    .then((session) => {
      if (session.authenticated && session.nonce && session.customer) {
        saveCustomerSession({
          authenticated: true,
          nonce: session.nonce,
          customer: session.customer,
        });
      } else {
        clearCustomerSession();
      }
      if (import.meta.env.DEV)
        console.debug("[auth] session check", {
          authenticated: Boolean(session.authenticated),
          nonceReceived: Boolean(session.nonce),
        });
      return session;
    })
    .finally(() => {
      customerSessionRequest = null;
    });
  return customerSessionRequest;
}

function currentCartToken() {
  return sessionStorage.getItem(cartKey) ?? "";
}

async function storeRequest<T>(path: string, body?: unknown): Promise<T> {
  if (!storeApi) throw new Error("WordPress is not configured for checkout.");
  const headers: Record<string, string> = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (wpRestNonce) headers["X-WP-Nonce"] = wpRestNonce;
  const cartToken = currentCartToken();
  if (cartToken) headers["Cart-Token"] = cartToken;
  const response = await fetch(storeApi + "/" + path, {
    method: body === undefined ? "GET" : "POST",
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: "include",
  });
  const updatedCartToken = response.headers.get("Cart-Token");
  if (updatedCartToken) sessionStorage.setItem(cartKey, updatedCartToken);
  const refreshedNonce = response.headers.get("X-WP-Nonce");
  if (refreshedNonce) wpRestNonce = refreshedNonce;
  return responseJson<T>(response, `wc/store/v1/${path}`);
}

export async function fetchGovernorates() {
  return accountRequest<Governorate[]>("governorates");
}

function addressPayload(address: StoreAddress) {
  const billing = { ...address };
  delete billing.phone_secondary;
  const shipping = {
    first_name: address.first_name,
    last_name: address.last_name,
    company: address.company,
    address_1: address.address_1,
    address_2: address.address_2,
    city: address.city,
    state: address.state,
    postcode: address.postcode,
    country: address.country,
  };
  return { billing_address: billing, shipping_address: shipping };
}

async function prepareStoreCartUnlocked(items: CartItem[]) {
  let cart = await storeRequest<StoreCart>("cart");
  for (const coupon of cart.coupons ?? []) {
    cart = await storeRequest<StoreCart>("cart/remove-coupon", {
      code: coupon.code,
    });
  }
  for (const item of cart.items ?? []) {
    cart = await storeRequest<StoreCart>("cart/remove-item", { key: item.key });
  }
  for (const item of items) {
    const productId = Number(item.productId);
    if (!Number.isInteger(productId) || productId <= 0)
      throw new Error("This product is not available for online checkout.");
    if (item.discountPercent > 0)
      throw new Error(
        "This discount is not configured in WooCommerce. Please remove the discounted item and add it again.",
      );
    cart = await storeRequest<StoreCart>("cart/add-item", {
      id: productId,
      quantity: item.quantity,
      ...(item.variation?.length ? { variation: item.variation } : {}),
    });
  }
  return cart;
}

export function prepareStoreCart(items: CartItem[]) {
  return withCartLock(() => prepareStoreCartUnlocked(items));
}

export async function applyStoreCoupon(items: CartItem[], code: string) {
  return withCartLock(async () => {
    await prepareStoreCartUnlocked(items);
    return storeRequest<StoreCart>("cart/apply-coupon", { code: code.trim() });
  });
}

export async function quoteStoreShipping(
  items: CartItem[],
  address: StoreAddress,
  couponCode = "",
) {
  return withCartLock(async () => {
    await prepareStoreCartUnlocked(items);
    if (couponCode)
      await storeRequest<StoreCart>("cart/apply-coupon", { code: couponCode });
    const cart = await storeRequest<StoreCart>(
      "cart/update-customer",
      addressPayload(address),
    );
    const currencyMinorUnit = cart.totals?.currency_minor_unit ?? 2;
    const coupon = summarizeStoreCoupon(cart);
    return {
      rates: (cart.shipping_rates ?? []).flatMap((group) =>
        group.shipping_rates.map((rate) => ({
          ...rate,
          package_id: group.package_id,
        })),
      ),
      discount: coupon.discount,
      discountPercent: coupon.percent,
      subtotal: coupon.subtotal,
      total: Number(cart.totals?.total_price ?? 0) / 10 ** currencyMinorUnit,
    };
  });
}

export async function selectStoreShipping(rate: ShippingRate) {
  return withCartLock(() =>
    storeRequest<StoreCart>("cart/select-shipping-rate", {
      package_id: rate.package_id,
      rate_id: rate.rate_id,
    }),
  );
}

export async function placeStoreOrder(
  items: CartItem[],
  address: StoreAddress,
  note: string,
  rate?: ShippingRate,
  couponCode = "",
  chosenPaymentMethod = "cod",
) {
  try {
    await refreshCustomerSession();
  } catch {
    /* Guest checkout remains available without the customer plugin. */
  }
  return withCartLock(async () => {
    const preparedCart = await prepareStoreCartUnlocked(items);
    if (couponCode)
      await storeRequest<StoreCart>("cart/apply-coupon", { code: couponCode });
    const secondaryPhone = address.phone_secondary ?? "";
    const checkoutAddress = addressPayload(address);
    let cart = await storeRequest<StoreCart>(
      "cart/update-customer",
      checkoutAddress,
    );
    if (rate) {
      cart = await storeRequest<StoreCart>("cart/select-shipping-rate", {
        package_id: rate.package_id,
        rate_id: rate.rate_id,
      });
    }
    const paymentMethod = cart.payment_methods?.includes(chosenPaymentMethod) ? chosenPaymentMethod : undefined;
    if (!paymentMethod) throw new Error(chosenPaymentMethod === "cod" ? "Cash on delivery is not enabled in WooCommerce." : "The selected payment method is unavailable.");
    const simpleProductSizes = items.flatMap((item) =>
      item.variant && !item.variation?.length
        ? [
            `${preparedCart.items.find((cartItem) => cartItem.id === Number(item.productId))?.name ?? "Product"} — ${item.variant} (qty ${item.quantity})`,
          ]
        : [],
    );
    const checkoutNote = [
      note,
      simpleProductSizes.length
        ? "Selected sizes:\n" + simpleProductSizes.join("\n")
        : "",
      secondaryPhone ? "Secondary contact: " + secondaryPhone : "",
    ]
      .filter(Boolean)
      .join("\n\n");
    const order = await storeRequest<PlacedOrder>("checkout", {
      billing_address: checkoutAddress.billing_address,
      shipping_address: checkoutAddress.shipping_address,
      payment_method: paymentMethod,
      payment_data: [],
      customer_note: checkoutNote,
      expected_total: cart.totals?.total_price,
    });
    if (!getCustomerToken()) {
      const guest: GuestOrder = {
        ...order,
        email: address.email,
        phone: address.phone,
      };
      sessionStorage.setItem(guestOrderKey, JSON.stringify(guest));
    }
    if (secondaryPhone && order.order_id && order.order_key) {
      try {
        await accountRequest("guest-order-contact", {
          order_id: order.order_id,
          order_key: order.order_key,
          phone: secondaryPhone,
        });
      } catch {
        // The WooCommerce order is already placed; the secondary number is also kept in its order note.
      }
    }
    return order;
  });
}

export async function claimGuestOrder(customer: Customer) {
  const guest = getGuestOrder();
  if (!guest || !getCustomerToken() || !guest.order_id || !guest.order_key)
    return false;
  const contactMatches = Boolean(
    guest.phone ||
    (guest.email && guest.email.toLowerCase() === customer.email.toLowerCase()),
  );
  if (!contactMatches) return false;
  const attemptedKey = `rovanda-guest-order-claim-attempted-${guest.order_id}`;
  if (sessionStorage.getItem(attemptedKey)) return false;
  sessionStorage.setItem(attemptedKey, "1");
  await accountRequest("claim-order", {
    order_id: guest.order_id,
    order_key: guest.order_key,
    phone: guest.phone,
  });
  clearGuestOrder();
  return true;
}
