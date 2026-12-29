import { useState } from 'react'
import { View, Text, Image } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { api, getToken, getUser } from '../../services/api'
import Icon from '../../components/Icon'

export default function ProfilePage() {
  const [profile, setProfile] = useState<any>(null)
  const user = getUser()
  const logged = !!getToken()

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

  const nickname = (profile && profile.nickname) || (user && user.nickname) || ''
  const rawAvatar = profile ? profile.avatar : ''
  const avatarIsUrl = typeof rawAvatar === 'string' && /^https?:\/\//.test(rawAvatar)
  const avatarText = rawAvatar && !avatarIsUrl ? String(rawAvatar).slice(0, 1) : (nickname || '食').slice(0, 1)
  const couponAvailable = profile && profile.couponCounts ? profile.couponCounts.available : 0
  const favoriteCount = profile && profile.stats ? profile.stats.favoriteCount : 0
  const orderCount = profile && profile.stats ? profile.stats.orderCount : 0

  return (
    <View className='page profile-page'>
      <View
        className='profile-hero'
        onClick={() => { if (!getToken()) Taro.navigateTo({ url: '/pages/login/index' }) }}
      >
        <View className='profile-main'>
          <View className='avatar'>
            {avatarIsUrl ? <Image src={rawAvatar} mode='aspectFill' /> : <Text>{avatarText}</Text>}
          </View>
          <View className='profile-info'>
            <Text className='profile-name'>{logged ? (nickname || '食客') : '点击登录'}</Text>
            <View className='profile-badges'>
              {profile && profile.memberLevel ? <Text className='gold-chip'>{profile.memberLevel}</Text> : null}
              <Text className='profile-sub'>
                {profile ? '积分 ' + profile.points : '登录后同步订单、优惠券与地址'}
              </Text>
            </View>
          </View>
          <Icon name='chevron-right' className='profile-arrow' />
        </View>

        {profile ? (
          <View className='profile-stats'>
            <View className='stat' onClick={(e) => { e.stopPropagation(); go('/pages/coupons/index') }}>
              <Text className='stat-num'>{couponAvailable}</Text>
              <Text className='stat-label'>可用优惠券</Text>
            </View>
            <View className='stat' onClick={(e) => { e.stopPropagation(); go('/pages/favorites/index') }}>
              <Text className='stat-num'>{favoriteCount}</Text>
              <Text className='stat-label'>我的收藏</Text>
            </View>
            <View className='stat' onClick={(e) => { e.stopPropagation(); go('/pages/orders/index') }}>
              <Text className='stat-num'>{orderCount}</Text>
              <Text className='stat-label'>累计订单</Text>
            </View>
          </View>
        ) : null}
      </View>

      <View className='section-cap'>我的服务</View>
      <View className='menu-list card'>
        <View className='menu-item' onClick={() => go('/pages/orders/index')}>
          <View className='menu-icon'><Icon name='receipt' /></View>
          <Text className='menu-label'>我的订单</Text>
          <Text className='menu-extra'>{orderCount ? '共 ' + orderCount + ' 笔' : ''}</Text>
          <Icon name='chevron-right' className='menu-arrow' />
        </View>
        <View className='menu-item' onClick={() => go('/pages/address/index')}>
          <View className='menu-icon gold'><Icon name='location' /></View>
          <Text className='menu-label'>收货地址</Text>
          <Icon name='chevron-right' className='menu-arrow' />
        </View>
        <View className='menu-item' onClick={() => go('/pages/coupons/index')}>
          <View className='menu-icon'><Icon name='ticket' /></View>
          <Text className='menu-label'>优惠券</Text>
          <Text className='menu-extra'>{profile ? '可用 ' + couponAvailable + ' 张' : ''}</Text>
          <Icon name='chevron-right' className='menu-arrow' />
        </View>
        <View className='menu-item' onClick={() => go('/pages/favorites/index')}>
          <View className='menu-icon gold'><Icon name='heart' /></View>
          <Text className='menu-label'>我的收藏</Text>
          <Text className='menu-extra'>{favoriteCount ? favoriteCount + ' 道' : ''}</Text>
          <Icon name='chevron-right' className='menu-arrow' />
        </View>
      </View>

      <View className='section-cap'>更多</View>
      <View className='menu-list card'>
        <View className='menu-item' onClick={() => go('/pages/settings/index', false)}>
          <View className='menu-icon ink'><Icon name='settings' /></View>
          <Text className='menu-label'>设置</Text>
          <Icon name='chevron-right' className='menu-arrow' />
        </View>
        <View className='menu-item' onClick={() => go('/pages/help/index', false)}>
          <View className='menu-icon ink'><Icon name='help' /></View>
          <Text className='menu-label'>帮助与说明</Text>
          <Icon name='chevron-right' className='menu-arrow' />
        </View>
        <View className='menu-item' onClick={() => go('/pages/contact/index', false)}>
          <View className='menu-icon ink'><Icon name='headset' /></View>
          <Text className='menu-label'>联系商家</Text>
          <Icon name='chevron-right' className='menu-arrow' />
        </View>
      </View>

      <View className='brand-foot'>
        <View className='seal-sm'>鮨</View>
        <Text className='foot-name'>鮨 · 松本</Text>
        <Text className='foot-sub'>当日鲜鱼 · 按份现做</Text>
      </View>
    </View>
  )
}