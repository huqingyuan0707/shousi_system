import { useEffect, useState } from 'react'
import { View, Button } from '@tarojs/components'
import Taro from '@tarojs/taro'
import { api } from '../../services/api'

export default function ContactPage() {
  const [store, setStore] = useState<any>({})
  useEffect(() => {
    api.meta(Taro.getStorageSync('shousi:store')).then((m) => setStore(m.store || {}))
  }, [])
  return (
    <View className='page'>
      <View className='card'>
        <View>{store.fullName}</View>
        <View className='muted'>{store.address}</View>
        <View>{store.phone}</View>
        <View className='muted tiny'>{store.businessHours}</View>
      </View>
      <Button className='btn block' onClick={() => Taro.makePhoneCall({ phoneNumber: store.phone || '' })}>拨打电话</Button>
    </View>
  )
}
