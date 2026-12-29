import { View, Text, Button } from '@tarojs/components'
import Taro, { useRouter } from '@tarojs/taro'
import { api } from '../../services/api'
import NavBar from '../../components/NavBar'
import Icon from '../../components/Icon'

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
    <View className='page subpage'>
      <NavBar title='支付结果' />
      <View className='result-page'>
        <View className={fail ? 'result-icon fail' : 'result-icon'}>
          <Icon name={fail ? 'close' : 'check'} />
        </View>
        <Text className='result-title'>{fail ? '支付未完成' : '支付成功'}</Text>
        <Text className='result-sub'>{fail ? '订单已保留，可稍后继续支付' : '师傅已收到订单，正在为您准备'}</Text>
        <View className='result-order'>
          <Icon name='receipt' />
          <Text>订单号 {orderNo}</Text>
        </View>
        <View className='result-actions'>
          {fail ? <Button className='btn block' onClick={retry}>重新支付</Button> : null}
          <Button className={fail ? 'btn ghost block' : 'btn block'} onClick={() => Taro.redirectTo({ url: '/pages/order-detail/index?orderNo=' + orderNo })}>查看订单</Button>
        </View>
      </View>
    </View>
  )
}