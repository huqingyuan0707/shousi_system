import { useState } from 'react'
import { View, Text, Input, Button } from '@tarojs/components'
import Taro, { useRouter } from '@tarojs/taro'
import { api } from '../../services/api'
import { useSession } from '../../store/session'

export default function LoginPage() {
  const router = useRouter()
  const [nickname, setNickname] = useState('食客')
  const setSession = useSession((s) => s.setSession)

  async function onLogin() {
    try {
      let data
      if (process.env.TARO_ENV === 'weapp') {
        const wxres = await Taro.login()
        data = await api.wechatLogin(wxres.code, nickname)
      } else {
        data = await api.login(nickname)
      }
      setSession(data.token, data.user)
      Taro.showToast({ title: '登录成功', icon: 'success' })
      const redirect = decodeURIComponent(router.params.redirect || '')
      setTimeout(() => {
        if (redirect.indexOf('/pages/menu/index') === 0 || redirect.indexOf('/pages/orders/index') === 0 || redirect.indexOf('/pages/profile/index') === 0) {
          Taro.switchTab({ url: redirect.split('?')[0] })
        } else if (redirect) {
          Taro.redirectTo({ url: redirect })
        } else {
          Taro.switchTab({ url: '/pages/profile/index' })
        }
      }, 400)
    } catch (e: any) {
      Taro.showToast({ title: e.message || '登录失败', icon: 'none' })
    }
  }

  return (
    <View className='login-page'>
      <View className='login-brand'>
        <View className='login-seal'>鮨</View>
        <Text className='login-title'>鮨 · 松本</Text>
        <Text className='login-en'>SUSHI MATSUMOTO</Text>
      </View>
      <View className='login-card'>
        <View className='login-welcome'>欢迎入席</View>
        <Text className='login-desc'>登录后同步订单、优惠券与地址，享会员专属权益</Text>
        <Input className='input' value={nickname} maxlength={20} onInput={(e) => setNickname(e.detail.value)} placeholder='请输入昵称' />
        <View className='form-actions'>
          <Button className='btn block' onClick={onLogin}>登录</Button>
        </View>
      </View>
      <Text className='login-tip'>当日鲜鱼 · 按份现做 · 现握即食</Text>
    </View>
  )
}