import { useState } from 'react'
import { View, Text, Input, Button } from '@tarojs/components'
import Taro from '@tarojs/taro'
import { api, getToken } from '../../services/api'
import { saveCart } from '../../services/cart'
import { useSession } from '../../store/session'
import NavBar from '../../components/NavBar'
import Icon from '../../components/Icon'

export default function SettingsPage() {
  const [nickname, setNickname] = useState('')
  const clear = useSession((s) => s.clear)
  async function save() {
    if (!getToken()) return Taro.navigateTo({ url: '/pages/login/index' })
    await api.updateProfile({ nickname })
    Taro.showToast({ title: '已保存', icon: 'success' })
  }
  return (
    <View className='page subpage'>
      <NavBar title='设置' />
      <View className='card'>
        <View className='card-title'><Icon name='user' />个人资料</View>
        <Input className='input' value={nickname} onInput={(e) => setNickname(e.detail.value)} placeholder='修改昵称' />
        <View className='form-actions'>
          <Button className='btn block' onClick={save}>保存昵称</Button>
        </View>
      </View>

      <View className='card menu-list'>
        <View className='action-item' onClick={() => { saveCart([]); Taro.showToast({ title: '已清空购物车', icon: 'none' }) }}>
          <Icon name='trash' />
          <Text className='menu-label'>清空购物车</Text>
          <Icon name='chevron-right' className='menu-arrow' />
        </View>
        <View className='action-item danger' onClick={() => { clear(); Taro.switchTab({ url: '/pages/profile/index' }) }}>
          <Icon name='logout' />
          <Text className='menu-label'>退出登录</Text>
          <Icon name='chevron-right' className='menu-arrow' />
        </View>
      </View>

      <View className='settings-tip'>鮨 · 松本 用户端 · 当日鲜鱼，按份现做</View>
    </View>
  )
}