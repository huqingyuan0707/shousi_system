import { useEffect, useState } from 'react'
import { View, Text, Image, Button } from '@tarojs/components'
import Taro, { useRouter } from '@tarojs/taro'
import { api, dishImage, formatMoney, getToken } from '../../services/api'
import { addToCart, defaultOptionId, unitPrice } from '../../services/cart'
import Icon from '../../components/Icon'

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

  if (!dish) {
    return (
      <View className='page'>
        <View className='empty'>
          <View className='seal'>鮨</View>
          <View className='empty-title'>加载中…</View>
        </View>
      </View>
    )
  }

  async function toggleFav() {
    if (!getToken()) return Taro.navigateTo({ url: '/pages/login/index' })
    if (dish.favorite) await api.removeFavorite(dish.id)
    else await api.addFavorite(dish.id)
    setDish({ ...dish, favorite: !dish.favorite })
  }

  function add() {
    if (dish.onSale === false) return Taro.showToast({ title: '商品已下架', icon: 'none' })
    if (dish.soldOut || (dish.stockRemaining || 0) <= 0) return Taro.showToast({ title: '商品已售罄', icon: 'none' })
    const selections = Object.keys(sel).map((groupId) => ({ groupId, optionId: sel[groupId] }))
    addToCart(dish, selections, qty)
    Taro.showToast({ title: '已加入购物车', icon: 'success' })
  }

  const selections = Object.keys(sel).map((groupId) => ({ groupId, optionId: sel[groupId] }))
  const currentUnit = unitPrice(dish, selections)
  const unavailable = dish.onSale === false || dish.soldOut || (dish.stockRemaining || 0) <= 0

  return (
    <View className='dish-detail'>
      <View className='detail-hero'>
        <Image className='detail-hero-img' src={dishImage(dish.image)} mode='aspectFill' />
        <View className='hero-shade' />
        <View className='float-btn' onClick={() => Taro.navigateBack()}>
          <Icon name='chevron-left' />
        </View>
        <View className={dish.favorite ? 'float-pill on' : 'float-pill'} onClick={toggleFav}>
          <Icon name={dish.favorite ? 'heart-fill' : 'heart'} />
          <Text>{dish.favorite ? '已收藏' : '收藏'}</Text>
        </View>
      </View>

      <View className='detail-body'>
        <View className='detail-head'>
          <View className='row'>
            <Text className='detail-name'>{dish.name}</Text>
          </View>
          <View className='detail-meta'>
            {dish.rating ? <Text className='rating'><Icon name='star-fill' />{dish.rating}</Text> : null}
            <Text>月售 {dish.sales || 0}</Text>
            {dish.priceUnit ? <Text>按{dish.priceUnit}计价</Text> : null}
          </View>
          <View className='detail-price'>
            <Text className='yen'>¥</Text>
            <Text>{(currentUnit / 100).toFixed(2)}</Text>
            {dish.hasExtraPrice ? <Text className='from'>起</Text> : null}
          </View>
          <Text className='detail-desc'>{dish.detailDesc || dish.desc}</Text>
          {dish.ingredients ? <Text className='detail-desc' style={{ marginTop: '10px', color: '#8b7f70' }}>原料 · {dish.ingredients}</Text> : null}
          {(dish.tags || []).length ? (
            <View className='detail-tags'>
              {(dish.tags || []).map((tag: string) => <Text key={tag} className='tag'>{tag}</Text>)}
            </View>
          ) : null}
        </View>

        {(dish.specGroups || []).map((g: any) => (
          <View className='detail-section' key={g.id}>
            <View className='spec-title'>{g.name}</View>
            <View className='spec-options'>
              {(g.options || []).map((o: any) => (
                <View
                  key={o.id}
                  className={sel[g.id] === o.id ? 'spec-option active' : 'spec-option'}
                  onClick={() => setSel({ ...sel, [g.id]: o.id })}
                >
                  <Text>{o.name}</Text>
                  {o.priceDelta ? <Text className='delta'>+{formatMoney(o.priceDelta)}</Text> : null}
                </View>
              ))}
            </View>
          </View>
        ))}

        <View className='detail-section qty-row'>
          <Text className='qty-label'>数量</Text>
          <View className='stepper'>
            <View className={qty <= 1 ? 'step-btn disabled' : 'step-btn'} onClick={() => setQty(Math.max(1, qty - 1))}>
              <Icon name='minus' />
            </View>
            <Text className='step-num'>{qty}</Text>
            <View className='step-btn plus' onClick={() => setQty(Math.min(99, qty + 1))}>
              <Icon name='plus' />
            </View>
          </View>
        </View>
      </View>

      <View className='detail-foot'>
        <View className='detail-foot-price'>
          <Text className='label'>合计</Text>
          <Text className='price'>{formatMoney(currentUnit * qty)}</Text>
        </View>
        <Button className={unavailable ? 'btn disabled' : 'btn'} onClick={add}>
          {unavailable ? (dish.onSale === false ? '已下架' : '已售罄') : '加入购物车'}
        </Button>
      </View>
    </View>
  )
}