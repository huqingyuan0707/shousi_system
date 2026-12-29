import { useState } from 'react'
import { View, Text, Button } from '@tarojs/components'
import Taro, { useDidShow, useRouter } from '@tarojs/taro'
import { api, requireLogin } from '../../services/api'
import NavBar from '../../components/NavBar'
import Icon from '../../components/Icon'

const STEPS = ['已下单', '已支付', '商家接单', '配送中', '预计送达', '已收货']

function trackIndex(order: any) {
  if (order.status === 'COMPLETED') return 5
  if (order.status === 'DELIVERING') return 4
  if (order.status === 'MAKING' || order.status === 'WAITING_PICKUP') return 2
  if (order.paidAt) return 1
  return 0
}

export default function TrackPage() {
  const { orderNo } = useRouter().params
  const [order, setOrder] = useState<any>(null)
  useDidShow(() => {
    if (!requireLogin('/pages/track/index?orderNo=' + orderNo)) return
    api.order(orderNo || '').then(setOrder)
  })
  if (!order) {
    return (
      <View className='page'>
        <View className='empty'>
          <View className='seal'>送</View>
          <View className='empty-title'>加载中…</View>
        </View>
      </View>
    )
  }
  const idx = trackIndex(order)
  return (
    <View className='page subpage'>
      <NavBar title='配送进度' subtitle={order.orderNo} />
      <View className='card track-card'>
        <View className='card-title'><Icon name='truck' />{order.statusText}</View>
        {STEPS.map((s, i) => (
          <View className={i < idx ? 'track-step done' : (i === idx ? 'track-step done current' : 'track-step')} key={s}>
            <View className='track-dot'>{i < idx ? <Icon name='check' /> : null}</View>
            <Text className='track-name'>{s}</Text>
          </View>
        ))}
      </View>
      <Button className='btn ghost block' onClick={() => Taro.navigateTo({ url: '/pages/order-detail/index?orderNo=' + order.orderNo })}>查看订单详情</Button>
    </View>
  )
}