import { FormEvent, ReactNode, useEffect, useMemo, useState } from 'react'
import { api, formatMoney, formatTime, getToken, setToken } from './api'

type Tab = 'dashboard' | 'orders' | 'pickup' | 'aftersale' | 'menu'

const STATUS_FILTERS = [
  { id: 'all', name: '全部' },
  { id: 'pending', name: '待付款' },
  { id: 'awaiting', name: '待履约' },
  { id: 'delivering', name: '配送中' },
  { id: 'done', name: '已完成' },
  { id: 'closed', name: '已取消' }
]

const NAV: { id: Tab; name: string; icon: IconName }[] = [
  { id: 'dashboard', name: '经营概览', icon: 'grid' },
  { id: 'orders', name: '订单履约', icon: 'receipt' },
  { id: 'pickup', name: '取餐核销', icon: 'bag' },
  { id: 'aftersale', name: '售后审核', icon: 'refresh' },
  { id: 'menu', name: '菜单库存', icon: 'list' }
]

const CATEGORY_NAME: Record<string, string> = {
  chef: '主厨推荐',
  nigiri: '手握寿司',
  sashimi: '刺身',
  roll: '卷物',
  temaki: '手卷',
  appetizer: '前菜',
  drink: '饮品'
}

export default function App() {
  const [authed, setAuthed] = useState(!!getToken())
  const [tab, setTab] = useState<Tab>('dashboard')
  const [storeId, setStoreId] = useState('')
  if (!authed) return <Login onOk={() => setAuthed(true)} />
  return (
    <div className="layout">
      <aside className="side">
        <div className="brand">
          <div className="brand-mark">鮨</div>
          <div>
            <h1>鮨 · 松本</h1>
            <p>商家后台</p>
          </div>
        </div>
        <nav>
          {NAV.map((item) => (
            <button key={item.id} className={tab === item.id ? 'active' : ''} onClick={() => setTab(item.id)}>
              <Icon name={item.icon} />
              {item.name}
            </button>
          ))}
        </nav>
        <button className="logout" onClick={() => { setToken(''); setAuthed(false) }}>
          <Icon name="logout" />
          退出登录
        </button>
      </aside>
      <main className="main">
        <header className="topbar">
          <div>
            <h2>{tabTitle(tab)}</h2>
            <p>当日鲜鱼，按份现做</p>
          </div>
          <label className="store-select">
            <span>门店</span>
            <select value={storeId} onChange={(e) => setStoreId(e.target.value)}>
              <option value="">全部门店</option>
              <option value="guomao">国贸店</option>
              <option value="wangjing">望京店</option>
            </select>
          </label>
        </header>
        {tab === 'dashboard' ? <Dashboard storeId={storeId} onOpenOrders={() => setTab('orders')} /> : null}
        {tab === 'orders' ? <Orders storeId={storeId} /> : null}
        {tab === 'pickup' ? <Pickup storeId={storeId} /> : null}
        {tab === 'aftersale' ? <AfterSales /> : null}
        {tab === 'menu' ? <Menu storeId={storeId || 'guomao'} usingDefaultStore={!storeId} /> : null}
      </main>
    </div>
  )
}

function tabTitle(tab: Tab) {
  return { dashboard: '经营概览', orders: '订单履约', pickup: '取餐核销', aftersale: '售后审核', menu: '菜单库存' }[tab]
}

function Login({ onOk }: { onOk: () => void }) {
  const [username, setUsername] = useState('admin')
  const [password, setPassword] = useState('shousi-admin')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const data = await api.login(username, password)
      setToken(data.token)
      onOk()
    } catch (err: any) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="login-wrap">
      <form className="login" onSubmit={submit}>
        <div className="brand login-brand">
          <div className="brand-mark">鮨</div>
          <div>
            <h1>鮨 · 松本</h1>
            <p>商家后台登录</p>
          </div>
        </div>
        <p className="login-tip">当日鲜鱼，按份现做</p>
        <label>账号<input value={username} onChange={(e) => setUsername(e.target.value)} /></label>
        <label>密码<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        {error ? <p className="error">{error}</p> : null}
        <button className="primary block" disabled={busy}>{busy ? '登录中…' : '登录'}</button>
      </form>
    </div>
  )
}

