import React from 'react'
import { Text } from '@tarojs/components'

const PATHS: Record<string, React.ReactNode> = {
  utensils: (
    <>
      <path d='M6 3v7a2 2 0 0 0 2 2h0V3' />
      <path d='M8 12v9' />
      <path d='M4 3v4a2 2 0 0 0 4 0' />
      <path d='M17 3c-1.5 2-2 4.2-2 6.5 0 1.6.8 2.5 2 2.5s2-.9 2-2.5C19 7.2 18.5 5 17 3Z' />
      <path d='M17 12v9' />
    </>
  ),
  receipt: (
    <>
      <path d='M6 3h12v18l-2.5-1.6L13 21l-2.5-1.6L8 21l-2-1.6V3Z' />
      <path d='M9 8h6' />
      <path d='M9 12h6' />
      <path d='M9 16h4' />
    </>
  ),
  user: (
    <>
      <circle cx='12' cy='8' r='3.6' />
      <path d='M4.5 20.5c1-3.8 4-5.5 7.5-5.5s6.5 1.7 7.5 5.5' />
    </>
  ),
  cart: (
    <>
      <path d='M3 4h2.2l2.1 11.2a1.6 1.6 0 0 0 1.6 1.3h8.4a1.6 1.6 0 0 0 1.6-1.2L20.5 8H6.4' />
      <circle cx='9.5' cy='20' r='1.2' />
      <circle cx='17' cy='20' r='1.2' />
    </>
  ),
  search: (
    <>
      <circle cx='11' cy='11' r='6.5' />
      <path d='m20 20-3.6-3.6' />
    </>
  ),
  plus: (
    <>
      <path d='M12 5v14' />
      <path d='M5 12h14' />
    </>
  ),
  minus: <path d='M5 12h14' />,
  trash: (
    <>
      <path d='M4 7h16' />
      <path d='M9 7V4.5h6V7' />
      <path d='M6.5 7 7.5 20h9l1-13' />
      <path d='M10 11v5' />
      <path d='M14 11v5' />
    </>
  ),
  edit: (
    <>
      <path d='M4 20h4L19 9a2 2 0 0 0-2.8-2.8L5 17.2V20Z' />
      <path d='m13.8 7.6 2.8 2.8' />
    </>
  ),
  'chevron-right': <path d='m9 5 7 7-7 7' />,
  'chevron-left': <path d='m15 5-7 7 7 7' />,
  'arrow-right': (
    <>
      <path d='M5 12h14' />
      <path d='m13 6 6 6-6 6' />
    </>
  ),
  clock: (
    <>
      <circle cx='12' cy='12' r='8.5' />
      <path d='M12 7.5V12l3 2' />
    </>
  ),
  location: (
    <>
      <path d='M12 21s6.5-5.6 6.5-11a6.5 6.5 0 1 0-13 0C5.5 15.4 12 21 12 21Z' />
      <circle cx='12' cy='10' r='2.3' />
    </>
  ),
  phone: (
    <path d='M5 4h3.4l1.7 4.2-2.2 1.6a12.5 12.5 0 0 0 6.3 6.3l1.6-2.2L20 15.6V19a2 2 0 0 1-2 2C10.6 21 3 13.4 3 6a2 2 0 0 1 2-2Z' />
  ),
  ticket: (
    <>
      <path d='M4 7.5A1.5 1.5 0 0 1 5.5 6h13A1.5 1.5 0 0 1 20 7.5v2.2a2.3 2.3 0 0 0 0 4.6v2.2a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 16.5v-2.2a2.3 2.3 0 0 0 0-4.6V7.5Z' />
      <path d='M14.5 8v1.6' />
      <path d='M14.5 11.2v1.6' />
      <path d='M14.5 14.4V16' />
    </>
  ),
  heart: (
    <path d='M12 20s-7-4.4-7-9.6A4.1 4.1 0 0 1 9.1 6.3 4.4 4.4 0 0 1 12 8.1a4.4 4.4 0 0 1 2.9-1.8A4.1 4.1 0 0 1 19 10.4C19 15.6 12 20 12 20Z' />
  ),
  'heart-fill': (
    <path
      d='M12 20s-7-4.4-7-9.6A4.1 4.1 0 0 1 9.1 6.3 4.4 4.4 0 0 1 12 8.1a4.4 4.4 0 0 1 2.9-1.8A4.1 4.1 0 0 1 19 10.4C19 15.6 12 20 12 20Z'
      fill='currentColor'
    />
  ),
  settings: (
    <>
      <circle cx='12' cy='12' r='3.2' />
      <path d='M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M6 6l1.6 1.6M16.4 16.4 18 18M18 6l-1.6 1.6M7.6 16.4 6 18' />
    </>
  ),
  headset: (
    <>
      <path d='M4.5 13v-1.5a7.5 7.5 0 0 1 15 0V13' />
      <rect x='3.5' y='12.5' width='3.4' height='5.4' rx='1.4' />
      <rect x='17.1' y='12.5' width='3.4' height='5.4' rx='1.4' />
      <path d='M19 18v1a2.5 2.5 0 0 1-2.5 2.2H13' />
    </>
  ),
  check: <path d='m5 12.5 4.6 4.6L19 7.5' />,
  share: (
    <>
      <circle cx='6' cy='12' r='2.4' />
      <circle cx='18' cy='6' r='2.4' />
      <circle cx='18' cy='18' r='2.4' />
      <path d='m8.2 10.8 7.6-3.6' />
      <path d='m8.2 13.2 7.6 3.6' />
    </>
  ),
  star: (
    <path d='m12 4 2.3 4.9 5.2.7-3.8 3.7.9 5.3L12 16.1 7.4 18.6l.9-5.3L4.5 9.6l5.2-.7L12 4Z' />
  ),
  'star-fill': (
    <path
      d='m12 4 2.3 4.9 5.2.7-3.8 3.7.9 5.3L12 16.1 7.4 18.6l.9-5.3L4.5 9.6l5.2-.7L12 4Z'
      fill='currentColor'
    />
  ),
  chat: (
    <>
      <path d='M4.5 5.5h15v10.2H10l-4 3.3v-3.3H4.5V5.5Z' />
      <path d='M8 9.5h8' />
      <path d='M8 12.6h5' />
    </>
  ),
  wallet: (
    <>
      <rect x='3.5' y='6' width='17' height='13' rx='2.4' />
      <path d='M3.5 9.6h17' />
      <circle cx='16.4' cy='14.3' r='1.1' />
    </>
  ),
  shop: (
    <>
      <path d='M4 9.5 5.4 4h13.2L20 9.5' />
      <path d='M4 9.5a2.6 2.6 0 0 0 5.2 0 2.7 2.7 0 0 0 5.6 0 2.6 2.6 0 0 0 5.2 0' />
      <path d='M5.5 12v8h13v-8' />
      <path d='M10 20v-4.5h4V20' />
    </>
  ),
  close: (
    <>
      <path d='m6 6 12 12' />
      <path d='m18 6-12 12' />
    </>
  ),
  refresh: (
    <>
      <path d='M20 12a8 8 0 1 1-2.3-5.6' />
      <path d='M20 4.5V9h-4.5' />
    </>
  ),
  help: (
    <>
      <circle cx='12' cy='12' r='8.5' />
      <path d='M9.6 9.4a2.5 2.5 0 1 1 3.8 2.1c-.9.6-1.4 1.1-1.4 2.1' />
      <path d='M12 16.8v.4' />
    </>
  ),
  home: (
    <>
      <path d='M4 11 12 4l8 7' />
      <path d='M6 10v10h12V10' />
      <path d='M10 20v-5h4v5' />
    </>
  ),
  logout: (
    <>
      <path d='M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4' />
      <path d='M10 8l-4 4 4 4' />
      <path d='M6 12h10' />
    </>
  ),
  info: (
    <>
      <circle cx='12' cy='12' r='8.5' />
      <path d='M12 11v5.5' />
      <path d='M12 7.8v.4' />
    </>
  ),
  gift: (
    <>
      <rect x='4' y='8' width='16' height='4' rx='1' />
      <path d='M5.5 12v8h13v-8' />
      <path d='M12 8v12' />
      <path d='M12 8c-1.6 0-3.5-.6-3.5-2.2C8.5 4.4 10 4 11 5c.7.7 1 3 1 3Z' />
      <path d='M12 8c1.6 0 3.5-.6 3.5-2.2C15.5 4.4 14 4 13 5c-.7.7-1 3-1 3Z' />
    </>
  ),
  bag: (
    <>
      <path d='M5 8h14l-1 12H6L5 8Z' />
      <path d='M8.5 8V6.5a3.5 3.5 0 0 1 7 0V8' />
    </>
  ),
  truck: (
    <>
      <path d='M3 6h11v10H3z' />
      <path d='M14 9h4l3 3v4h-7' />
      <circle cx='7' cy='18' r='1.6' />
      <circle cx='17' cy='18' r='1.6' />
    </>
  ),
  sparkle: (
    <path d='M12 3.5 13.7 9l5.5 1.7-5.5 1.7L12 18l-1.7-5.6L4.8 10.7 10.3 9 12 3.5Z' />
  )
}

