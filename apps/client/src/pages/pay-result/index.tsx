import { View, Button } from '@tarojs/components'
import Taro, { useRouter } from '@tarojs/taro'
import { api } from '../../services/api'

export default function PayResultPage() {
  const { orderNo, fail } = useRouter().params
  async function retry() {
    try {
      await api.pay(orderNo || '')
      Taro.redirectTo({ url: '/pages/pay-result/index?orderNo=' + orderNo })
    } catch (e: any) {
      Taro.showToast({ title: e.message || '支付失败', icon: 'none' })
    }
  }
  return (
    <View className='page'>
      <View className='card'>
        <View>{fail ? '支付未完成' : '支付成功'}</View>
        <View className='muted'>订单号 {orderNo}</View>
      </View>
      {fail ? <Button className='btn block' onClick={retry}>重新支付</Button> : null}
      <Button className='btn ghost block' onClick={() => Taro.redirectTo({ url: '/pages/order-detail/index?orderNo=' + orderNo })}>查看订单</Button>
    </View>
  )
}
