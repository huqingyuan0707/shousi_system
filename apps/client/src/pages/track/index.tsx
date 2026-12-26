import { useState } from 'react'
import { View } from '@tarojs/components'
import Taro, { useDidShow, useRouter } from '@tarojs/taro'
import { api, requireLogin } from '../../services/api'

const STEPS = ['已下单', '已支付', '商家接单', '配送中', '预计送达', '已收货']

export default function TrackPage() {
  const { orderNo } = useRouter().params
  const [order, setOrder] = useState<any>(null)
  useDidShow(() => {
    if (!requireLogin('/pages/track/index?orderNo=' + orderNo)) return
    api.order(orderNo || '').then(setOrder)
  })
  if (!order) return <View className='page'>加载中…</View>
  const idx = order.status === 'COMPLETED' ? 5 : order.status === 'DELIVERING' ? 3 : order.paidAt ? 2 : 0
  return (
    <View className='page'>
      {STEPS.map((s, i) => (
        <View className='card' key={s}>{i <= idx ? '● ' : '○ '}{s}</View>
      ))}
    </View>
  )
}