function Dashboard({ storeId, onOpenOrders }: { storeId: string; onOpenOrders: () => void }) {
  const [stats, setStats] = useState<any>(null)
  const [error, setError] = useState('')
  async function load() {
    try {
      setStats(await api.stats(storeId))
      setError('')
    } catch (e: any) {
      setError(e.message)
    }
  }
  useEffect(() => { load() }, [storeId])
  if (error) return <p className="error">{error}</p>
  if (!stats) return <p className="muted">正在加载经营数据…</p>
  const cards = [
    ['今日订单', stats.todayOrderCount, false],
    ['今日已支付', stats.todayPaidCount, false],
    ['今日营收', formatMoney(stats.todayRevenue), true],
    ['待接单', stats.counts.pendingAccept, false],
    ['制作中', stats.counts.making, false],
    ['待取餐', stats.counts.waitingPickup, false],
    ['配送中', stats.counts.delivering, false],
    ['待审售后', stats.pendingAfterSales, false]
  ] as const
  return (
    <div className="stack">
      <div className="stat-grid">
        {cards.map(([label, value, accent]) => (
          <div className="stat" key={label}>
            <div className="muted">{label}</div>
            <strong className={accent ? 'price' : ''}>{value}</strong>
          </div>
        ))}
      </div>
      <section className="panel">
        <div className="panel-head">
          <h3>最近订单</h3>
          <button className="text-btn" onClick={onOpenOrders}>查看全部</button>
        </div>
        <OrderCards orders={stats.recentOrders || []} onOpen={() => onOpenOrders()} />
      </section>
    </div>
  )
}

