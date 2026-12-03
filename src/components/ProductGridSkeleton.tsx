export function ProductGridSkeleton({ count = 4 }: { count?: number }) {
  return <div className="product-grid product-skeleton-grid" aria-hidden="true">{Array.from({ length: count }, (_, index) => <div className="product-skeleton" key={index}><div className="skeleton-block product-skeleton-image"/><i/><i/><i/></div>)}</div>
}
