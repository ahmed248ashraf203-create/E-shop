import { FREE_SHIPPING_THRESHOLD, money } from '../utils'
import type { Language } from '../context/store-context'

export function FreeShippingProgress({ amount, language }: { amount: number; language: Language }) {
  const unlocked = amount >= FREE_SHIPPING_THRESHOLD
  const missing = Math.max(0, FREE_SHIPPING_THRESHOLD - amount)
  const percent = Math.min(100, Math.max(0, (amount / FREE_SHIPPING_THRESHOLD) * 100))
  return <div className={`free-shipping-progress${unlocked ? ' is-unlocked' : ''}`} dir={language === 'ar' ? 'rtl' : 'ltr'}>
    <p>{unlocked ? (language === 'ar' ? 'التوصيل مجاني على طلبك' : "You've unlocked free delivery") : language === 'ar' ? `ضيفي ${money(missing, language)} كمان عشان توصيلك يبقى مجاني` : `Add ${money(missing, language)} more to get free delivery`}</p>
    <div className="free-shipping-track" role="progressbar" aria-valuemin={0} aria-valuemax={FREE_SHIPPING_THRESHOLD} aria-valuenow={Math.min(amount, FREE_SHIPPING_THRESHOLD)}><span style={{ width: `${percent}%` }}/></div>
  </div>
}