function Orders({ storeId }: { storeId: string }) {
  const [status, setStatus] = useState('all')
  const [q, setQ] = useState('')
  const [orders, setOrders] = useState<any[]>([])
  const [current, setCurrent] = useState<any>(null)
  const [error, setError] = useState('')
  const [rejectReason, setRejectReason] = useState('')
  async function load() {
    try {
      const data = await api.orders(status, storeId, q)
      setOrders(data.orders || [])
      setError('')
      if (current) {
        const next = (data.orders || []).find((o: any) => o.orderNo === current.orderNo)
        if (next) setCurrent(next)
      }
    } catch (e: any) {
      setError(e.message)
    }
  }
  useEffect(() => { load() }, [status, storeId])
  useEffect(() => {
    const timer = setInterval(load, 8000)
    return () => clearInterval(timer)
  }, [status, storeId, q, current?.orderNo])

  async function act(order: any, toStatus: string) {
    try {
      const next = await api.transition(order.orderNo, toStatus)
      setCurrent(next)
      load()
    } catch (e: any) {
      setError(e.message)
    }
  }

  return (
    <div className="split">
      <section className="panel">
        <div className="tabs">
          {STATUS_FILTERS.map((f) => (
            <button key={f.id} className={status === f.id ? 'active' : ''} onClick={() => setStatus(f.id)}>{f.name}</button>
          ))}
        </div>
        <div className="toolbar">
          <label className="search">
            <Icon name="search" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="订单号 / 取餐码 / 电话" />
          </label>
          <button className="ghost" onClick={load}>查询</button>
        </div>
        {error ? <p className="error">{error}</p> : null}
        <OrderCards orders={orders} onOpen={setCurrent} activeNo={current?.orderNo} />
      </section>
      <section className="panel detail">
        {!current ? <Empty text="选择订单查看详情并履约" /> : (
          <>
            <div className="detail-status">
              <p className="muted">{current.deliveryType === 'pickup' ? '到店自取' : '外卖配送'}</p>
              <h3>{current.statusText}</h3>
              <p className="muted">{current.storeName}</p>
            </div>
            <div className="info-block">
              <div className="row"><span>订单编号</span><span>{current.orderNo}</span></div>
              <div className="row"><span>下单时间</span><span>{formatTime(current.createdAt)}</span></div>
              <div className="row"><span>实付金额</span><strong className="price">{formatMoney(current.totalAmount)}</strong></div>
              {current.pickupCode ? <div className="row"><span>取餐码</span><strong className="pickup-code">{current.pickupCode}</strong></div> : null}
              {current.address ? <div className="row top"><span>配送信息</span><span>{current.address.name} {current.address.phone}<br />{current.address.detail}</span></div> : null}
              {current.contact ? <div className="row"><span>联系人</span><span>{current.contact.name} {current.contact.phone || ''}</span></div> : null}
              {current.remark ? <div className="row top"><span>备注</span><span>{current.remark}</span></div> : null}
            </div>
            <div className="dish-list">
              {(current.items || []).map((it: any) => (
                <div className="dish-line" key={it.key}>
                  <Thumb src={it.image} alt={it.name} />
                  <div>
                    <strong>{it.name}</strong>
                    <p className="muted">{it.specText || '默认规格'} × {it.qty}</p>
                  </div>
                  <span>{formatMoney(it.subtotal)}</span>
                </div>
              ))}
            </div>
            <div className="actions">
              {current.status === 'PENDING_ACCEPT' ? <button className="primary" onClick={() => act(current, 'MAKING')}>接单</button> : null}
              {current.status === 'MAKING' && current.deliveryType === 'pickup' ? <button className="primary" onClick={() => act(current, 'WAITING_PICKUP')}>出餐完成</button> : null}
              {current.status === 'MAKING' && current.deliveryType !== 'pickup' ? <button className="primary" onClick={() => act(current, 'DELIVERING')}>开始配送</button> : null}
              {current.status === 'WAITING_PICKUP' || current.status === 'DELIVERING' ? <button className="primary" onClick={() => act(current, 'COMPLETED')}>完成订单</button> : null}
            </div>
            {current.status === 'PENDING_ACCEPT' ? (
              <div className="reject">
                <input value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} placeholder="拒单原因" />
                <button className="ghost" onClick={async () => {
                  if (!rejectReason.trim()) return setError('请填写拒单原因')
                  try {
                    const next = await api.reject(current.orderNo, rejectReason.trim())
                    setCurrent(next)
                    setRejectReason('')
                    load()
                  } catch (e: any) {
                    setError(e.message)
                  }
                }}>拒单并退款</button>
              </div>
            ) : null}
          </>
        )}
      </section>
    </div>
  )
}

function OrderCards({ orders, onOpen, activeNo }: { orders: any[]; onOpen: (order: any) => void; activeNo?: string }) {
  if (!orders.length) return <Empty text="暂无订单" />
  return (
    <div className="order-list">
      {orders.map((o) => {
        const items = o.items || []
        const first = items[0]
        const count = items.reduce((n: number, it: any) => n + Number(it.qty || 0), 0)
        return (
          <button key={o.orderNo} className={'order-card' + (activeNo === o.orderNo ? ' active' : '')} onClick={() => onOpen(o)}>
            <div className="row">
              <span className="order-no">{o.orderNo}</span>
              <span className={'status status-' + o.status}>{o.statusText}</span>
            </div>
            <div className="order-goods">
              <Thumb src={first?.image} alt={first?.name || '菜品'} />
              <div className="order-goods-info">
                <strong>{first?.name || '订单商品'}{items.length > 1 ? ' 等' : ''}</strong>
                <p className="muted">{o.storeName} · {o.deliveryType === 'pickup' ? '到店自取' : '外卖配送'} · {count} 件</p>
              </div>
              <strong className="price">{formatMoney(o.totalAmount)}</strong>
            </div>
            <p className="hint">{formatTime(o.createdAt)}</p>
          </button>
        )
      })}
    </div>
  )
}

