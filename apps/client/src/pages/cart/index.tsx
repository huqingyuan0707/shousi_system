import { useState } from 'react'
import { View, Text, Button } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { formatMoney, requireLogin } from '../../services/api'
import { cartAmount, loadCart, saveCart } from '../../services/cart'

export default function CartPage() {
  const [items, setItems] = useState(loadCart())
  useDidShow(() => setItems(loadCart()))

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

  return (
    <View className='page'>
      {!items.length ? <View className='empty'>购物车是空的，去点几道寿司吧</View> : items.map((i) => (
        <View className='card' key={i.key}>
          <View>{i.name}</View>
          <View className='muted tiny'>{i.specText}</View>
          <View className='row'>
            <Text className='price'>{formatMoney(i.unitPrice)}</Text>
            <View>
              <Text onClick={() => change(i.key, -1)}>－</Text>
              <Text> {i.qty} </Text>
              <Text onClick={() => change(i.key, 1)}>＋</Text>
            </View>
          </View>
        </View>
      ))}
      <View className='footer-bar'>
        <Text className='price'>{formatMoney(cartAmount(items))}</Text>
        <Button className='btn' onClick={checkout}>去结算</Button>
      </View>
    </View>
  )
}
