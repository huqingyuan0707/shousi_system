import { useState } from 'react'
import { View, Input, Button } from '@tarojs/components'
import Taro, { useRouter } from '@tarojs/taro'
import { api } from '../../services/api'

const TYPES = ['仅退款', '退货退款', '补发餐品']

export default function AftersalePage() {
  const { orderNo } = useRouter().params
  const [type, setType] = useState(TYPES[0])
  const [reason, setReason] = useState('')
  async function submit() {
    try {
      await api.afterSale(orderNo || '', { type, reason })
      Taro.showToast({ title: '已提交', icon: 'success' })
      Taro.navigateBack()
    } catch (e: any) {
      Taro.showToast({ title: e.message, icon: 'none' })
    }
  }
  return (
    <View className='page'>
      <View className='card'>
        {TYPES.map((t) => <View key={t} onClick={() => setType(t)}>{type === t ? '● ' : '○ '}{t}</View>)}
        <Input className='input' value={reason} onInput={(e) => setReason(e.detail.value)} placeholder='请填写售后原因' />
      </View>
      <Button className='btn block' onClick={submit}>提交申请</Button>
    </View>
  )
}
