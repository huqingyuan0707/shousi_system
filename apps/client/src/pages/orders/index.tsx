import { useState } from 'react'
import { View, Text } from '@tarojs/components'
import Taro, { useDidShow, useReachBottom } from '@tarojs/taro'
import { api, formatMoney, requireLogin } from '../../services/api'

const FILTERS = [
  { id: 'all', name: '全部' },
  { id: 'pending', name: '待付款' },
  { id: 'awaiting', name: '待取餐' },
  { id: 'delivering', name: '配送中' },
  { id: 'done', name: '已完成' },
  { id: 'closed', name: '已取消' }
]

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
    <View className='page'>
      <View className='row' style={{ flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
        {FILTERS.map((f) => (
          <Text key={f.id} className={filter === f.id ? 'chip active' : 'chip'} onClick={() => { setFilter(f.id); load(1, f.id) }}>{f.name}</Text>
        ))}
      </View>
      {!orders.length ? <View className='empty'>暂无订单</View> : orders.map((o) => (
        <View className='card' key={o.orderNo} onClick={() => Taro.navigateTo({ url: '/pages/order-detail/index?orderNo=' + o.orderNo })}>
          <View className='row'><Text>{o.storeName}</Text><Text>{o.statusText}</Text></View>
          <View className='muted tiny'>{o.orderNo}</View>
          <View className='price'>{formatMoney(o.totalAmount)}</View>
        </View>
      ))}
      {hasMore ? <View className='muted tiny'>上拉加载更多</View> : null}
    </View>
  )
}
