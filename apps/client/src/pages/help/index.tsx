import { useEffect, useState } from 'react'
import { View, Text } from '@tarojs/components'
import { api } from '../../services/api'
import NavBar from '../../components/NavBar'

const FALLBACK = { minOrderAmount: 1500, deliveryFee: 600, freeDeliveryThreshold: 3400 }

export default function HelpPage() {
  const [rules, setRules] = useState(FALLBACK)
  useEffect(() => {
    api.meta().then((m) => setRules({ ...FALLBACK, ...(m.rules || {}) })).catch(() => {})
  }, [])
  const minOrder = (rules.minOrderAmount || 1500) / 100
  const fee = (rules.deliveryFee || 600) / 100
  const freeAt = (rules.freeDeliveryThreshold || 3400) / 100
  const faqs = [
    { q: '配送与起送规则', a: '外卖满 ' + minOrder + ' 元起送，配送费 ' + fee + ' 元；商品小计满 ' + freeAt + ' 元免配送费。到店自取不设起送价，也不收配送费。' },
    { q: '订单超时怎么办', a: '待支付订单 15 分钟内未支付将自动关闭。' },
    { q: '评价与售后', a: '已完成订单可评价或申请售后，由商家后台审核。' }
  ]
  return (
    <View className='page subpage'>
      <NavBar title='帮助与说明' />
      {faqs.map((f) => (
        <View className='card faq-card' key={f.q}>
          <View className='faq-q'><Text className='q-mark'>问</Text><Text>{f.q}</Text></View>
          <View className='faq-a'>{f.a}</View>
        </View>
      ))}
    </View>
  )
}