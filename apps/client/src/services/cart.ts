import Taro from '@tarojs/taro'

const KEY = 'shousi:cart:v3'

export type CartItem = {
  key: string
  dishId: string
  categoryId?: string
  name: string
  image: string
  specText: string
  selections: { groupId: string; optionId: string }[]
  unitPrice: number
  qty: number
}

export function loadCart(): CartItem[] {
  const raw = Taro.getStorageSync(KEY)
  return Array.isArray(raw) ? raw : []
}

export function saveCart(items: CartItem[]) {
  Taro.setStorageSync(KEY, items)
}

export function defaultOptionId(group: any) {
  const opts = group.options || []
  if (group.defaultOptionId && opts.some((o: any) => o.id === group.defaultOptionId)) return group.defaultOptionId
  return opts[0] && opts[0].id
}

export function unitPrice(dish: any, selections: { groupId: string; optionId: string }[]) {
  let price = dish.price || 0
  const map: Record<string, string> = {}
  selections.forEach((s) => { map[s.groupId] = s.optionId })
  ;(dish.specGroups || []).forEach((g: any) => {
    const id = map[g.id] || defaultOptionId(g)
    const opt = (g.options || []).find((o: any) => o.id === id)
    if (opt) price += opt.priceDelta || 0
  })
  return price
}

export function addToCart(dish: any, selections: { groupId: string; optionId: string }[], qty = 1) {
  const normalized = (dish.specGroups || []).map((g: any) => {
    const picked = selections.find((s) => s.groupId === g.id)
    return { groupId: g.id, optionId: (picked && picked.optionId) || defaultOptionId(g) }
  })
  const key = dish.id + '#' + normalized.map((s: any) => s.groupId + ':' + s.optionId).join('|')
  const specText = normalized.length
    ? normalized.map((s: any) => {
        const g = dish.specGroups.find((x: any) => x.id === s.groupId)
        const o = (g.options || []).find((x: any) => x.id === s.optionId)
        return (o && o.name) || ''
      }).join(' / ')
    : '默认规格'
  const items = loadCart()
  const idx = items.findIndex((i) => i.key === key)
  if (idx >= 0) items[idx].qty = Math.min(99, items[idx].qty + qty)
  else {
    items.push({
      key,
      dishId: dish.id,
      categoryId: dish.categoryId,
      name: dish.name,
      image: dish.image,
      specText,
      selections: normalized,
      unitPrice: unitPrice(dish, normalized),
      qty
    })
  }
  saveCart(items)
  return items
}

export function cartCount(items = loadCart()) {
  return items.reduce((s, i) => s + i.qty, 0)
}

export function cartAmount(items = loadCart()) {
  return items.reduce((s, i) => s + i.unitPrice * i.qty, 0)
}
