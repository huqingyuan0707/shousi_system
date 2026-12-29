import { useState } from 'react'
import { View, Text, Image } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { api, dishImage, formatMoney, requireLogin } from '../../services/api'
import NavBar from '../../components/NavBar'
import Icon from '../../components/Icon'

function dishPriceText(dish: any) {
  return formatMoney(dish.unitPriceDefault || dish.price) + (dish.hasExtraPrice ? ' 起' : '')
}

export default function FavoritesPage() {
  const [dishes, setDishes] = useState<any[]>([])
  useDidShow(() => {
    if (!requireLogin('/pages/favorites/index')) return
    api.favorites().then((d) => setDishes(d.dishes || [])).catch((e) => Taro.showToast({ title: e.message, icon: 'none' }))
  })
  return (
    <View className='page subpage'>
      <NavBar title='我的收藏' subtitle={dishes.length ? dishes.length + ' 道心头好' : ''} />
      {!dishes.length ? (
        <View className='empty'>
          <View className='seal'>藏</View>
          <View className='empty-title'>还没有收藏</View>
          <View>在菜品详情页点亮爱心，常点的都在这里</View>
        </View>
      ) : (
        <View className='fav-grid'>
          {dishes.map((d) => (
            <View className='card fav-tile' key={d.id} onClick={() => Taro.navigateTo({ url: '/pages/dish-detail/index?id=' + d.id })}>
              <Image className='fav-thumb' src={dishImage(d.image)} mode='aspectFill' />
              <Text className='fav-tile-name'>{d.name}</Text>
              <View className='fav-tile-foot'>
                <Text className='price fav-tile-price'>{dishPriceText(d)}</Text>
                <Icon name='arrow-right' className='fav-tile-arrow' />
              </View>
            </View>
          ))}
        </View>
      )}
    </View>
  )
}