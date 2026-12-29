import { useEffect, useState } from 'react'
import { View, Text, Input, Image } from '@tarojs/components'
import Taro from '@tarojs/taro'
import { api, dishImage, formatMoney } from '../../services/api'
import NavBar from '../../components/NavBar'
import Icon from '../../components/Icon'

function dishPriceText(dish: any) {
  return formatMoney(dish.unitPriceDefault || dish.price) + (dish.hasExtraPrice ? ' 起' : '')
}

export default function SearchPage() {
  const [q, setQ] = useState('')
  const [dishes, setDishes] = useState<any[]>([])
  useEffect(() => {
    api.menu(Taro.getStorageSync('shousi:store')).then((m) => setDishes(m.dishes || []))
  }, [])
  const shown = dishes.filter((d) => !q || (d.name + d.desc).indexOf(q) >= 0)
  return (
    <View className='page subpage'>
      <NavBar title='搜索' />
      <View className='search-head'>
        <View className='search-box'>
          <Icon name='search' />
          <Input className='search-input' value={q} placeholder='搜索寿司、刺身、卷物' onInput={(e) => setQ(e.detail.value)} />
          {q ? <View className='search-clear' onClick={() => setQ('')}><Icon name='close' /></View> : null}
        </View>
      </View>

      {q && !shown.length ? (
        <View className='empty'>
          <View className='seal'>搜</View>
          <View className='empty-title'>没有找到相关菜品</View>
          <View>换个关键词试试，例如「三文鱼」「手卷」</View>
        </View>
      ) : (
        <>
          <View className='search-list-title'>
            <Icon name={q ? 'search' : 'sparkle'} />
            <Text>{q ? '找到 ' + shown.length + ' 道相关菜品' : '全部菜品 · ' + shown.length + ' 道'}</Text>
          </View>
          {shown.map((d) => (
            <View className='card search-item' key={d.id} onClick={() => Taro.navigateTo({ url: '/pages/dish-detail/index?id=' + d.id })}>
              <View className='goods-line'>
                <Image className='thumb-md' src={dishImage(d.image)} mode='aspectFill' />
                <View className='grow'>
                  <View className='item-name'>{d.name}</View>
                  <View className='item-sub'>{d.desc}</View>
                  <View className='search-item-price'>
                    <Text className='price'>{dishPriceText(d)}</Text>
                    <Icon name='chevron-right' className='co-arrow' />
                  </View>
                </View>
              </View>
            </View>
          ))}
        </>
      )}
    </View>
  )
}