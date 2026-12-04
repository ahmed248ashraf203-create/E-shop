import type { Language } from './context/store-context'
export const FREE_SHIPPING_THRESHOLD = 2000
export const money = (value: number, language: Language) => new Intl.NumberFormat(language === 'ar' ? 'ar-EG' : 'en-EG', { style: 'currency', currency: 'EGP', minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(value)
const attributes: Record<string, string> = { 'Wool blend': 'مزيج صوف', Wool: 'صوف', Cotton: 'قطن', Jute: 'جوت', 'Jute blend': 'مزيج جوت', 'Polyester blend': 'مزيج بوليستر', Linen: 'كتان', 'Linen blend': 'مزيج كتان', 'Cotton blend': 'مزيج قطن', Sand: 'رملي', Ivory: 'عاجي', Terracotta: 'طوبي', Beige: 'بيج', Stone: 'حجري', Oat: 'شوفاني', Natural: 'طبيعي', Cream: 'كريمي' }
export const attributeLabel = (value: string, language: Language) => language === 'ar' ? attributes[value] ?? value : value
