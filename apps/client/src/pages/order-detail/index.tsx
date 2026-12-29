import { useState } from 'react'
import { View, Text, Image, Button } from '@tarojs/components'
import Taro, { useDidShow, useRouter } from '@tarojs/taro'
import { api, dishImage, formatMoney, requireLogin } from '../../services/api'
import { addToCart } from '../../services/cart'
import NavBar from '../../components/NavBar'
import Icon from '../../components/Icon'

export default function OrderDetailPage() {
  const { orderNo } = useRouter().params
  const [order, setOrder] = useState<any>(null)

  async function load() {
    if (!requireLogin('/pages/order-detail/index?orderNo=' + orderNo)) return
    setOrder(await api.order(orderNo || ''))
  }
  useDidShow(() => { load().catch((e) => Taro.showToast({ title: e.message, icon: 'none' })) })

  if (!order) {
    return (
      <View className='page'>
        <View className='empty'>
          <View className='seal'>单</View>
          <View className='empty-title'>加载中…</View>
        </View>
      </View>
    )
  }

  async function pay() {
    try {
      await api.pay(order.orderNo)
      load()
    } catch (e: any) {
      Taro.showToast({ title: e.message, icon: 'none' })
    }
  }
  async function cancel() {
    await api.cancel(order.orderNo)
    load()
  }
  function reorder() {
    const storeId = Taro.getStorageSync('shousi:store')
    api.menu(storeId).then((menu) => {
      ;(order.items || []).forEach((it: any) => {
        const dish = (menu.dishes || []).find((d: any) => d.id === it.dishId)
        if (dish && dish.onSale !== false && !dish.soldOut) addToCart(dish, it.selections || [], it.qty)
      })
      Taro.navigateTo({ url: '/pages/cart/index' })
    })
  }

  const showPickupCode = order.deliveryType === 'pickup' && ['PENDING_ACCEPT', 'MAKING', 'WAITING_PICKUP'].includes(order.status) && order.pickupCode
  const hasFooterActions = order.status === 'PENDING_PAY' || ['PENDING_ACCEPT', 'MAKING', 'WAITING_PICKUP'].includes(order.status) || order.status === 'COMPLETED'

  return (
    <View className='page subpage'>
      <NavBar title='订单详情' />

      <View className='status-banner'>
        <Text className='eyebrow'>ORDER STATUS</Text>
        <Text className='status-title'>{order.statusText}</Text>
        <Text className='status-no'>订单号 {order.orderNo}</Text>
        {showPickupCode ? (
          <View className='pickup-box'>
            <Text className='pk-label'>取餐码</Text>
            <Text className='pk-code'>{order.pickupCode}</Text>
          </View>
        ) : null}
      </View>

      <View className='card'>
        {order.deliveryType === 'pickup' ? (
          <>
            <View className='info-block-title'><Icon name='shop' />取餐信息</View>
            <View className='info-row'><Text className='info-label'>门店</Text><Text className='info-value'>{(order.pickupStore && order.pickupStore.name) || order.storeName}</Text></View>
            <View className='info-row'><Text className='info-label'>地址</Text><Text className='info-value'>{(order.pickupStore && order.pickupStore.address) || '-'}</Text></View>
            <View className='info-row'><Text className='info-label'>取餐时间</Text><Text className='info-value'>{order.pickupTime || '-'}</Text></View>
            <View className='info-row'><Text className='info-label'>联系人</Text><Text className='info-value'>{(order.contact && order.contact.name) || '-'} {(order.contact && order.contact.phone) || ''}</Text></View>
          </>
        ) : (
          <>
            <View className='info-block-title'><Icon name='location' />配送信息</View>
            <View className='info-row'><Text className='info-label'>收货人</Text><Text className='info-value'>{(order.address && order.address.name) || ''} {(order.address && order.address.phone) || ''}</Text></View>
            <View className='info-row'><Text className='info-label'>地址</Text><Text className='info-value'>{(order.address && order.address.detail) || '-'}</Text></View>
            <View className='info-row'><Text className='info-label'>配送时间</Text><Text className='info-value'>{order.deliveryTime || '-'}</Text></View>
          </>
        )}
        {order.remark ? <View className='info-row'><Text className='info-label'>备注</Text><Text className='info-value'>{order.remark}</Text></View> : null}
      </View>

      <View className='card'>
        <View className='card-title'><Icon name='bag' />商品明细</View>
        {(order.items || []).map((it: any) => (
          <View className='goods-line' key={it.key}>
            <Image className='thumb-sm' src={dishImage(it.image)} mode='aspectFill' />
            <View className='grow'>
              <View className='item-name'>{it.name}</View>
              <View className='item-sub'>{it.specText || '默认规格'} × {it.qty}</View>
            </View>
            <Text className='price'>{formatMoney(it.subtotal)}</Text>
          </View>
        ))}
        <View className='fee-list'>
          <View className='fee-row'><Text>商品小计</Text><Text>{formatMoney(order.goodsAmount)}</Text></View>
          {order.deliveryType === 'delivery' ? <View className='fee-row'><Text>配送费</Text><Text>{formatMoney(order.deliveryFee)}</Text></View> : null}
          {order.couponDiscount ? <View className='fee-row'><Text>优惠抵扣</Text><Text className='discount'>-{formatMoney(order.couponDiscount)}</Text></View> : null}
          <View className='fee-row total'><Text>实付</Text><Text className='price'>{formatMoney(order.totalAmount)}</Text></View>
        </View>
      </View>

      {order.deliveryType === 'delivery' ? (
        <Button className='btn ghost block' onClick={() => Taro.navigateTo({ url: '/pages/track/index?orderNo=' + order.orderNo })}>
          <Icon name='truck' />查看配送进度
        </Button>
      ) : null}

      {hasFooterActions ? (
        <View className='footer-bar order-bar'>
          {order.status === 'PENDING_PAY' ? <Button className='btn ghost' onClick={cancel}>取消订单</Button> : null}
          {order.status === 'PENDING_PAY' ? <Button className='btn' onClick={pay}>立即支付</Button> : null}
          {['PENDING_ACCEPT', 'MAKING', 'WAITING_PICKUP'].includes(order.status) ? <Button className='btn ghost' onClick={cancel}>取消订单</Button> : null}
          {order.status === 'COMPLETED' && !order.reviewed ? <Button className='btn' onClick={() => Taro.navigateTo({ url: '/pages/review/index?orderNo=' + order.orderNo })}>评价</Button> : null}
          {order.status === 'COMPLETED' && !order.afterSale ? <Button className='btn ghost' onClick={() => Taro.navigateTo({ url: '/pages/aftersale/index?orderNo=' + order.orderNo })}>申请售后</Button> : null}
          {['COMPLETED', 'CANCELLED', 'CLOSED'].includes(order.status) ? <Button className='btn' onClick={reorder}>再次下单</Button> : null}
        </View>
      ) : null}
    </View>
  )
}