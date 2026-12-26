import { useState } from 'react'
import { View, Input, Button } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { api, requireLogin } from '../../services/api'

export default function AddressPage() {
  const [list, setList] = useState<any[]>([])
  const [form, setForm] = useState({ name: '', phone: '', detail: '', isDefault: false })

  async function load() {
    if (!requireLogin('/pages/address/index')) return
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

  return (
    <View className='page'>
      {list.map((a) => (
        <View className='card' key={a.id}>
          <View>{a.name} {a.phone} {a.isDefault ? '默认' : ''}</View>
          <View className='muted'>{a.detail}</View>
          <Button className='btn ghost' onClick={() => api.deleteAddress(a.id).then(load)}>删除</Button>
        </View>
      ))}
      <View className='card'>
        <Input className='input' placeholder='收货人' value={form.name} onInput={(e) => setForm({ ...form, name: e.detail.value })} />
        <Input className='input' placeholder='手机号' value={form.phone} onInput={(e) => setForm({ ...form, phone: e.detail.value })} />
        <Input className='input' placeholder='详细地址' value={form.detail} onInput={(e) => setForm({ ...form, detail: e.detail.value })} />
        <Button className='btn block' onClick={save}>保存地址</Button>
      </View>
    </View>
  )
}
