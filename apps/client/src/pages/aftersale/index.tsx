import { useState } from 'react'
import { View, Text, Input, Button } from '@tarojs/components'
import Taro, { useRouter } from '@tarojs/taro'
import { api } from '../../services/api'
import NavBar from '../../components/NavBar'
import Icon from '../../components/Icon'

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
    <View className='page subpage'>
      <NavBar title='申请售后' subtitle={orderNo ? '订单 ' + orderNo : ''} />
      <View className='card'>
        <View className='card-title'><Icon name='refresh' />售后类型</View>
        {TYPES.map((t) => (
          <View key={t} className={type === t ? 'option-row active' : 'option-row'} onClick={() => setType(t)}>
            <Text>{t}</Text>
            <View className='radio'><Icon name='check' /></View>
          </View>
        ))}
      </View>
      <View className='card'>
        <View className='card-title'><Icon name='edit' />申请说明</View>
        <Input className='input' value={reason} onInput={(e) => setReason(e.detail.value)} placeholder='请填写售后原因' />
      </View>
      <Button className='btn block' onClick={submit}>提交申请</Button>
    </View>
  )
}