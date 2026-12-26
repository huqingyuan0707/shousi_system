import { useState } from 'react'
import { View } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { api, formatMoney, requireLogin } from '../../services/api'

export default function FavoritesPage() {
  const [dishes, setDishes] = useState<any[]>([])
  useDidShow(() => {
    if (!requireLogin('/pages/favorites/index')) return
    api.favorites().then((d) => setDishes(d.dishes || [])).catch((e) => Taro.showToast({ title: e.message, icon: 'none' }))
  })
  return (
    <View className='page'>
      {!dishes.length ? <View className='empty'>还没有收藏</View> : dishes.map((d) => (
        <View className='card' key={d.id} onClick={() => Taro.navigateTo({ url: '/pages/dish-detail/index?id=' + d.id })}>
          <View>{d.name}</View>
          <View className='price'>{formatMoney(d.price)}</View>
        </View>
      ))}
    </View>
  )
}
