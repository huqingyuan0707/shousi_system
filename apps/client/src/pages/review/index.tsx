import { useState } from 'react'
import { View, Input, Button } from '@tarojs/components'
import Taro, { useRouter } from '@tarojs/taro'
import { api } from '../../services/api'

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
    <View className='page'>
      <View className='card'>
        <View>总体评分 {rating} 星</View>
        <View onClick={() => setRating(rating === 5 ? 1 : rating + 1)}>点击调整评分</View>
        <Input className='input' value={content} onInput={(e) => setContent(e.detail.value)} placeholder='说说味道和包装' />
      </View>
      <Button className='btn block' onClick={submit}>提交评价</Button>
    </View>
  )
}
