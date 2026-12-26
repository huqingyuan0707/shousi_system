import { useEffect, useState } from 'react'
import { View, Text, Image, Button } from '@tarojs/components'
import Taro, { useRouter } from '@tarojs/taro'
import { api, dishImage, formatMoney, getToken } from '../../services/api'
import { addToCart, defaultOptionId, unitPrice } from '../../services/cart'

export default function DishDetailPage() {
  const { id } = useRouter().params
  const [dish, setDish] = useState<any>(null)
  const [sel, setSel] = useState<Record<string, string>>({})
  const [qty, setQty] = useState(1)

  useEffect(() => {
    const storeId = Taro.getStorageSync('shousi:store')
    api.menu(storeId).then((menu) => {
      const found = (menu.dishes || []).find((d: any) => d.id === id)
      setDish(found)
      const next: Record<string, string> = {}
      ;((found && found.specGroups) || []).forEach((g: any) => { next[g.id] = defaultOptionId(g) })
      setSel(next)
    })
  }, [id])

  if (!dish) return <View className='page'>加载中…</View>

  async function toggleFav() {
    if (!getToken()) return Taro.navigateTo({ url: '/pages/login/index' })
    if (dish.favorite) await api.removeFavorite(dish.id)
    else await api.addFavorite(dish.id)
    setDish({ ...dish, favorite: !dish.favorite })
  }

  function add() {
    const selections = Object.keys(sel).map((groupId) => ({ groupId, optionId: sel[groupId] }))
    addToCart(dish, selections, qty)
    Taro.showToast({ title: '已加入购物车', icon: 'success' })
  }

  return (
    <View className='page'>
      <Image src={dishImage(dish.image)} mode='aspectFill' style={{ width: '100%', height: '420px', borderRadius: '20px' }} />
      <View className='card'>
        <View className='row'><Text>{dish.name}</Text><Text onClick={toggleFav}>{dish.favorite ? '已收藏' : '收藏'}</Text></View>
        <View className='muted'>{dish.detailDesc || dish.desc}</View>
        <View className='price'>{formatMoney(unitPrice(dish, Object.keys(sel).map((groupId) => ({ groupId, optionId: sel[groupId] }))))}</View>
      </View>
      {(dish.specGroups || []).map((g: any) => (
        <View className='card' key={g.id}>
          <View>{g.name}</View>
          {(g.options || []).map((o: any) => (
            <Text key={o.id} className={sel[g.id] === o.id ? 'chip active' : 'chip'} onClick={() => setSel({ ...sel, [g.id]: o.id })} style={{ marginRight: '12px' }}>
              {o.name}{o.priceDelta ? ' +' + formatMoney(o.priceDelta) : ''}
            </Text>
          ))}
        </View>
      ))}
      <View className='card row'>
        <Text>数量</Text>
        <View>
          <Text onClick={() => setQty(Math.max(1, qty - 1))}>－</Text>
          <Text> {qty} </Text>
          <Text onClick={() => setQty(Math.min(99, qty + 1))}>＋</Text>
        </View>
      </View>
      <Button className='btn block' onClick={add}>加入购物车</Button>
    </View>
  )
}
