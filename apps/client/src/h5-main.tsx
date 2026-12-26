import React, { useEffect, useState } from 'react'
import ReactDOM from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
import Taro, { parseRoute } from '../h5-shim/taro'
import { queryClient } from './query'
import './app.scss'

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

function App() {
  const [route, setRoute] = useState(parseRoute())
  useEffect(() => {
    const onHash = () => setRoute(parseRoute())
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
  const tabs = ['/pages/menu/index', '/pages/orders/index', '/pages/profile/index']
  return (
    <div>
      <Page />
      {tabs.includes(route.path) ? (
        <div style={{ position: 'fixed', left: 0, right: 0, bottom: 0, display: 'flex', background: '#fff', borderTop: '1px solid #e8e0d4' }}>
          <a href="#/pages/menu/index" style={{ flex: 1, textAlign: 'center', padding: 12 }}>点餐</a>
          <a href="#/pages/orders/index" style={{ flex: 1, textAlign: 'center', padding: 12 }}>订单</a>
          <a href="#/pages/profile/index" style={{ flex: 1, textAlign: 'center', padding: 12 }}>我的</a>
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