const FALLBACK: Record<string, string> = {
  utensils: '餐',
  receipt: '单',
  user: '我',
  cart: '车',
  search: '搜',
  plus: '+',
  minus: '−',
  trash: '删',
  edit: '改',
  'chevron-right': '›',
  'chevron-left': '‹',
  'arrow-right': '→',
  clock: '时',
  location: '址',
  phone: '电',
  ticket: '券',
  heart: '♡',
  'heart-fill': '♥',
  settings: '设',
  headset: '服',
  check: '✓',
  share: '享',
  star: '★',
  'star-fill': '★',
  chat: '聊',
  wallet: '包',
  shop: '店',
  close: '×',
  refresh: '新',
  help: '?',
  home: '首',
  logout: '退',
  info: 'i',
  gift: '礼',
  bag: '袋',
  truck: '送',
  sparkle: '✦'
}

export type IconName = keyof typeof PATHS | string

export function Icon({ name, className = '' }: { name: IconName; className?: string }) {
  if (process.env.TARO_ENV === 'h5') {
    return (
      <svg
        className={'icon ' + className}
        viewBox='0 0 24 24'
        fill='none'
        stroke='currentColor'
        strokeWidth='1.6'
        strokeLinecap='round'
        strokeLinejoin='round'
        aria-hidden='true'
      >
        {PATHS[name]}
      </svg>
    )
  }
  return <Text className={'icon-fallback ' + className}>{FALLBACK[name] || '·'}</Text>
}

export default Icon