import React, { useEffect, useState } from 'react'
import ReactDOM from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
import Taro, { parseRoute } from '../h5-shim/taro'
import { queryClient } from './query'
import Icon from './components/Icon'
import './app.scss'
import './h5-responsive.css'

import MenuPage from './pages/menu/index'
import OrdersPage from './pages/orders/index'
import ProfilePage from './pages/profile/index'
import DishDetailPage from './pages/dish-detail/index'
import CartPage from './pages/cart/index'
import CheckoutPage from './pages/checkout/index'
import PayResultPage from './pages/pay-result/index'
import OrderDetailPage from './pages/order-detail/index'
import AddressPage from './pages/address/index'
import CouponsPage from './pages/coupons/index'
import ReviewPage from './pages/review/index'
import FavoritesPage from './pages/favorites/index'
import SearchPage from './pages/search/index'
import StoresPage from './pages/stores/index'
import AftersalePage from './pages/aftersale/index'
import HelpPage from './pages/help/index'
import SettingsPage from './pages/settings/index'
import LoginPage from './pages/login/index'
import ContactPage from './pages/contact/index'
import TrackPage from './pages/track/index'

const pages: Record<string, React.ComponentType> = {
  '/pages/menu/index': MenuPage,
  '/pages/orders/index': OrdersPage,
  '/pages/profile/index': ProfilePage,
  '/pages/dish-detail/index': DishDetailPage,
  '/pages/cart/index': CartPage,
  '/pages/checkout/index': CheckoutPage,
  '/pages/pay-result/index': PayResultPage,
  '/pages/order-detail/index': OrderDetailPage,
  '/pages/address/index': AddressPage,
  '/pages/coupons/index': CouponsPage,
  '/pages/review/index': ReviewPage,
  '/pages/favorites/index': FavoritesPage,
  '/pages/search/index': SearchPage,
  '/pages/stores/index': StoresPage,
  '/pages/aftersale/index': AftersalePage,
  '/pages/help/index': HelpPage,
  '/pages/settings/index': SettingsPage,
  '/pages/login/index': LoginPage,
  '/pages/contact/index': ContactPage,
  '/pages/track/index': TrackPage
}

const TABS = [
  { path: '/pages/menu/index', label: '点餐', icon: 'utensils' },
  { path: '/pages/orders/index', label: '订单', icon: 'receipt' },
  { path: '/pages/profile/index', label: '我的', icon: 'user' }
]

function App() {
  const [route, setRoute] = useState(parseRoute())
  useEffect(() => {
    const onHash = () => {
      setRoute(parseRoute())
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', onHash)
    Taro.eventCenter.on('route', onHash)
    if (!location.hash) location.hash = '#/pages/menu/index'
    else onHash()
    return () => {
      window.removeEventListener('hashchange', onHash)
      Taro.eventCenter.off('route', onHash)
    }
  }, [])
  const Page = pages[route.path] || MenuPage
  const showTabbar = TABS.some((t) => t.path === route.path)
  return (
    <div className={showTabbar ? 'h5-has-tabbar' : ''}>
      <Page />
      {showTabbar ? (
        <div className='h5-tabbar'>
          {TABS.map((t) => (
            <a key={t.path} href={`#${t.path}`} className={route.path === t.path ? 'active' : ''}>
              <Icon name={t.icon} />
              <span>{t.label}</span>
            </a>
          ))}
        </div>
      ) : null}
    </div>
  )
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={queryClient}>
    <App />
  </QueryClientProvider>
)