function Pickup({ storeId }: { storeId: string }) {
  const [code, setCode] = useState('')
  const [result, setResult] = useState<any>(null)
  const [error, setError] = useState('')
  async function submit(e: FormEvent) {
    e.preventDefault()
    try {
      const order = await api.verifyPickup(code.trim(), storeId)
      setResult(order)
      setError('')
      setCode('')
    } catch (err: any) {
      setResult(null)
      setError(err.message)
    }
  }
  return (
    <section className="panel pickup">
      {result ? (
        <div className="success">
          <div className="success-icon"><Icon name="check" /></div>
          <h3>取餐完成</h3>
          <p>订单 {result.orderNo} 已核销。</p>
          <button className="primary" onClick={() => setResult(null)}>继续核销</button>
        </div>
      ) : (
        <>
          <h3>输入顾客取餐码</h3>
          <p className="muted">仅待取餐订单可以核销。</p>
          <form className="pickup-form" onSubmit={submit}>
            <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="4 位取餐码" maxLength={8} />
            <button className="primary">核销完成</button>
          </form>
          {error ? <p className="error">{error}</p> : null}
        </>
      )}
    </section>
  )
}

function AfterSales() {
  const [items, setItems] = useState<any[]>([])
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  async function load() {
    try {
      const data = await api.afterSales()
      setItems(data.items || [])
      setError('')
    } catch (e: any) {
      setError(e.message)
    }
  }
  useEffect(() => { load() }, [])
  const pending = useMemo(() => items.filter((it) => it.status === 'pending'), [items])
  return (
    <div className="stack">
      {error ? <p className="error">{error}</p> : null}
      <p className="muted">待审核 {pending.length} 单</p>
      {!items.length ? <section className="panel"><Empty text="暂无售后申请" /></section> : items.map((it) => (
        <section className="panel aftersale-card" key={it.id}>
          <div className="row">
            <strong>{it.orderNo}</strong>
            <span className={'status ' + (it.status === 'pending' ? 'status-PENDING_ACCEPT' : '')}>{it.status === 'pending' ? '待审核' : it.progressText}</span>
          </div>
          <p>{it.type} · {it.reason}</p>
          {it.note ? <p className="muted">审核备注：{it.note}</p> : null}
          {it.status === 'pending' ? (
            <div className="toolbar">
              <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="审核备注，可选" />
              <button className="primary" onClick={async () => {
                try {
                  await api.reviewAfterSale(it.id, 'approved', note)
                  setNote('')
                  load()
                } catch (e: any) {
                  setError(e.message)
                }
              }}>同意并退款</button>
              <button className="ghost" onClick={async () => {
                try {
                  await api.reviewAfterSale(it.id, 'rejected', note)
                  setNote('')
                  load()
                } catch (e: any) {
                  setError(e.message)
                }
              }}>拒绝</button>
            </div>
          ) : null}
        </section>
      ))}
    </div>
  )
}

