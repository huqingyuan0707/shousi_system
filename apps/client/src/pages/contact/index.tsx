import { useEffect, useState } from 'react'
import { View, Text, Button } from '@tarojs/components'
import Taro from '@tarojs/taro'
import { api } from '../../services/api'
import NavBar from '../../components/NavBar'
import Icon from '../../components/Icon'

export default function ContactPage() {
  const [store, setStore] = useState<any>({})
  useEffect(() => {
    api.meta(Taro.getStorageSync('shousi:store')).then((m) => setStore(m.store || {}))
  }, [])
  return (
    <View className='page subpage'>
      <NavBar title='联系商家' />
      <View className='card contact-card'>
        <View className='contact-seal'>鮨</View>
        <View className='contact-store'>{store.fullName || '鮨 · 松本'}</View>
        {store.slogan ? <View className='contact-slogan'>{store.slogan}</View> : null}
        <View className='contact-info'>
          <View className='contact-line'>
            <Icon name='location' />
            <View>
              <Text className='k'>门店地址</Text>
              <Text>{store.address || '-'}</Text>
            </View>
          </View>
          <View className='contact-line'>
            <Icon name='phone' />
            <View>
              <Text className='k'>联系电话</Text>
              <Text>{store.phone || '-'}</Text>
            </View>
          </View>
          <View className='contact-line'>
            <Icon name='clock' />
            <View>
              <Text className='k'>营业时间</Text>
              <Text>{store.businessHours || '-'}</Text>
            </View>
          </View>
        </View>
      </View>
      <Button className='btn block' onClick={() => Taro.makePhoneCall({ phoneNumber: store.phone || '' })}>
        <Icon name='phone' />拨打电话
      </Button>
    </View>
  )
}