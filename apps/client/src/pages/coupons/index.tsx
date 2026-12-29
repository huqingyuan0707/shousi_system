import { useState } from 'react'
import { View, Text } from '@tarojs/components'
import Taro, { useDidShow, useRouter } from '@tarojs/taro'
import { api, requireLogin } from '../../services/api'
import NavBar from '../../components/NavBar'
import Icon from '../../components/Icon'

function yuanText(fen: number) {
  const n = Number(fen || 0) / 100
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0+$/, '').replace(/\.$/, '')
}

function stateLabel(state: string) {
  if (state === 'available') return '可使用'
  if (state === 'used') return '已使用'
  return '已过期'
}

export default function CouponsPage() {
  const select = useRouter().params.select
  const [list, setList] = useState<any[]>([])
  useDidShow(() => {
    if (!requireLogin('/pages/coupons/index')) return
    api.coupons().then((d) => setList(d.coupons || [])).catch((e) => Taro.showToast({ title: e.message, icon: 'none' }))
  })
  return (
    <View className='page subpage'>
      <NavBar title='优惠券' subtitle={select ? '选择本单使用的优惠券' : ''} />

      {!list.length ? (
        <View className='empty'>
          <View className='seal'>券</View>
          <View className='empty-title'>暂无优惠券</View>
          <View>关注门店活动，好券不错过</View>
        </View>
      ) : null}

      {list.map((c) => {
        const disabled = c.state !== 'available'
        return (
          <View
            className={disabled ? 'coupon disabled' : 'coupon'}
            key={c.id}
            onClick={() => {
              if (select && c.state === 'available') {
                Taro.setStorageSync('shousi:coupon', c.id)
                Taro.navigateBack()
              }
            }}
          >
            <View className='coupon-left'>
              <Text className='amount'><Text className='yen'>¥</Text>{yuanText(c.amount)}</Text>
              <Text className='threshold'>{c.thresholdText || ''}</Text>
            </View>
            <View className='coupon-right'>
              <Text className='coupon-title'>{c.title}</Text>
              <Text className='coupon-sub'>{c.scope} · 有效期至 {c.validUntil}</Text>
              <Text className={c.state === 'available' ? 'coupon-state available' : 'coupon-state'}>
                {c.state === 'available' && select ? '点击使用' : stateLabel(c.state)}
              </Text>
            </View>
          </View>
        )
      })}

      {list.some((c) => c.state === 'available') ? (
        <View className='muted tiny' style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', padding: '10px 0 0' }}>
          <Icon name='info' />下单结算时可在确认订单页使用
        </View>
      ) : null}
    </View>
  )
}