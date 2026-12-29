import { useState } from 'react'
import { View, Text, Image, Input, Button } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { api, dishImage, formatMoney, requireLogin } from '../../services/api'
import { cartAmount, loadCart, saveCart } from '../../services/cart'
import NavBar from '../../components/NavBar'
import Icon from '../../components/Icon'

function yuanNumber(fen: number) {
  const n = Number(fen || 0)
  if (n % 100 === 0) return String(n / 100)
  return (n / 100).toFixed(2).replace(/0+$/, '').replace(/\.$/, '')
}

function couponPreview(items: any[], coupon: any, goodsAmount: number) {
  if (!coupon) return { discount: 0, hint: '', usable: false }
  const scope = coupon.scopeCategoryId
  const applicable = scope
    ? items.filter((i) => i.categoryId === scope).reduce((s, i) => s + i.unitPrice * i.qty, 0)
    : goodsAmount
  if (scope && applicable === 0) return { discount: 0, hint: '该优惠券仅限「' + (coupon.scope || '') + '」商品使用', usable: false }
  if (applicable < (coupon.threshold || 0)) {
    return { discount: 0, hint: '未达到优惠券使用门槛（满 ' + yuanNumber(coupon.threshold) + ' 元可用）', usable: false }
  }
  return { discount: Math.min(coupon.amount || 0, applicable), hint: '', usable: true }
}

