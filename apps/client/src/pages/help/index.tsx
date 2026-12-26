import { View } from '@tarojs/components'

export default function HelpPage() {
  return (
    <View className='page'>
      <View className='card'>外卖满 30 元起送，满 68 元免配送费。到店自取不校验起送价。</View>
      <View className='card'>待支付订单 15 分钟内未支付将自动关闭。</View>
      <View className='card'>已完成订单可评价或申请售后，由商家后台审核。</View>
    </View>
  )
}
