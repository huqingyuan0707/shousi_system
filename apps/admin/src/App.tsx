import { useEffect, useState } from 'react'
import { api, getToken, setToken } from './api'

type Tab = 'orders' | 'aftersale' | 'menu'

export default function App() {
  const [authed, setAuthed] = useState(!!getToken())
  const [tab, setTab] = useState<Tab>('orders')
  if (!authed) return <Login onOk={() => setAuthed(true)} />
  return (
    <div className="layout">
      <aside className="side">
        <h2>鮨 · 松本</h2>
        <button className={tab === 'orders' ? 'active' : ''} onClick={() => setTab('orders')}>订单看板</button>
        <button className={tab === 'aftersale' ? 'active' : ''} onClick={() => setTab('aftersale')}>售后审核</button>
        <button className={tab === 'menu' ? 'active' : ''} onClick={() => setTab('menu')}>菜单库存</button>
        <button onClick={() => { setToken(''); setAuthed(false) }}>退出</button>
      </aside>
      <main className="main">
        {tab === 'orders' ? <Orders /> : null}
        {tab === 'aftersale' ? <AfterSales /> : null}
        {tab === 'menu' ? <Menu /> : null}
      </main>
    </div>
  )
}

function Login({ onOk }: { onOk: () => void }) {
  const [username, setUsername] = useState('admin')
  const [password, setPassword] = useState('shousi-admin')
  const [error, setError] = useState('')
  async function submit() {
    try {
      const data = await api.login(username, password)
      setToken(data.token)
      onOk()
    } catch (e: any) {
      setError(e.message)
    }
  }
  return (
    <div className="login">
      <h2>商家登录</h2>
      <p><input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="账号" /></p>
      <p><input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="密码" /></p>
      {error ? <p>{error}</p> : null}
      <button className="primary" onClick={submit}>登录</button>
    </div>
  )
}

function Orders() {
  const [orders, setOrders] = useState<any[]>([])
  const [error, setError] = useState('')
  async function load() {
    try {
      const data = await api.orders('all')
      setOrders(data.orders || [])
    } catch (e: any) {
      setError(e.message)
    }
  }
  useEffect(() => { load() }, [])

  async function act(order: any, toStatus: string) {
    await api.transition(order.orderNo, toStatus)
    load()
  }

  return (
    <div>
      <h1>订单看板</h1>
      {error ? <p>{error}</p> : null}
      {orders.map((o) => (
        <div className="card" key={o.orderNo}>
          <div className="row"><strong>{o.orderNo}</strong><span>{o.statusText}</span></div>
          <div>{o.storeName} · {o.deliveryType === 'pickup' ? '自取' : '外卖'} · ¥{(o.totalAmount / 100).toFixed(2)}</div>
          <div className="row" style={{ marginTop: 8 }}>
            {o.status === 'PENDING_ACCEPT' ? <button className="primary" onClick={() => act(o, 'MAKING')}>接单</button> : null}
            {o.status === 'PENDING_ACCEPT' ? <button className="ghost" onClick={async () => { const reason = prompt('拒单原因') || ''; if (reason) { await api.reject(o.orderNo, reason); load() } }}>拒单</button> : null}
            {o.status === 'MAKING' && o.deliveryType === 'pickup' ? <button className="primary" onClick={() => act(o, 'WAITING_PICKUP')}>出餐完成</button> : null}
            {o.status === 'MAKING' && o.deliveryType !== 'pickup' ? <button className="primary" onClick={() => act(o, 'DELIVERING')}>开始配送</button> : null}
            {o.status === 'WAITING_PICKUP' || o.status === 'DELIVERING' ? <button className="primary" onClick={() => act(o, 'COMPLETED')}>完成</button> : null}
          </div>
        </div>
      ))}
    </div>
  )
}

function AfterSales() {
  const [items, setItems] = useState<any[]>([])
  async function load() {
    const data = await api.afterSales()
    setItems(data.items || [])
  }
  useEffect(() => { load() }, [])
  return (
    <div>
      <h1>售后审核</h1>
      {items.map((it) => (
        <div className="card" key={it.id}>
          <div>{it.orderNo} · {it.type} · {it.status}</div>
          <div>{it.reason}</div>
          {it.status === 'pending' ? (
            <div className="row">
              <button className="primary" onClick={async () => { await api.reviewAfterSale(it.id, 'approved'); load() }}>同意</button>
              <button className="ghost" onClick={async () => { await api.reviewAfterSale(it.id, 'rejected'); load() }}>拒绝</button>
            </div>
          ) : <div>{it.progressText}</div>}
        </div>
      ))}
    </div>
  )
}

function Menu() {
  const [storeId, setStoreId] = useState('guomao')
  const [dishes, setDishes] = useState<any[]>([])
  async function load(id = storeId) {
    const data = await api.menu(id)
    setDishes(data.dishes || [])
  }
  useEffect(() => { load() }, [])
  return (
    <div>
      <h1>菜单库存</h1>
      <p>
        <button className="ghost" onClick={() => { setStoreId('guomao'); load('guomao') }}>国贸店</button>
        <button className="ghost" onClick={() => { setStoreId('wangjing'); load('wangjing') }}>望京店</button>
      </p>
      {dishes.map((d) => (
        <div className="card row" key={d.id}>
          <div>{d.name} · 库存 {d.stockRemaining} · {d.onSale ? '上架' : '下架'}</div>
          <div>
            <button className="ghost" onClick={async () => { await api.updateMenu({ storeId, dishId: d.id, remaining: (d.stockRemaining || 0) + 1 }); load() }}>+1</button>
            <button className="ghost" onClick={async () => { await api.updateMenu({ storeId, dishId: d.id, onSale: !d.onSale }); load() }}>{d.onSale ? '下架' : '上架'}</button>
          </div>
        </div>
      ))}
    </div>
  )
}
