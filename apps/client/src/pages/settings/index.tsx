import { useState } from 'react'
import { View, Input, Button } from '@tarojs/components'
import Taro from '@tarojs/taro'
import { api, getToken, setToken, setUser } from '../../services/api'
import { saveCart } from '../../services/cart'

export default function SettingsPage() {
  const [nickname, setNickname] = useState('')
  async function save() {
    if (!getToken()) return Taro.navigateTo({ url: '/pages/login/index' })
    await api.updateProfile({ nickname })
    Taro.showToast({ title: '已保存', icon: 'success' })
  }
  return (
    <View className='page'>
      <View className='card'>
        <Input className='input' value={nickname} onInput={(e) => setNickname(e.detail.value)} placeholder='修改昵称' />
        <Button className='btn block' onClick={save}>保存昵称</Button>
      </View>
      <Button className='btn ghost block' onClick={() => { saveCart([]); Taro.showToast({ title: '已清空购物车', icon: 'none' }) }}>清空购物车</Button>
      <Button className='btn ghost block' onClick={() => { setToken(''); setUser(null); Taro.switchTab({ url: '/pages/profile/index' }) }}>退出登录</Button>
    </View>
  )
}
