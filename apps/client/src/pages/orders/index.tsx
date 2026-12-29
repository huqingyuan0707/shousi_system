import { useState } from 'react'
import { View, Text, Image, Button } from '@tarojs/components'
import Taro, { useDidShow, useReachBottom } from '@tarojs/taro'
import { api, dishImage, formatMoney, requireLogin } from '../../services/api'
import Icon from '../../components/Icon'

const FILTERS = [
  { id: 'all', name: '全部' },
  { id: 'pending', name: '待付款' },
  { id: 'awaiting', name: '待取餐' },
  { id: 'delivering', name: '配送中' },
  { id: 'done', name: '已完成' },
  { id: 'closed', name: '已取消' }
]

function statusClass(status: string) {
  if (status === 'PENDING_PAY') return 'status-tag pay'
  if (['PENDING_ACCEPT', 'MAKING', 'WAITING_PICKUP', 'DELIVERING'].includes(status)) return 'status-tag active'
  if (status === 'COMPLETED') return 'status-tag done'
  return 'status-tag closed'
}

export default function OrdersPage() {
  const [filter, setFilter] = useState('all')
  const [orders, setOrders] = useState<any[]>([])
  const [page, setPage] = useState(1)
  const [hasMore, setHasMore] = useState(false)

  async function load(nextPage = 1, nextFilter = filter) {
    if (!requireLogin('/pages/orders/index')) return
    const data = await api.orders(nextFilter, nextPage)
    setOrders(nextPage === 1 ? data.orders : orders.concat(data.orders || []))
    setHasMore(!!data.hasMore)
    setPage(nextPage)
  }

  useDidShow(() => { load(1, filter).catch((e) => Taro.showToast({ title: e.message, icon: 'none' })) })
  useReachBottom(() => { if (hasMore) load(page + 1, filter) })

  return (
    <View className='page orders-page'>
      <View className='page-head'>
        <Text className='eyebrow'>MY ORDERS</Text>
        <Text className='page-title'>我的订单</Text>
        <Text className='page-sub'>每一份现握，都值得等待</Text>
      </View>

      <View className='filter-row'>
        {FILTERS.map((f) => (
          <Text key={f.id} className={filter === f.id ? 'chip active' : 'chip'} onClick={() => { setFilter(f.id); load(1, f.id) }}>{f.name}</Text>
        ))}
      </View>

      {!orders.length ? (
        <View className='empty'>
          <View className='seal'>单</View>
          <View className='empty-title'>暂无订单</View>
          <View>去挑几贯师傅现握的寿司吧</View>
          <Button className='btn' onClick={() => Taro.switchTab({ url: '/pages/menu/index' })}>去点餐</Button>
        </View>
      ) : orders.map((o) => {
        const first = (o.items || [])[0] || {}
        return (
          <View className='card order-card' key={o.orderNo} onClick={() => Taro.navigateTo({ url: '/pages/order-detail/index?orderNo=' + o.orderNo })}>
            <View className='order-card-top'>
              <View className='order-store'>
                <Icon name='shop' />
                <Text className='ellipsis'>{o.storeName}</Text>
              </View>
              <Text className={statusClass(o.status)}>{o.statusText}</Text>
            </View>
            <View className='order-body'>
              <Image className='order-thumb' src={dishImage(first.image)} mode='aspectFill' />
              <View className='order-goods'>
                <View className='order-goods-name'>
                  {first.name || '菜品'}{o.count > 1 ? ' 等 ' + o.count + ' 件' : ''}
                </View>
                <View className='order-goods-sub'>{first.specText || o.orderNo}</View>
              </View>
              <Text className='order-price'>{formatMoney(o.totalAmount)}</Text>
            </View>
            <View className='order-foot'>
              <Text>{o.orderNo}</Text>
              <Text className='more'>查看详情<Icon name='chevron-right' /></Text>
            </View>
          </View>
        )
      })}
      {hasMore ? <View className='muted tiny' style={{ textAlign: 'center', padding: '20px 0' }}>上拉加载更多</View> : null}
    </View>
  )
}