import { createContext } from "react";
import type { Category, Product } from "../data/catalog";
import type { HeroSlide } from "../data/wordpress";

export type Catalog = {
  products: Product[];
  categories: Category[];
  slides: HeroSlide[];
  loading: boolean;
};
export const CatalogContext = createContext<Catalog>({
  products: [],
  categories: [],
  slides: [],
  loading: true,
});