export default function CheckoutPage() {
  const [items, setItems] = useState(loadCart())
  const [meta, setMeta] = useState<any>(null)
  const [addresses, setAddresses] = useState<any[]>([])
  const [coupons, setCoupons] = useState<any[]>([])
  const [couponId, setCouponId] = useState<string>(String(Taro.getStorageSync('shousi:coupon') || ''))
  const [addressId, setAddressId] = useState<string>(String(Taro.getStorageSync('shousi:addressId') || ''))
  const [remark, setRemark] = useState('')
  const [pickupTime, setPickupTime] = useState('')
  const [deliveryTime, setDeliveryTime] = useState('')
  const [payChannel, setPayChannel] = useState('wechat')
  const [contactName, setContactName] = useState('食客')
  const [contactPhone, setContactPhone] = useState('')
  const deliveryType = String(Taro.getStorageSync('shousi:delivery') || 'delivery')
  const storeId = String(Taro.getStorageSync('shousi:store') || '')

  async function refresh() {
    if (!requireLogin('/pages/checkout/index')) return
    const cart = loadCart()
    const [m, a, c, menu] = await Promise.all([
      api.meta(storeId),
      api.addresses(),
      api.coupons('available'),
      api.menu(storeId)
    ])
    const dishes = (menu && menu.dishes) || []
    const nextItems = cart.map((item) => {
      if (item.categoryId) return item
      const dish = dishes.find((d: any) => d.id === item.dishId)
      return dish ? { ...item, categoryId: dish.categoryId } : item
    })
    setItems(nextItems)
    setMeta(m)
    setAddresses(a.addresses || [])
    setCoupons(c.coupons || [])
    setCouponId(String(Taro.getStorageSync('shousi:coupon') || ''))
    setAddressId(String(Taro.getStorageSync('shousi:addressId') || ''))
    const pickupSlots = m.pickupTimeSlots || []
    const deliverySlots = m.deliveryTimeSlots || []
    setPickupTime((prev) => (prev && pickupSlots.indexOf(prev) >= 0 ? prev : (pickupSlots[0] || '')))
    setDeliveryTime((prev) => (prev && deliverySlots.indexOf(prev) >= 0 ? prev : (deliverySlots[0] || '尽快送达')))
    const channels = m.payChannels || []
    setPayChannel((prev) => (channels.some((ch: any) => ch.id === prev) ? prev : ((channels[0] && channels[0].id) || 'wechat')))
  }

  useDidShow(() => { refresh().catch((e) => Taro.showToast({ title: e.message, icon: 'none' })) })

  const address = addresses.find((a) => a.id === addressId) || addresses.find((a) => a.isDefault) || addresses[0]
  const goodsAmount = cartAmount(items)
  const rules = (meta && meta.rules) || { minOrderAmount: 1500, deliveryFee: 600, freeDeliveryThreshold: 3400 }
  const deliveryFee = deliveryType === 'delivery' && goodsAmount > 0 && goodsAmount < (rules.freeDeliveryThreshold || 3400) ? (rules.deliveryFee || 600) : 0
  const coupon = coupons.find((c) => c.id === couponId) || null
  const preview = couponPreview(items, coupon, goodsAmount)
  const payable = Math.max(0, goodsAmount + deliveryFee - preview.discount)
  const pickupSlots = (meta && meta.pickupTimeSlots) || []
  const deliverySlots = (meta && meta.deliveryTimeSlots) || []
  const payChannels = (meta && meta.payChannels) || [{ id: 'wechat', name: '微信支付' }, { id: 'alipay', name: '支付宝' }]
  const store = ((meta && meta.stores) || []).find((s: any) => s.id === storeId) || (meta && meta.store) || {}

  async function submit() {
    if (!items.length) return Taro.showToast({ title: '没有待结算的商品', icon: 'none' })
    if (deliveryType === 'delivery') {
      if (store.supportsDelivery === false) {
        return Taro.showToast({ title: '当前门店不支持配送，请切换门店或选择到店自取', icon: 'none' })
      }
      if (goodsAmount < (rules.minOrderAmount || 1500)) {
        const shortfall = (rules.minOrderAmount || 1500) - goodsAmount
        return Taro.showToast({
          title: '外卖配送满 ' + yuanNumber(rules.minOrderAmount || 1500) + ' 元起送，还差 ' + yuanNumber(shortfall) + ' 元',
          icon: 'none'
        })
      }
      if (!address) return Taro.showToast({ title: '请选择收货地址', icon: 'none' })
    } else if (!pickupTime) {
      return Taro.showToast({ title: '请选择取餐时间', icon: 'none' })
    }
    try {
      const order = await api.createOrder({
        cart: items.map((i) => ({ dishId: i.dishId, selections: i.selections, qty: i.qty })),
        deliveryType,
        storeId,
        address: deliveryType === 'delivery' ? address : undefined,
        contact: deliveryType === 'pickup' ? { name: contactName, phone: contactPhone } : undefined,
        pickupTime: deliveryType === 'pickup' ? pickupTime : undefined,
        deliveryTime: deliveryType === 'delivery' ? deliveryTime : undefined,
        couponId: preview.usable ? couponId : undefined,
        remark
      })
      try {
        await api.pay(order.orderNo, payChannel)
        saveCart([])
        Taro.removeStorageSync('shousi:coupon')
        Taro.redirectTo({ url: '/pages/pay-result/index?orderNo=' + order.orderNo })
      } catch (e: any) {
        saveCart([])
        Taro.redirectTo({ url: '/pages/pay-result/index?orderNo=' + order.orderNo + '&fail=1' })
      }
    } catch (e: any) {
      Taro.showToast({ title: e.message || '下单失败', icon: 'none' })
    }
  }

  if (!items.length) {
    return (
      <View className='page subpage'>
        <NavBar title='确认订单' />
        <View className='empty'>
          <View className='seal'>空</View>
          <View className='empty-title'>没有待结算的商品</View>
          <Button className='btn' onClick={() => Taro.switchTab({ url: '/pages/menu/index' })}>返回点餐</Button>
        </View>
      </View>
    )
  }

  return (
    <View className='page subpage'>
      <NavBar title='确认订单' subtitle={deliveryType === 'pickup' ? '到店自取' : '外卖配送'} />

      <View className='card'>
        {deliveryType === 'delivery' ? (
          <>
            <View className='co-address' onClick={() => Taro.navigateTo({ url: '/pages/address/index?select=1' })}>
              <View className='tile'><Icon name='location' /></View>
              <View className='co-addr-main'>
                {address ? (
                  <>
                    <View className='co-addr-name'>
                      <Text>{address.name}</Text>
                      <Text className='phone'>{address.phone}</Text>
                    </View>
                    <View className='co-addr-detail'>{address.detail}</View>
                  </>
                ) : (
                  <View className='co-addr-name'>请选择收货地址</View>
                )}
              </View>
              <Icon name='chevron-right' className='co-arrow' />
            </View>
            <View>
              <Text className='co-label'>配送时间</Text>
              <View className='slot-list'>
                {deliverySlots.map((slot: string) => (
                  <Text key={slot} className={deliveryTime === slot ? 'chip active' : 'chip'} onClick={() => setDeliveryTime(slot)}>{slot}</Text>
                ))}
              </View>
            </View>
          </>
        ) : (
          <>
            <View className='co-address'>
              <View className='tile gold'><Icon name='shop' /></View>
              <View className='co-addr-main'>
                <View className='co-addr-name'>{store.fullName || '取餐门店'}</View>
                <View className='co-addr-detail'>{store.address || store.slogan || ''}</View>
              </View>
            </View>
            <Text className='co-label'>取餐人</Text>
            <Input className='input' value={contactName} onInput={(e) => setContactName(e.detail.value)} placeholder='联系人' />
            <Input className='input' value={contactPhone} onInput={(e) => setContactPhone(e.detail.value)} placeholder='手机号（选填）' />
            <Text className='co-label'>取餐时间</Text>
            <View className='slot-list'>
              {pickupSlots.map((slot: string) => (
                <Text key={slot} className={pickupTime === slot ? 'chip active' : 'chip'} onClick={() => setPickupTime(slot)}>{slot}</Text>
              ))}
            </View>
          </>
        )}
      </View>

      <View className='card'>
        <View className='card-title'><Icon name='bag' />商品清单</View>
        {items.map((i) => (
          <View className='goods-line' key={i.key}>
            <Image className='thumb-sm' src={dishImage(i.image)} mode='aspectFill' />
            <View className='grow'>
              <View className='item-name'>{i.name}</View>
              <View className='item-sub'>{i.specText} · 共 {i.qty} 份</View>
            </View>
            <Text className='price'>{formatMoney(i.unitPrice * i.qty)}</Text>
          </View>
        ))}
        <View className='fee-list'>
          <View className='fee-row'><Text>商品小计</Text><Text>{formatMoney(goodsAmount)}</Text></View>
          {deliveryType === 'delivery' ? <View className='fee-row'><Text>配送费</Text><Text>{deliveryFee ? formatMoney(deliveryFee) : '免配送费'}</Text></View> : null}
          {preview.discount > 0 ? <View className='fee-row'><Text>优惠券抵扣</Text><Text className='discount'>-{formatMoney(preview.discount)}</Text></View> : null}
          {coupon && !preview.usable ? <View className='item-sub'>{preview.hint}</View> : null}
          <View className='fee-row total'><Text>应付</Text><Text className='price'>{formatMoney(payable)}</Text></View>
        </View>
      </View>

      <View className='card link-card' onClick={() => Taro.navigateTo({ url: '/pages/coupons/index?select=1' })}>
        <View className='tile'><Icon name='ticket' /></View>
        <View className='grow'>
          <Text className='title'>优惠券</Text>
          <Text className={coupon && preview.usable ? 'value on' : 'value'}>
            {coupon ? coupon.title : '不使用'} · 可用 {coupons.length} 张
          </Text>
        </View>
        <Icon name='chevron-right' className='co-arrow' />
      </View>

      <View className='card'>
        <View className='card-title'><Icon name='wallet' />支付方式</View>
        {payChannels.map((ch: any) => (
          <View key={ch.id} className={payChannel === ch.id ? 'pay-option active' : 'pay-option'} onClick={() => setPayChannel(ch.id)}>
            <Icon name={ch.id === 'wechat' ? 'chat' : 'wallet'} />
            <Text>{ch.name}</Text>
            <View className='radio'><Icon name='check' /></View>
          </View>
        ))}
      </View>

      <View className='card'>
        <View className='card-title'><Icon name='edit' />订单备注</View>
        <Input className='input' value={remark} onInput={(e) => setRemark(e.detail.value)} placeholder='口味偏好、餐具需求等（选填）' />
      </View>

      <View className='footer-bar checkout-bar'>
        <View className='footer-total'>
          <Text className='label'>应付金额</Text>
          <Text className='price'>{formatMoney(payable)}</Text>
        </View>
        <Button className='btn' onClick={submit}>提交并支付</Button>
      </View>
    </View>
  )
}