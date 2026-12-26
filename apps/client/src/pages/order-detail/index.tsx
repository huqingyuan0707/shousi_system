import { useState } from 'react'
import { View, Text, Button } from '@tarojs/components'
import Taro, { useDidShow, useRouter } from '@tarojs/taro'
import { api, formatMoney, requireLogin } from '../../services/api'
import { addToCart } from '../../services/cart'

export default function OrderDetailPage() {
  const { orderNo } = useRouter().params
  const [order, setOrder] = useState<any>(null)

  async function load() {
    if (!requireLogin('/pages/order-detail/index?orderNo=' + orderNo)) return
    setOrder(await api.order(orderNo || ''))
  }
  useDidShow(() => { load().catch((e) => Taro.showToast({ title: e.message, icon: 'none' })) })

  if (!order) return <View className='page'>加载中…</View>

  async function pay() {
    try {
      await api.pay(order.orderNo)
      load()
    } catch (e: any) {
      Taro.showToast({ title: e.message, icon: 'none' })
    }
  }
  async function cancel() {
    await api.cancel(order.orderNo)
    load()
  }
  function reorder() {
    const storeId = Taro.getStorageSync('shousi:store')
    api.menu(storeId).then((menu) => {
      ;(order.items || []).forEach((it: any) => {
        const dish = (menu.dishes || []).find((d: any) => d.id === it.dishId)
        if (dish && dish.onSale !== false && !dish.soldOut) addToCart(dish, it.selections || [], it.qty)
      })
      Taro.navigateTo({ url: '/pages/cart/index' })
    })
  }

  return (
    <View className='page'>
      <View className='card'>
        <View>{order.statusText}</View>
        <View className='muted tiny'>{order.orderNo}</View>
        {order.pickupCode ? <View>取餐码 {order.pickupCode}</View> : null}
      </View>
      <View className='card'>
        {(order.items || []).map((it: any) => (
          <View className='row' key={it.key}><Text>{it.name} x{it.qty}</Text><Text>{formatMoney(it.subtotal)}</Text></View>
        ))}
        <View className='row'><Text>实付</Text><Text className='price'>{formatMoney(order.totalAmount)}</Text></View>
      </View>
      {order.deliveryType === 'delivery' ? (
        <Button className='btn ghost block' onClick={() => Taro.navigateTo({ url: '/pages/track/index?orderNo=' + order.orderNo })}>查看配送进度</Button>
      ) : null}
      <View className='footer-bar'>
        {order.status === 'PENDING_PAY' ? <Button className='btn ghost' onClick={cancel}>取消订单</Button> : null}
        {order.status === 'PENDING_PAY' ? <Button className='btn' onClick={pay}>立即支付</Button> : null}
        {['PENDING_ACCEPT', 'MAKING', 'WAITING_PICKUP'].includes(order.status) ? <Button className='btn ghost' onClick={cancel}>取消订单</Button> : null}
        {order.status === 'COMPLETED' && !order.reviewed ? <Button className='btn' onClick={() => Taro.navigateTo({ url: '/pages/review/index?orderNo=' + order.orderNo })}>评价</Button> : null}
        {order.status === 'COMPLETED' && !order.afterSale ? <Button className='btn ghost' onClick={() => Taro.navigateTo({ url: '/pages/aftersale/index?orderNo=' + order.orderNo })}>申请售后</Button> : null}
        {['COMPLETED', 'CANCELLED', 'CLOSED'].includes(order.status) ? <Button className='btn' onClick={reorder}>再次下单</Button> : null}
      </View>
    </View>
  )
}
