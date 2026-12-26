import { useEffect, useState } from 'react'
import { View } from '@tarojs/components'
import Taro from '@tarojs/taro'
import { api } from '../../services/api'

export default function StoresPage() {
  const [stores, setStores] = useState<any[]>([])
  useEffect(() => { api.meta().then((m) => setStores(m.stores || [])) }, [])
  return (
    <View className='page'>
      {stores.map((s) => (
        <View className='card' key={s.id} onClick={() => {
          Taro.setStorageSync('shousi:store', s.id)
          if (!s.supportsDelivery) Taro.setStorageSync('shousi:delivery', 'pickup')
          Taro.navigateBack()
        }}>
          <View>{s.fullName}</View>
          <View className='muted tiny'>{s.address}</View>
          <View className='muted tiny'>{s.supportsDelivery ? '支持配送' : '仅支持自取'} · {s.businessHours}</View>
        </View>
      ))}
    </View>
  )
}
