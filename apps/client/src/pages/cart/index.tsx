import { useState } from 'react'
import { View, Text, Image, Button } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { api, dishImage, formatMoney, requireLogin } from '../../services/api'
import { cartAmount, loadCart, saveCart } from '../../services/cart'
import NavBar from '../../components/NavBar'
import Icon from '../../components/Icon'

export default function CartPage() {
  const [items, setItems] = useState(loadCart())
  const [rules, setRules] = useState<any>({ minOrderAmount: 1500, deliveryFee: 600, freeDeliveryThreshold: 3400 })
  const deliveryType = String(Taro.getStorageSync('shousi:delivery') || 'delivery')
  const storeId = String(Taro.getStorageSync('shousi:store') || '')

  useDidShow(() => {
    setItems(loadCart())
    api.meta(storeId).then((m) => setRules(m.rules || rules)).catch(() => {})
  })

  function change(key: string, delta: number) {
    const next = items.map((i) => i.key === key ? { ...i, qty: i.qty + delta } : i).filter((i) => i.qty > 0)
    saveCart(next)
    setItems(next)
  }

  function checkout() {
    if (!items.length) return Taro.showToast({ title: '购物车为空', icon: 'none' })
    if (!requireLogin('/pages/checkout/index')) return
    Taro.navigateTo({ url: '/pages/checkout/index' })
  }

  const goodsAmount = cartAmount(items)
  const minOrder = rules.minOrderAmount || 1500
  const freeAt = rules.freeDeliveryThreshold || 3400
  let hint = ''
  if (items.length && deliveryType === 'delivery') {
    if (goodsAmount < minOrder) hint = '外卖配送满 ' + (minOrder / 100) + ' 元起送，还差 ' + formatMoney(minOrder - goodsAmount).replace('¥', '') + ' 元'
    else if (goodsAmount < freeAt) hint = '满 ' + (freeAt / 100) + ' 元免配送费，还差 ' + formatMoney(freeAt - goodsAmount)
    else hint = '已满足满 ' + (freeAt / 100) + ' 元免配送费'
  } else if (items.length) {
    hint = '到店自取免配送费'
  }

  return (
    <View className='page subpage'>
      <NavBar title='购物车' subtitle={items.length ? '已选 ' + items.reduce((s, i) => s + i.qty, 0) + ' 件' : ''} />

      {!items.length ? (
        <View className='empty'>
          <View className='seal'>空</View>
          <View className='empty-title'>购物车是空的</View>
          <View>去点几道寿司吧</View>
          <Button className='btn' onClick={() => Taro.switchTab({ url: '/pages/menu/index' })}>去点餐</Button>
        </View>
      ) : (
        <>
          {hint ? (
            <View className='cart-tip'>
              <Icon name={deliveryType === 'delivery' ? 'truck' : 'bag'} />
              <Text>{hint}</Text>
            </View>
          ) : null}

          {items.map((i) => (
            <View className='card cart-item' key={i.key}>
              <Image className='cart-thumb' src={dishImage(i.image)} mode='aspectFill' />
              <View className='grow'>
                <Text className='cart-name'>{i.name}</Text>
                <Text className='cart-spec'>{i.specText}</Text>
                <View className='cart-line'>
                  <Text className='price'>{formatMoney(i.unitPrice)}</Text>
                  <View className='stepper'>
                    <View className='step-btn' onClick={() => change(i.key, -1)}><Icon name='minus' /></View>
                    <Text className='step-num'>{i.qty}</Text>
                    <View className='step-btn plus' onClick={() => change(i.key, 1)}><Icon name='plus' /></View>
                  </View>
                </View>
              </View>
            </View>
          ))}

          <View className='footer-bar'>
            <View className='footer-total'>
              <Text className='label'>{deliveryType === 'delivery' ? '商品小计 · 不含配送费' : '商品合计 · 到店自取'}</Text>
              <Text className='price'>{formatMoney(goodsAmount)}</Text>
            </View>
            <Button className='btn' onClick={checkout}>去结算</Button>
          </View>
        </>
      )}
    </View>
  )
}