import { useState } from 'react'
import { View, Text, Input, Button } from '@tarojs/components'
import Taro, { useRouter } from '@tarojs/taro'
import { api } from '../../services/api'
import NavBar from '../../components/NavBar'
import Icon from '../../components/Icon'

export default function ReviewPage() {
  const { orderNo } = useRouter().params
  const [rating, setRating] = useState(5)
  const [content, setContent] = useState('')
  async function submit() {
    try {
      await api.review(orderNo || '', { rating, content })
      Taro.showToast({ title: '评价成功', icon: 'success' })
      Taro.navigateBack()
    } catch (e: any) {
      Taro.showToast({ title: e.message, icon: 'none' })
    }
  }
  return (
    <View className='page subpage'>
      <NavBar title='评价订单' />
      <View className='card review-hero'>
        <View className='review-score'>{rating}.0<small>分</small></View>
        <View className='stars'>
          {[1, 2, 3, 4, 5].map((n) => (
            <Text key={n} className={n <= rating ? 'star on' : 'star'} onClick={() => setRating(n)}>★</Text>
          ))}
        </View>
        <Text className='muted tiny'>{rating >= 5 ? '非常满意，感谢您的认可' : rating >= 4 ? '满意，欢迎再次光临' : '我们会继续努力'}</Text>
      </View>
      <View className='card'>
        <View className='card-title'><Icon name='edit' />说说这餐的感受</View>
        <Input className='input' value={content} onInput={(e) => setContent(e.detail.value)} placeholder='说说味道和包装' />
      </View>
      <Button className='btn block' onClick={submit}>提交评价</Button>
    </View>
  )
}