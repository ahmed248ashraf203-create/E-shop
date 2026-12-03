import { useEffect } from "react";
import { useCatalog } from "../context/catalog-state";
import { Link } from "../context/RouterContext";
import { useStore } from "../context/store-state";
import { useCopy } from "../i18n";
import { money } from "../utils";
import { findCatalogProductById } from "../data/catalog";
import "./CartDrawer.css";

export function CartDrawer() {
  const { products } = useCatalog();
  const store = useStore();
  const t = useCopy(store.language);
  const setCartOpen = store.setCartOpen;
  const close = () => store.setCartOpen(false);
  const appliedCoupon = sessionStorage.getItem("rovanda-applied-coupon") ?? "";
  const couponDiscount = Number(sessionStorage.getItem("rovanda-applied-coupon-discount") ?? 0);
  const couponPercent = Number(sessionStorage.getItem("rovanda-applied-coupon-percent") ?? 0);
  const couponSubtotal = Number(sessionStorage.getItem("rovanda-applied-coupon-subtotal") ?? 0);
  useEffect(() => {
    if (!store.cartOpen) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setCartOpen(false);
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [store.cartOpen, setCartOpen]);
  if (!store.cartOpen) return null;
  const subtotal = couponDiscount > 0 && couponSubtotal > 0 ? couponSubtotal : store.subtotal;
  const total = Math.max(0, subtotal - couponDiscount);
  return (
    <div
      className="drawer-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <aside
        className="cart-drawer"
        role="dialog"
        aria-modal="true"
        aria-label={t("cart")}
      >
        <header className="drawer-header">
          <div>
            <span className="eyebrow">ROVANDA</span>
            <h2>
              {t("cart")} <small>({store.cartCount})</small>
            </h2>
          </div>
          <button type="button" onClick={close} aria-label={t("close")}>
            ×
          </button>
        </header>
        <div className="drawer-shipping"><div><span>↗</span><p>{store.language === "en" ? "Delivery is calculated for your governorate at checkout." : "هنحسب التوصيل حسب محافظتك في صفحة إتمام الطلب."}</p></div></div>
        {store.cart.length === 0 ? (
          <div className="drawer-empty">
            <span>□</span>
            <h3>{t("emptyCart")}</h3>
            <p>{t("emptyCartText")}</p>
            <Link to="/collections" className="dark-button" onClick={close}>
              {t("continueShopping")} →
            </Link>
          </div>
        ) : (
          <>
            <div className="drawer-items">
              {store.cart.map((item, index) => {
                const product = findCatalogProductById(products, item.productId);
                if (!product) return (
                  <article className="drawer-item drawer-item-unavailable" key={`${item.productId}-unavailable-${index}`}>
                    <div className="drawer-item-image drawer-item-image-placeholder" aria-hidden="true">□</div>
                    <div className="drawer-item-copy"><b className="drawer-item-name">{store.language === "en" ? "Product unavailable" : "المنتج غير متاح"}</b><small>{item.variant || item.productId}</small><div className="quantity-control"><button type="button" aria-label={t("decrease")} onClick={() => store.changeQuantity(item.productId, item.quantity - 1, item.discountPercent, item.variant, item.variantPrice)}>−</button><span>{item.quantity}</span><button type="button" aria-label={t("increase")} onClick={() => store.changeQuantity(item.productId, item.quantity + 1, item.discountPercent, item.variant, item.variantPrice)}>+</button></div></div>
                    <div className="drawer-item-price"><b>—</b><button type="button" onClick={() => store.removeFromCart(item.productId, item.discountPercent, item.variant, item.variantPrice)}>{t("remove")}</button></div>
                  </article>
                );
                const price = item.variantPrice ?? product.price;
                return (
                  <article
                    className="drawer-item"
                    key={`${item.productId}-${item.variant ?? ""}-${item.discountPercent}-${index}`}
                  >
                    <Link
                      to={`/products/${product.slug}`}
                      className="drawer-item-image"
                      onClick={close}
                    >
                      {product.image ? <img
                        src={product.image}
                        alt={product.name[store.language]}
                        loading="lazy"
                        decoding="async"
                      /> : <span className="drawer-item-image-placeholder" aria-hidden="true" />}
                    </Link>
                    <div className="drawer-item-copy">
                      <Link
                        to={`/products/${product.slug}`}
                        className="drawer-item-name"
                        onClick={close}
                      >
                        {product.name[store.language]}
                      </Link>
                      <small>
                        {item.variant || product.subtitle[store.language]}
                      </small>
                      {item.discountPercent > 0 && (
                        <small className="drawer-set-saving">
                          {t("setSaving")} · {item.discountPercent}%
                        </small>
                      )}
                      <div className="quantity-control">
                        <button
                          type="button"
                          aria-label={t("decrease")}
                          onClick={() =>
                            store.changeQuantity(
                              item.productId,
                              item.quantity - 1,
                              item.discountPercent,
                              item.variant,
                              item.variantPrice,
                            )
                          }
                        >
                          −
                        </button>
                        <span>{item.quantity}</span>
                        <button
                          type="button"
                          aria-label={t("increase")}
                          onClick={() =>
                            store.changeQuantity(
                              item.productId,
                              item.quantity + 1,
                              item.discountPercent,
                              item.variant,
                              item.variantPrice,
                            )
                          }
                        >
                          +
                        </button>
                      </div>
                    </div>
                    <div className="drawer-item-price">
                      <b>
                        {money(
                          price *
                            item.quantity *
                            (1 - item.discountPercent / 100),
                          store.language,
                        )}
                      </b>
                      <button
                        type="button"
                        onClick={() => {
                          store.removeFromCart(
                            item.productId,
                            item.discountPercent,
                            item.variant,
                            item.variantPrice,
                          );
                          store.notify(
                            `${t("removed")}::${product.name[store.language]}`,
                          );
                        }}
                      >
                        {t("remove")}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
            <footer className="drawer-footer">
              <div className="drawer-subtotal">
                <span>{t("subtotal")}</span>
                <b>{money(subtotal, store.language)}</b>
              </div>
              {appliedCoupon && couponDiscount > 0 && <div className="drawer-coupon-saving"><span>{store.language === "en" ? `Coupon · ${appliedCoupon}${couponPercent ? ` · ${couponPercent}%` : ''}` : `كوبون · ${appliedCoupon}${couponPercent ? ` · ${couponPercent}٪` : ''}`}</span><b>− {money(couponDiscount, store.language)}</b></div>}
              <div className="drawer-shipping-line">
                <span>{t("deliveryFee")}</span>
                <b>{store.language === "en" ? "Calculated at checkout" : "يُحسب عند إتمام الطلب"}</b>
              </div>
              <div className="drawer-total">
                <span>{t("total")}</span>
                <b>{money(total, store.language)}</b>
              </div>
              <p>
                {store.language === "en"
                  ? "Delivery is calculated by governorate at checkout."
                  : "التوصيل يُحسب حسب المحافظة في صفحة إتمام الطلب."}
              </p>
              <div className="drawer-actions">
                <Link to="/cart" className="drawer-view-cart" onClick={close}>
                  {t("viewCart")}
                </Link>
                <Link to={sessionStorage.getItem("rovanda-applied-coupon") ? `/checkout?coupon=${encodeURIComponent(sessionStorage.getItem("rovanda-applied-coupon") ?? "")}` : "/checkout"} className="dark-button" onClick={close}>
                  {t("checkoutNow")} →
                </Link>
              </div>
            </footer>
          </>
        )}
      </aside>
    </div>
  );
}
