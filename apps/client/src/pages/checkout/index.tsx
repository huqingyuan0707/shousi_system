import { useEffect, useState } from 'react'
import { View, Text, Input, Button } from '@tarojs/components'
import Taro from '@tarojs/taro'
import { api, formatMoney, requireLogin } from '../../services/api'
import { cartAmount, loadCart, saveCart } from '../../services/cart'

export default function CheckoutPage() {
  const items = loadCart()
  const [meta, setMeta] = useState<any>(null)
  const [addresses, setAddresses] = useState<any[]>([])
  const [coupons, setCoupons] = useState<any[]>([])
  const [couponId, setCouponId] = useState<string>(String(Taro.getStorageSync('shousi:coupon') || ''))
  const [remark, setRemark] = useState('')
  const [pickupTime, setPickupTime] = useState('')
  const [deliveryTime, setDeliveryTime] = useState('尽快送达')
  const [contactName, setContactName] = useState('食客')
  const [contactPhone, setContactPhone] = useState('')
  const deliveryType = Taro.getStorageSync('shousi:delivery') || 'delivery'
  const storeId = Taro.getStorageSync('shousi:store')

  useEffect(() => {
    if (!requireLogin('/pages/checkout/index')) return
    Promise.all([api.meta(storeId), api.addresses(), api.coupons('available')]).then(([m, a, c]) => {
      setMeta(m)
      setAddresses(a.addresses || [])
      setCoupons(c.coupons || [])
      setPickupTime(((m.pickupTimeSlots || [])[0]) || '尽快取餐（约 20 分钟）')
      setDeliveryTime(((m.deliveryTimeSlots || [])[0]) || '尽快送达')
    }).catch((e) => Taro.showToast({ title: e.message, icon: 'none' }))
  }, [])

  const address = addresses.find((a) => a.isDefault) || addresses[0]
  const goodsAmount = cartAmount(items)
  const rules = (meta && meta.rules) || { deliveryFee: 600, freeDeliveryThreshold: 6800 }
  const deliveryFee = deliveryType === 'delivery' && goodsAmount > 0 && goodsAmount < (rules.freeDeliveryThreshold || 6800) ? (rules.deliveryFee || 600) : 0
  const payable = goodsAmount + deliveryFee

  async function submit() {
    try {
      const order = await api.createOrder({
        cart: items.map((i) => ({ dishId: i.dishId, selections: i.selections, qty: i.qty })),
        deliveryType,
        storeId,
        address: deliveryType === 'delivery' ? address : undefined,
        contact: deliveryType === 'pickup' ? { name: contactName, phone: contactPhone } : undefined,
        pickupTime: deliveryType === 'pickup' ? pickupTime : undefined,
        deliveryTime: deliveryType === 'delivery' ? deliveryTime : undefined,
        couponId: couponId || undefined,
        remark
      })
      try {
        await api.pay(order.orderNo, 'wechat')
        saveCart([])
        Taro.redirectTo({ url: '/pages/pay-result/index?orderNo=' + order.orderNo })
      } catch (e: any) {
        saveCart([])
        Taro.redirectTo({ url: '/pages/pay-result/index?orderNo=' + order.orderNo + '&fail=1' })
      }
    } catch (e: any) {
      Taro.showToast({ title: e.message || '下单失败', icon: 'none' })
    }
  }

  return (
    <View className='page'>
      <View className='card'>
        <View>{deliveryType === 'pickup' ? '到店自取' : '外卖配送'}</View>
        {deliveryType === 'delivery' ? (
          <View onClick={() => Taro.navigateTo({ url: '/pages/address/index?select=1' })}>
            {address ? address.name + ' ' + address.phone + ' ' + address.detail : '请选择收货地址'}
          </View>
        ) : (
          <View>
            <Input className='input' value={contactName} onInput={(e) => setContactName(e.detail.value)} placeholder='联系人' />
            <Input className='input' value={contactPhone} onInput={(e) => setContactPhone(e.detail.value)} placeholder='手机号（选填）' />
            <View className='muted tiny'>取餐时间：{pickupTime}</View>
          </View>
        )}
      </View>
      <View className='card'>
        {items.map((i) => (
          <View className='row' key={i.key}><Text>{i.name} x{i.qty}</Text><Text>{formatMoney(i.unitPrice * i.qty)}</Text></View>
        ))}
        <View className='row'><Text>商品小计</Text><Text>{formatMoney(cartAmount(items))}</Text></View>
        {deliveryType === 'delivery' ? <View className='row'><Text>配送费</Text><Text>{formatMoney(deliveryFee)}</Text></View> : null}
        <View className='row'><Text>应付</Text><Text className='price'>{formatMoney(payable)}</Text></View>
      </View>
      <View className='card' onClick={() => Taro.navigateTo({ url: '/pages/coupons/index?select=1' })}>
        优惠券：{couponId || '不使用'}（可用 {coupons.length} 张）
      </View>
      <View className='card'>
        <Input className='input' value={remark} onInput={(e) => setRemark(e.detail.value)} placeholder='订单备注' />
      </View>
      <Button className='btn block' onClick={submit}>提交并支付</Button>
    </View>
  )
}
