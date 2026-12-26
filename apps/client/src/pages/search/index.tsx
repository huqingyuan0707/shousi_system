import { useEffect, useState } from 'react'
import { View, Input } from '@tarojs/components'
import Taro from '@tarojs/taro'
import { api, formatMoney } from '../../services/api'

export default function SearchPage() {
  const [q, setQ] = useState('')
  const [dishes, setDishes] = useState<any[]>([])
  useEffect(() => {
    api.menu(Taro.getStorageSync('shousi:store')).then((m) => setDishes(m.dishes || []))
  }, [])
  const shown = dishes.filter((d) => !q || (d.name + d.desc).indexOf(q) >= 0)
  return (
    <View className='page'>
      <Input className='input' value={q} placeholder='搜索菜品' onInput={(e) => setQ(e.detail.value)} />
      {shown.map((d) => (
        <View className='card' key={d.id} onClick={() => Taro.navigateTo({ url: '/pages/dish-detail/index?id=' + d.id })}>
          <View>{d.name}</View>
          <View className='price'>{formatMoney(d.price)}</View>
        </View>
      ))}
    </View>
  )
}
