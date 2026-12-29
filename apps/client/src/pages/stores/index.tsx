import { useEffect, useState } from 'react'
import { View, Text } from '@tarojs/components'
import Taro from '@tarojs/taro'
import { api } from '../../services/api'
import NavBar from '../../components/NavBar'
import Icon from '../../components/Icon'

export default function StoresPage() {
  const [stores, setStores] = useState<any[]>([])
  const currentId = String(Taro.getStorageSync('shousi:store') || '')
  useEffect(() => { api.meta().then((m) => setStores(m.stores || [])) }, [])
  return (
    <View className='page subpage'>
      <NavBar title='选择门店' subtitle='不同门店营业时间与配送范围不同' />
      {stores.map((s) => {
        const current = s.id === currentId
        return (
          <View
            className={current ? 'card store-card current' : 'card store-card'}
            key={s.id}
            onClick={() => {
              Taro.setStorageSync('shousi:store', s.id)
              if (!s.supportsDelivery) Taro.setStorageSync('shousi:delivery', 'pickup')
              Taro.navigateBack()
            }}
          >
            <View className='store-card-head'>
              <Text className='store-name'>{s.fullName}</Text>
              {current ? <Text className='status-tag active'>当前门店</Text> : null}
            </View>
            {s.slogan ? <Text className='store-slogan'>{s.slogan}</Text> : null}
            <View className='store-row'>
              <Icon name='location' />
              <Text>{s.address}</Text>
            </View>
            <View className='store-row'>
              <Icon name='clock' />
              <Text>营业时间 {s.businessHours}</Text>
            </View>
            <View className='store-tags'>
              <Text className='tag'>{s.supportsDelivery ? '支持外卖配送' : '仅支持到店自取'}</Text>
              {s.pickupEstimateMinutes ? <Text className='tag'>自取约 {s.pickupEstimateMinutes} 分钟</Text> : null}
              {s.supportsDelivery && s.deliveryEstimateMinutes ? <Text className='tag'>配送约 {s.deliveryEstimateMinutes} 分钟</Text> : null}
            </View>
          </View>
        )
      })}
    </View>
  )
}