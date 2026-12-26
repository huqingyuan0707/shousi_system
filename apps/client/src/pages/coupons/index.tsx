import { useState } from 'react'
import { View, Text } from '@tarojs/components'
import Taro, { useDidShow, useRouter } from '@tarojs/taro'
import { api, formatMoney, requireLogin } from '../../services/api'

export default function CouponsPage() {
  const select = useRouter().params.select
  const [list, setList] = useState<any[]>([])
  useDidShow(() => {
    if (!requireLogin('/pages/coupons/index')) return
    api.coupons().then((d) => setList(d.coupons || [])).catch((e) => Taro.showToast({ title: e.message, icon: 'none' }))
  })
  return (
    <View className='page'>
      {list.map((c) => (
        <View className='card' key={c.id} onClick={() => {
          if (select && c.state === 'available') {
            Taro.setStorageSync('shousi:coupon', c.id)
            Taro.navigateBack()
          }
        }}>
          <View className='row'><Text className='price'>{formatMoney(c.amount)}</Text><Text>{c.state === 'available' ? '可用' : c.state === 'used' ? '已使用' : '已过期'}</Text></View>
          <View>{c.title}</View>
          <View className='muted tiny'>{c.thresholdText} · {c.scope} · 至 {c.validUntil}</View>
        </View>
      ))}
    </View>
  )
}
