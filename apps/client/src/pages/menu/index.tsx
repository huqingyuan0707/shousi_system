import { useEffect, useState } from 'react'
import { View, Text, Image, ScrollView } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { api, dishImage, formatMoney, getToken } from '../../services/api'
import { addToCart, cartAmount, cartCount, loadCart } from '../../services/cart'
import './index.scss'

export default function MenuPage() {
  const [meta, setMeta] = useState<any>(null)
  const [dishes, setDishes] = useState<any[]>([])
  const [categories, setCategories] = useState<any[]>([])
  const [active, setActive] = useState('')
  const [storeId, setStoreId] = useState(Taro.getStorageSync('shousi:store') || '')
  const [deliveryType, setDeliveryType] = useState(Taro.getStorageSync('shousi:delivery') || 'delivery')
  const [error, setError] = useState('')
  const [tick, setTick] = useState(0)

  async function load() {
    try {
      const m = await api.meta(storeId)
      const sid = storeId || (m.stores && m.stores[0] && m.stores[0].id)
      if (!storeId && sid) {
        setStoreId(sid)
        Taro.setStorageSync('shousi:store', sid)
      }
      const menu = await api.menu(sid)
      setMeta(m)
      setCategories(menu.categories || [])
      setDishes(menu.dishes || [])
      setActive((menu.categories && menu.categories[0] && menu.categories[0].id) || '')
      setError('')
    } catch (e: any) {
      setError(e.message || '菜单加载失败')
    }
  }

  useEffect(() => { load() }, [storeId])
  useDidShow(() => { setTick((n) => n + 1) })

  const store = ((meta && meta.stores) || []).find((s: any) => s.id === storeId) || (meta && meta.store) || {}
  const shown = dishes.filter((d) => !active || d.categoryId === active)
  const count = cartCount()
  const amount = cartAmount()

  function onAdd(dish: any) {
    if (dish.onSale === false) return Taro.showToast({ title: '商品已下架', icon: 'none' })
    if (dish.soldOut) return Taro.showToast({ title: '商品已售罄', icon: 'none' })
    if (dish.needsSpecSelection) {
      Taro.navigateTo({ url: '/pages/dish-detail/index?id=' + dish.id })
      return
    }
    addToCart(dish, [], 1)
    setTick(tick + 1)
    Taro.showToast({ title: '已加入购物车', icon: 'success' })
  }

  return (
    <View className='menu-page'>
      {error ? <View className='empty'>{error}</View> : null}
      <View className='menu-header'>
        <View className='row' onClick={() => Taro.navigateTo({ url: '/pages/stores/index' })}>
          <Text className='store-name'>{store.fullName || '鮨 · 松本'}</Text>
          <Text className='muted'>{store.businessHours}</Text>
        </View>
        <View className='type-row'>
          <Text className={deliveryType === 'pickup' ? 'chip active' : 'chip'} onClick={() => { setDeliveryType('pickup'); Taro.setStorageSync('shousi:delivery', 'pickup') }}>到店自取</Text>
          <Text className={deliveryType === 'delivery' ? 'chip active' : 'chip'} onClick={() => { setDeliveryType('delivery'); Taro.setStorageSync('shousi:delivery', 'delivery') }}>外卖配送</Text>
          {!getToken() ? <Text className='muted' onClick={() => Taro.navigateTo({ url: '/pages/login/index' })}>去登录</Text> : null}
        </View>
        <View className='search' onClick={() => Taro.navigateTo({ url: '/pages/search/index' })}>搜索寿司、刺身、卷物</View>
      </View>
      <View className='menu-body'>
        <ScrollView scrollY className='cats'>
          {categories.map((c) => (
            <View key={c.id} className={c.id === active ? 'cat active' : 'cat'} onClick={() => setActive(c.id)}>{c.name}</View>
          ))}
        </ScrollView>
        <ScrollView scrollY className='list'>
          {shown.map((d) => (
            <View key={d.id} className='dish' onClick={() => Taro.navigateTo({ url: '/pages/dish-detail/index?id=' + d.id })}>
              <Image className='thumb' src={dishImage(d.image)} mode='aspectFill' />
              <View className='info'>
                <Text className='name'>{d.name}</Text>
                <Text className='muted tiny'>{d.desc}</Text>
                <View className='row'>
                  <Text className='price'>{formatMoney(d.unitPriceDefault || d.price)}</Text>
                  <Text className='add' onClick={(e) => { e.stopPropagation(); onAdd(d) }}>＋</Text>
                </View>
              </View>
            </View>
          ))}
        </ScrollView>
      </View>
      {count > 0 ? (
        <View className='cart-bar' onClick={() => Taro.navigateTo({ url: '/pages/cart/index' })}>
          <Text>购物车 {count} 件</Text>
          <Text>{formatMoney(amount)}</Text>
        </View>
      ) : null}
    </View>
  )
}
