import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { View, Text, Image, ScrollView } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { api, dishImage, formatMoney, getToken } from '../../services/api'
import { addToCart, cartAmount, cartCount, loadCart } from '../../services/cart'
import Icon from '../../components/Icon'
import './index.scss'

function dishStatusText(dish: any) {
  if (dish.onSale === false) return '已下架'
  if (dish.soldOut || (dish.stockRemaining || 0) <= 0) return '已售罄'
  if ((dish.stockRemaining || 0) <= 5) return '仅剩 ' + dish.stockRemaining + ' 份'
  return ''
}

function dishPriceText(dish: any) {
  return formatMoney(dish.unitPriceDefault || dish.price) + (dish.hasExtraPrice ? ' 起' : '')
}

function priceNode(dish: any) {
  const yuan = (Number(dish.unitPriceDefault || dish.price || 0) / 100).toFixed(2)
  return (
    <>
      <Text className='yen'>¥</Text>
      {yuan}
      {dish.hasExtraPrice ? <Text className='from'>起</Text> : null}
    </>
  )
}

export default function MenuPage() {
  const [active, setActive] = useState('')
  const [storeId, setStoreId] = useState<string>(String(Taro.getStorageSync('shousi:store') || ''))
  const [deliveryType, setDeliveryType] = useState<string>(String(Taro.getStorageSync('shousi:delivery') || 'delivery'))
  const [tick, setTick] = useState(0)

  const metaQuery = useQuery({ queryKey: ['meta', storeId], queryFn: () => api.meta(storeId) })
  const sid = storeId || (metaQuery.data && metaQuery.data.stores && metaQuery.data.stores[0] && metaQuery.data.stores[0].id) || ''
  const menuQuery = useQuery({
    queryKey: ['menu', sid],
    queryFn: () => api.menu(sid),
    enabled: !!sid
  })

  useEffect(() => {
    if (!storeId && sid) {
      setStoreId(sid)
      Taro.setStorageSync('shousi:store', sid)
    }
  }, [storeId, sid])

  useEffect(() => {
    const cats = (menuQuery.data && menuQuery.data.categories) || []
    if (!active && cats[0]) setActive(cats[0].id)
  }, [active, menuQuery.data])

  useDidShow(() => {
    setTick((n) => n + 1)
    setDeliveryType(String(Taro.getStorageSync('shousi:delivery') || 'delivery'))
    setStoreId(String(Taro.getStorageSync('shousi:store') || storeId))
    metaQuery.refetch()
    menuQuery.refetch()
  })

  const meta = metaQuery.data
  const dishes = (menuQuery.data && menuQuery.data.dishes) || []
  const categories = (menuQuery.data && menuQuery.data.categories) || []
  const error = (metaQuery.error || menuQuery.error) ? ((metaQuery.error || menuQuery.error) as any).message || '菜单加载失败' : ''
  const store = ((meta && meta.stores) || []).find((s: any) => s.id === storeId) || (meta && meta.store) || {}
  const rules = (meta && meta.rules) || { minOrderAmount: 1500, freeDeliveryThreshold: 3400 }
  const shown = dishes.filter((d: any) => !active || d.categoryId === active)
  const activeCat = categories.find((c: any) => c.id === active)
  const count = cartCount()
  const amount = cartAmount()
  const cartQty: Record<string, number> = {}
  loadCart().forEach((item) => { cartQty[item.dishId] = (cartQty[item.dishId] || 0) + item.qty })
  const deliverySupported = deliveryType !== 'delivery' || store.supportsDelivery !== false
  let notice = ''
  let noticeError = false
  if (deliveryType === 'pickup') {
    notice = '到店自取 · ' + (store.fullName || '鮨 · 松本') + ' · 营业 ' + (store.businessHours || '')
  } else if (!deliverySupported) {
    notice = '当前门店不支持配送，请切换门店或选择到店自取'
    noticeError = true
  } else {
    notice = '外卖配送 · 满 ' + (rules.minOrderAmount / 100) + ' 元起送 · 满 ' + (rules.freeDeliveryThreshold / 100) + ' 元免配送费'
  }

  useEffect(() => {
    if (deliveryType === 'delivery' && store.supportsDelivery === false) {
      setDeliveryType('pickup')
      Taro.setStorageSync('shousi:delivery', 'pickup')
    }
  }, [deliveryType, store.supportsDelivery])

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
      <View className='menu-hero'>
        <View className='hero-top'>
          <View className='brand-block'>
            <View className='brand-seal'>鮨</View>
            <View className='brand-text'>
              <Text className='brand-name'>松本</Text>
              <Text className='brand-sub'>SUSHI MATSUMOTO</Text>
            </View>
          </View>
          <View className='hero-actions'>
            {!getToken() ? (
              <Text className='hero-pill' onClick={() => Taro.navigateTo({ url: '/pages/login/index' })}>
                <Icon name='user' />登录
              </Text>
            ) : null}
            <Text className='hero-pill' onClick={() => Taro.navigateTo({ url: '/pages/stores/index' })}>
              <Icon name='shop' />门店
            </Text>
          </View>
        </View>

        <View className='store-line' onClick={() => Taro.navigateTo({ url: '/pages/stores/index' })}>
          <View className='left'>
            <Icon name='location' />
            <Text className='store-full'>{store.fullName || '鮨 · 松本'}</Text>
          </View>
          <Text className='hours'>{store.businessHours || '10:30 - 21:30'}</Text>
        </View>

        <View className='mode-tabs'>
          <View
            className={deliveryType === 'delivery' ? 'mode-tab active' : 'mode-tab'}
            onClick={() => {
              if (store.supportsDelivery === false) {
                Taro.showToast({ title: '当前门店不支持配送，请切换门店或选择到店自取', icon: 'none' })
                return
              }
              setDeliveryType('delivery')
              Taro.setStorageSync('shousi:delivery', 'delivery')
            }}
          >
            <Icon name='truck' />外卖配送
          </View>
          <View
            className={deliveryType === 'pickup' ? 'mode-tab active' : 'mode-tab'}
            onClick={() => { setDeliveryType('pickup'); Taro.setStorageSync('shousi:delivery', 'pickup') }}
          >
            <Icon name='bag' />到店自取
          </View>
        </View>

        <View className='hero-search' onClick={() => Taro.navigateTo({ url: '/pages/search/index' })}>
          <Icon name='search' />
          <Text>搜索寿司、刺身、卷物</Text>
        </View>

        {notice ? (
          <View className={noticeError ? 'hero-notice error' : 'hero-notice'}>
            <Icon name={noticeError ? 'info' : 'sparkle'} />
            <Text>{notice}</Text>
          </View>
        ) : null}
      </View>

      <View className='menu-body'>
        <ScrollView scrollY className='cats'>
          {categories.map((c: any) => (
            <View key={c.id} className={c.id === active ? 'cat active' : 'cat'} onClick={() => setActive(c.id)}>{c.name}</View>
          ))}
        </ScrollView>
        <ScrollView scrollY className='list'>
          {error ? <View className='empty'>{error}</View> : null}
          {!error && shown.length ? (
            <View className='list-head'>
              <Text className='list-title'>{(activeCat && activeCat.name) || '全部菜品'}</Text>
              <Text className='list-count'>{shown.length} 道</Text>
            </View>
          ) : null}
          {!shown.length && !error ? (
            <View className='empty'>
              <View className='seal'>鮨</View>
              <View className='empty-title'>该分类暂无商品</View>
              <View>换一个分类看看吧</View>
            </View>
          ) : null}
          {shown.map((d: any) => {
            const status = dishStatusText(d)
            const unavailable = d.onSale === false || d.soldOut
            return (
              <View key={d.id} className={unavailable ? 'dish off' : 'dish'} onClick={() => Taro.navigateTo({ url: '/pages/dish-detail/index?id=' + d.id })}>
                <View className='thumb-wrap'>
                  <Image className='thumb' src={dishImage(d.image)} mode='aspectFill' />
                  {status ? <View className='soldout-mask'>{status}</View> : null}
                </View>
                <View className='info'>
                  <View className='name-row'>
                    <Text className='name'>{d.name}</Text>
                    {d.badge ? <Text className='badge'>{d.badge}</Text> : null}
                  </View>
                  <Text className='dish-desc'>{d.desc}</Text>
                  <View className='dish-meta'>
                    {d.rating ? <Text className='rating'><Icon name='star-fill' />{d.rating}</Text> : null}
                    <Text>月售 {d.sales || 0}</Text>
                  </View>
                  <View className='dish-bottom'>
                    <Text className='dish-price'>{priceNode(d)}</Text>
                    {unavailable ? (
                      <Text className='add disabled' onClick={(e) => { e.stopPropagation(); onAdd(d) }}>{status}</Text>
                    ) : (
                      <View className='add-wrap'>
                        {cartQty[d.id] ? <Text className='pill'>{cartQty[d.id]}</Text> : null}
                        <Text className='add' onClick={(e) => { e.stopPropagation(); onAdd(d) }}>
                          <Icon name='plus' />
                        </Text>
                      </View>
                    )}
                  </View>
                </View>
              </View>
            )
          })}
          {!shown.length ? null : <View style={{ height: '40px' }} />}
        </ScrollView>
      </View>

      {count > 0 ? (
        <View className='cart-bar' onClick={() => Taro.navigateTo({ url: '/pages/cart/index' })}>
          <View className='cart-icon-wrap'>
            <Icon name='bag' />
            <Text className='cart-count'>{count}</Text>
          </View>
          <View className='cart-info'>
            <Text className='cart-label'>购物车 · {count} 件</Text>
            <Text className='cart-amount'>{formatMoney(amount)}</Text>
          </View>
          <View className='cart-go'>
            <Text>去结算</Text>
            <Icon name='arrow-right' />
          </View>
        </View>
      ) : null}
    </View>
  )
}