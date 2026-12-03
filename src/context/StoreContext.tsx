import {
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { Product } from "../data/catalog";
import { findCatalogProductById } from "../data/catalog";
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
  const addToCart = (productId: string, quantity = 1, discountPercent = 0, variant?: string, variantPrice?: number, variation?: { attribute: string; value: string }[]) => {
    clearCachedCouponDiscount();
    const normalizedVariant = variant || undefined
    setCartOpen(true);
    setCart((items) => {
      const found = items.find(
        (item) =>
          item.productId === productId &&
          item.discountPercent === discountPercent && item.variant === normalizedVariant && item.variantPrice === variantPrice,
      );
      return found
        ? items.map((item) =>
            item.productId === productId &&
            item.discountPercent === discountPercent && item.variant === normalizedVariant && item.variantPrice === variantPrice
              ? { ...item, quantity: item.quantity + quantity }
              : item,
          )
        : [...items, { productId, quantity, discountPercent, variant: normalizedVariant, variantPrice, variation }];
    });
  };
  const changeQuantity = (
    productId: string,
    quantity: number,
    discountPercent = 0,
    variant?: string,
    variantPrice?: number,
  ) => {
    clearCachedCouponDiscount();
    setCart((items) =>
      items.map((item) =>
        item.productId === productId && item.discountPercent === discountPercent && item.variant === variant && item.variantPrice === variantPrice
          ? { ...item, quantity: Math.max(1, quantity) }
          : item,
      ),
    );
  };
  const removeFromCart = (productId: string, discountPercent = 0, variant?: string, variantPrice?: number) => {
    clearCachedCouponDiscount();
    setCart((items) =>
      items.filter(
        (item) =>
          item.productId !== productId ||
          item.discountPercent !== discountPercent || item.variant !== variant || item.variantPrice !== variantPrice,
      ),
    );
  };
  const clearCart = () => { clearSavedCoupon(); setCart([]); };
  const toggleWishlist = (productId: string) => setWishlistIds((ids) => ids.includes(productId) ? ids.filter((id) => id !== productId) : [...ids, productId]);
  const addReview = (review: Omit<Review, 'id' | 'createdAt'>) => setReviews((items) => [{ ...review, id: crypto.randomUUID(), createdAt: new Date().toISOString() }, ...items]);
  const cartCount = cart.reduce((count, item) => count + item.quantity, 0);
  const subtotal = cart.reduce(
    (sum, item) =>
      sum +
      (item.variantPrice ?? findCatalogProductById(products, item.productId)?.localizedPrices?.[language] ?? findCatalogProductById(products, item.productId)?.price ?? 0) *
        item.quantity *
        (1 - item.discountPercent / 100),
    0,
  );
  const value = useMemo(
    () => ({
      language,
      setLanguage,
      cart,
      cartCount,
      subtotal,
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
    [language, cart, cartCount, subtotal, cartOpen, wishlistIds, reviews, toast],
  );
  return (
    <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
  );
}
