import { useState } from 'react'
import { View, Text } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { api, getToken, getUser } from '../../services/api'

export default function ProfilePage() {
  const [profile, setProfile] = useState<any>(null)
  const user = getUser()

  useDidShow(() => {
    if (!getToken()) {
      setProfile(null)
      return
    }
    api.profile().then(setProfile).catch(() => setProfile(null))
  })

  function go(url: string, needLogin = true) {
    if (needLogin && !getToken()) return Taro.navigateTo({ url: '/pages/login/index?redirect=' + encodeURIComponent(url) })
    if (url.indexOf('/pages/orders/index') === 0) Taro.switchTab({ url })
    else Taro.navigateTo({ url })
  }

  return (
    <View className='page'>
      <View className='card' onClick={() => !getToken() && Taro.navigateTo({ url: '/pages/login/index' })}>
        <View>{(profile && profile.nickname) || (user && user.nickname) || '点击登录'}</View>
        <View className='muted tiny'>{profile ? profile.memberLevel + ' · 积分 ' + profile.points : '登录后享会员权益'}</View>
      </View>
      <View className='card'>
        <View className='row' onClick={() => go('/pages/orders/index')}><Text>我的订单</Text><Text>›</Text></View>
        <View className='row' onClick={() => go('/pages/address/index')}><Text>收货地址</Text><Text>›</Text></View>
        <View className='row' onClick={() => go('/pages/coupons/index')}><Text>优惠券</Text><Text>›</Text></View>
        <View className='row' onClick={() => go('/pages/favorites/index')}><Text>收藏</Text><Text>›</Text></View>
        <View className='row' onClick={() => go('/pages/settings/index', false)}><Text>设置</Text><Text>›</Text></View>
        <View className='row' onClick={() => go('/pages/help/index', false)}><Text>帮助</Text><Text>›</Text></View>
        <View className='row' onClick={() => go('/pages/contact/index', false)}><Text>联系商家</Text><Text>›</Text></View>
      </View>
    </View>
  )
}
