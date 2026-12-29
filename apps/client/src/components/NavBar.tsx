import React from 'react'
import { View, Text } from '@tarojs/components'
import Taro from '@tarojs/taro'
import Icon from './Icon'

export default function NavBar({
  title,
  subtitle,
  onBack,
  right
}: {
  title: string
  subtitle?: string
  onBack?: () => void
  right?: React.ReactNode
}) {
  function back() {
    if (onBack) return onBack()
    Taro.navigateBack()
  }
  return (
    <View className='navbar'>
      <View className='navbar-back' onClick={back}>
        <Icon name='chevron-left' />
      </View>
      <View className='navbar-center'>
        <Text className='navbar-title'>{title}</Text>
        {subtitle ? <Text className='navbar-sub'>{subtitle}</Text> : null}
      </View>
      <View className='navbar-right'>{right}</View>
    </View>
  )
}