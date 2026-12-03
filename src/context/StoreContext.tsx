import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { Product } from "../data/catalog";
import { findCatalogProductById } from "../data/catalog";
import { fetchProductVariations, prepareStoreCart, summarizeStoreCoupon } from "../data/wordpressCommerce";
import { StoreContext, type CartItem, type Language, type Review } from "./store-context";
const clearCachedCouponDiscount = () => {
  if (typeof sessionStorage !== "undefined") {
    sessionStorage.removeItem("rovanda-applied-coupon-discount");
    sessionStorage.removeItem("rovanda-applied-coupon-percent");
    sessionStorage.removeItem("rovanda-applied-coupon-subtotal");
  }
};
const clearSavedCoupon = () => {
  if (typeof sessionStorage !== "undefined") {
    sessionStorage.removeItem("rovanda-applied-coupon");
    sessionStorage.removeItem("rovanda-applied-coupon-discount");
    sessionStorage.removeItem("rovanda-applied-coupon-percent");
    sessionStorage.removeItem("rovanda-applied-coupon-subtotal");
  }
};
const loadCart = (): CartItem[] => {
  try {
    return (
      JSON.parse(localStorage.getItem("dar-cart") || "[]") as CartItem[]
    ).map((item) => ({ ...item, discountPercent: 0 }));
  } catch {
    return [];
  }
};
export function StoreProvider({
  children,
  products,
}: {
  children: ReactNode;
  products: Product[];
}) {
  const [language, setLanguage] = useState<Language>(() =>
    localStorage.getItem("dar-language") === "ar" ? "ar" : "en",
  );
  const [cart, setCart] = useState<CartItem[]>(loadCart);
  const [cartOpen, setCartOpen] = useState(false);
  const [verifiedCartSubtotal, setVerifiedCartSubtotal] = useState<number | null>(null);
  const cartRef = useRef(cart);
  useEffect(() => { cartRef.current = cart; }, [cart]);
  const cartContentsKey = JSON.stringify(cart.map((item) => [item.productId, item.quantity, item.variantId ?? null, item.variant ?? '', item.variation ?? []]));
  const lastCartSyncKey = useRef("");
  const [wishlistIds, setWishlistIds] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem("dar-wishlist") || "[]") as string[]; } catch { return []; }
  });
  const [reviews, setReviews] = useState<Review[]>(() => {
    try { return JSON.parse(localStorage.getItem("dar-reviews") || "[]") as Review[]; } catch { return []; }
  });
  const [toast, setToast] = useState("");
  useEffect(() => {
    localStorage.setItem("dar-cart", JSON.stringify(cart));
  }, [cart]);
  useEffect(() => { localStorage.setItem("dar-wishlist", JSON.stringify(wishlistIds)); }, [wishlistIds]);
  useEffect(() => { localStorage.setItem("dar-reviews", JSON.stringify(reviews)); }, [reviews]);
  useEffect(() => {
    localStorage.setItem("dar-language", language);
    document.documentElement.lang = language;
    document.documentElement.dir = language === "ar" ? "rtl" : "ltr";
  }, [language]);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 2000);
    return () => window.clearTimeout(timer);
  }, [toast]);
  useEffect(() => {
    if (!cart.length || !products.length) return;
    let active = true;
    const priceProducts = new Map<string, Promise<Awaited<ReturnType<typeof fetchProductVariations>>>>();
    const loadOptions = (productId: string) => {
      let pending = priceProducts.get(productId);
      if (!pending) {
        const product = findCatalogProductById(products, productId);
        pending = product?.requiresOptions
          ? fetchProductVariations(product.localizedIds?.[language] ?? productId, language).catch(() => [])
          : Promise.resolve([]);
        priceProducts.set(productId, pending);
      }
      return pending;
    };
    Promise.all(cart.map(async (item) => {
      const product = findCatalogProductById(products, item.productId);
      if (!product) return null;
      if (product.requiresOptions) {
        const options = await loadOptions(product.id);
        const option = options.find((candidate) => candidate.variationId === item.variantId) ?? options.find((candidate) => !item.variantId && candidate.label === item.variant);
        return option ? { item, price: option.price, variationId: option.variationId } : null;
      }
      const price = product.localizedPrices?.[language] ?? product.price;
      return Number.isFinite(price) ? { item, price } : null;
    })).then((freshPrices) => {
      if (!active) return;
      const byIdentity = new Map(freshPrices.filter((entry): entry is NonNullable<typeof entry> => entry !== null).map((entry) => [`${entry.item.productId}:${entry.item.variantId ?? entry.item.variant ?? ''}`, entry]));
      setCart((current) => {
        let changed = false;
        const next = current.map((item) => {
          const fresh = byIdentity.get(`${item.productId}:${item.variantId ?? item.variant ?? ''}`);
          if (!fresh || (fresh.price === item.variantPrice && (item.variantId ?? fresh.variationId) === item.variantId)) return item;
          changed = true;
          return { ...item, variantPrice: fresh.price, ...(item.variantId ?? !fresh.variationId ? {} : { variantId: fresh.variationId }) };
        });
        return changed ? next : current;
      });
    });
    return () => { active = false; };
  }, [cart, products, language, cartOpen]);
  useEffect(() => {
    const syncKey = `${cartContentsKey}:drawer-${cartOpen ? 'open' : 'closed'}`;
    if (!products.length || !cartRef.current.length) {
      setVerifiedCartSubtotal(null);
      lastCartSyncKey.current = syncKey;
      return;
    }
    if (lastCartSyncKey.current === syncKey) return;
    lastCartSyncKey.current = syncKey;
    let active = true;
    setVerifiedCartSubtotal(null);
    prepareStoreCart(cartRef.current).then((serverCart) => {
      if (active) setVerifiedCartSubtotal(summarizeStoreCoupon(serverCart).subtotal);
    }).catch((error: unknown) => {
      if (active) setVerifiedCartSubtotal(null);
      console.warn('Could not refresh the WooCommerce cart total.', error);
    });
    return () => { active = false; };
  }, [cartContentsKey, cartOpen, products.length]);
  const sameVariant = (item: CartItem, productId: string, variant?: string, variation?: { attribute: string; value: string }[], variantId?: number) => {
    if (item.productId !== productId) return false;
    if (variantId !== undefined && item.variantId !== undefined) return item.variantId === variantId;
    if (item.variant !== variant) return false;
    return !item.variation?.length || !variation?.length || JSON.stringify(item.variation) === JSON.stringify(variation);
  };
  const addToCart = (productId: string, quantity = 1, discountPercent = 0, variant?: string, variantPrice?: number, variation?: { attribute: string; value: string }[], variantId?: number) => {
    clearCachedCouponDiscount();
    setVerifiedCartSubtotal(null);
    const normalizedVariant = variant || undefined
    setCartOpen(true);
    setCart((items) => {
      const found = items.find((item) => sameVariant(item, productId, normalizedVariant, variation, variantId));
      return found
        ? items.map((item) =>
            sameVariant(item, productId, normalizedVariant, variation, variantId)
              ? { ...item, quantity: item.quantity + quantity, variantPrice, variantId: variantId ?? item.variantId, variation: variation ?? item.variation }
              : item,
          )
        : [...items, { productId, quantity, discountPercent, variant: normalizedVariant, variantPrice, variation, variantId }];
    });
  };
  const changeQuantity = (
    productId: string,
    quantity: number,
    variant?: string,
    variantId?: number,
  ) => {
    clearCachedCouponDiscount();
    setVerifiedCartSubtotal(null);
    setCart((items) =>
      items.map((item) =>
        sameVariant(item, productId, variant, item.variation, variantId)
          ? { ...item, quantity: Math.max(1, quantity) }
          : item,
      ),
    );
  };
  const removeFromCart = (productId: string, variant?: string, variantId?: number) => {
    clearCachedCouponDiscount();
    setVerifiedCartSubtotal(null);
    setCart((items) =>
      items.filter(
        (item) => !sameVariant(item, productId, variant, item.variation, variantId),
      ),
    );
  };
  const clearCart = () => { clearSavedCoupon(); setVerifiedCartSubtotal(null); setCart([]); };
  const toggleWishlist = (productId: string) => setWishlistIds((ids) => ids.includes(productId) ? ids.filter((id) => id !== productId) : [...ids, productId]);
  const addReview = (review: Omit<Review, 'id' | 'createdAt'>) => setReviews((items) => [{ ...review, id: crypto.randomUUID(), createdAt: new Date().toISOString() }, ...items]);
  const cartCount = cart.reduce((count, item) => count + item.quantity, 0);
  const localSubtotal = cart.reduce(
    (sum, item) =>
      sum +
      (item.variantPrice ?? findCatalogProductById(products, item.productId)?.localizedPrices?.[language] ?? findCatalogProductById(products, item.productId)?.price ?? 0) *
        item.quantity *
        (1 - item.discountPercent / 100),
    0,
  );
  const subtotal = verifiedCartSubtotal ?? localSubtotal;
  const value = useMemo(
    () => ({
      language,
      setLanguage,
      cart,
      cartCount,
      subtotal,
      verifiedCartSubtotal,
      cartOpen,
      setCartOpen,
      wishlistIds,
      toggleWishlist,
      reviews,
      addReview,
      addToCart,
      changeQuantity,
      removeFromCart,
      clearCart,
      toast,
      notify: setToast,
    }),
    [language, cart, cartCount, subtotal, verifiedCartSubtotal, cartOpen, wishlistIds, reviews, toast, addToCart, changeQuantity, removeFromCart, clearCart, toggleWishlist],
  );
  return (
    <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
  );
}
