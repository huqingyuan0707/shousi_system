import { useState } from 'react'
import { View, Text, Input, Button } from '@tarojs/components'
import Taro, { useDidShow, useRouter } from '@tarojs/taro'
import { api, requireLogin } from '../../services/api'
import NavBar from '../../components/NavBar'
import Icon from '../../components/Icon'

export default function AddressPage() {
  const selectMode = useRouter().params.select === '1'
  const [list, setList] = useState<any[]>([])
  const [form, setForm] = useState({ name: '', phone: '', detail: '', isDefault: false })
  const selectedId = String(Taro.getStorageSync('shousi:addressId') || '')

  async function load() {
    if (!requireLogin(selectMode ? '/pages/address/index?select=1' : '/pages/address/index')) return
    const data = await api.addresses()
    setList(data.addresses || [])
  }
  useDidShow(() => { load().catch((e) => Taro.showToast({ title: e.message, icon: 'none' })) })

  async function save() {
    try {
      await api.createAddress(form)
      setForm({ name: '', phone: '', detail: '', isDefault: false })
      load()
    } catch (e: any) {
      Taro.showToast({ title: e.message, icon: 'none' })
    }
  }

  function choose(addr: any) {
    if (!selectMode) return
    Taro.setStorageSync('shousi:addressId', addr.id)
    Taro.navigateBack()
  }

  return (
    <View className='page subpage'>
      <NavBar title='收货地址' subtitle={selectMode ? '请选择本单收货地址' : ''} />

      {!list.length ? (
        <View className='empty' style={{ paddingTop: '50px', paddingBottom: '30px' }}>
          <View className='seal'>址</View>
          <View className='empty-title'>还没有收货地址</View>
          <View>在下方填写并保存一个吧</View>
        </View>
      ) : null}

      {list.map((a) => (
        <View className={selectMode && selectedId === a.id ? 'card addr-card current' : 'card addr-card'} key={a.id} onClick={() => choose(a)}>
          <View className='addr-head'>
            <Text className='addr-name'>{a.name}</Text>
            <Text className='addr-phone'>{a.phone}</Text>
            {a.isDefault ? <Text className='tag-default'>默认</Text> : null}
          </View>
          <Text className='addr-detail'>{a.detail}</Text>
          <View className='addr-actions'>
            {selectMode ? (
              <Text className='use'>使用此地址<Icon name='chevron-right' /></Text>
            ) : (
              <Text className='muted tiny'>下单时可选择此地址</Text>
            )}
            {!selectMode ? (
              <Button className='btn ghost sm' onClick={(e: any) => { e.stopPropagation(); api.deleteAddress(a.id).then(load) }}>
                <Icon name='trash' />删除
              </Button>
            ) : null}
          </View>
        </View>
      ))}

      <View className='card'>
        <View className='card-title'><Icon name='location' />新增地址</View>
        <Input className='input' placeholder='收货人' value={form.name} onInput={(e) => setForm({ ...form, name: e.detail.value })} />
        <Input className='input' placeholder='手机号' value={form.phone} onInput={(e) => setForm({ ...form, phone: e.detail.value })} />
        <Input className='input' placeholder='详细地址' value={form.detail} onInput={(e) => setForm({ ...form, detail: e.detail.value })} />
        <View className='form-actions'>
          <Button className='btn block' onClick={save}>保存地址</Button>
        </View>
      </View>
    </View>
  )
}