function Menu({ storeId, usingDefaultStore }: { storeId: string; usingDefaultStore: boolean }) {
  const [dishes, setDishes] = useState<any[]>([])
  const [q, setQ] = useState('')
  const [categoryId, setCategoryId] = useState('all')
  const [error, setError] = useState('')
  async function load() {
    try {
      const data = await api.menu(storeId)
      setDishes(data.dishes || [])
      setError('')
    } catch (e: any) {
      setError(e.message)
    }
  }
  useEffect(() => { load() }, [storeId])
  const shown = dishes.filter((d) => {
    const hit = !q || (d.name + d.desc).includes(q)
    const cat = categoryId === 'all' || d.categoryId === categoryId
    return hit && cat
  })
  return (
    <div className="menu-layout">
      <aside className="cats">
        <button className={categoryId === 'all' ? 'active' : ''} onClick={() => setCategoryId('all')}>全部</button>
        {Object.entries(CATEGORY_NAME).map(([id, name]) => (
          <button key={id} className={categoryId === id ? 'active' : ''} onClick={() => setCategoryId(id)}>{name}</button>
        ))}
      </aside>
      <section className="panel">
        <div className="toolbar">
          <label className="search">
            <Icon name="search" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="搜索寿司、刺身、手卷" />
          </label>
          <button className="ghost" onClick={load}>刷新</button>
        </div>
        {usingDefaultStore ? <p className="hint">当前按国贸店库存管理，可在右上角切换门店。</p> : null}
        {error ? <p className="error">{error}</p> : null}
        {!shown.length ? <Empty text="没有符合条件的菜品" /> : shown.map((d) => (
          <article className="menu-card" key={d.id}>
            <Thumb src={d.image} alt={d.name} large />
            <div className="menu-info">
              <div className="row">
                <strong>{d.name}</strong>
                <span className="price">{formatMoney(d.unitPriceDefault || d.price)}{d.hasExtraPrice ? ' 起' : ''}</span>
              </div>
              <p className="muted">{d.desc}</p>
              <p className="hint">{CATEGORY_NAME[d.categoryId] || d.categoryId} · {d.onSale ? '上架' : '下架'}{d.soldOut ? ' · 售罄' : ''}</p>
              <div className="menu-ops">
                <label>
                  库存
                  <input
                    className="stock"
                    type="number"
                    min={0}
                    defaultValue={d.stockRemaining}
                    onBlur={async (e) => {
                      const remaining = Number(e.target.value)
                      if (remaining === d.stockRemaining) return
                      try {
                        await api.updateMenu({ storeId, dishId: d.id, remaining })
                        load()
                      } catch (err: any) {
                        setError(err.message)
                      }
                    }}
                  />
                </label>
                <button className="ghost" onClick={async () => {
                  try {
                    await api.updateMenu({ storeId, dishId: d.id, onSale: !d.onSale })
                    load()
                  } catch (err: any) {
                    setError(err.message)
                  }
                }}>
                  {d.onSale ? '下架' : '上架'}
                </button>
              </div>
            </div>
          </article>
        ))}
      </section>
    </div>
  )
}

function Thumb({ src, alt, large }: { src?: string; alt: string; large?: boolean }) {
  return <img className={'thumb' + (large ? ' large' : '')} src={src || ''} alt={alt} />
}

function Empty({ text }: { text: string }) {
  return (
    <div className="empty">
      <div className="empty-icon"><Icon name="list" /></div>
      <p>{text}</p>
    </div>
  )
}

type IconName = 'grid' | 'receipt' | 'bag' | 'refresh' | 'list' | 'logout' | 'search' | 'check'

function Icon({ name }: { name: IconName }) {
  const paths: Record<IconName, ReactNode> = {
    grid: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>,
    receipt: <><path d="M7 3h10a1 1 0 0 1 1 1v16l-3-1.5L12 20l-3-1.5L6 20V4a1 1 0 0 1 1-1z" /><path d="M9 8h6M9 12h6" /></>,
    bag: <><path d="M6 8h12l-1 12H7L6 8z" /><path d="M9 8V7a3 3 0 0 1 6 0v1" /></>,
    refresh: <><path d="M20 12a8 8 0 1 1-2.2-5.5" /><path d="M20 4v5h-5" /></>,
    list: <><path d="M8 7h12M8 12h12M8 17h12" /><path d="M4 7h.01M4 12h.01M4 17h.01" /></>,
    logout: <><path d="M10 5H6a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h4" /><path d="M14 16l4-4-4-4M8 12h10" /></>,
    search: <><circle cx="11" cy="11" r="6" /><path d="M20 20l-3.5-3.5" /></>,
    check: <path d="M5 12.5l4.2 4.2L19 7" />
  }
  return (
    <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths[name]}
    </svg>
  )
}
