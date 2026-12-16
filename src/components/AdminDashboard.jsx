import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, BarChart3, Bell, BellRing, Check, LogOut, PackagePlus, RefreshCw, Save, Volume2, VolumeX, X } from 'lucide-react'
import { apiUrl } from '../lib/api.js'

const STAFF_KEY_STORAGE = 'palm-daddy-staff-key'
const STAFF_NAME_STORAGE = 'palm-daddy-staff-name'
const OWNER_KEY_STORAGE = 'palm-daddy-owner-key'
const emptyProduct = { name: '', category: 'Pathaneer', detail: '', description: '', ingredients: '', price: '', image: '', active: true, featured: false, tag: '' }

async function playOrderChime(context) {
  if (!context) return
  if (context.state === 'suspended') {
    try { await context.resume() } catch { return }
  }
  if (context.state !== 'running') return
  const notes = [659.25, 880]
  const start = context.currentTime
  notes.forEach((frequency, index) => {
    const oscillator = context.createOscillator()
    const gain = context.createGain()
    const at = start + index * 0.16
    oscillator.type = 'sine'
    oscillator.frequency.setValueAtTime(frequency, at)
    gain.gain.setValueAtTime(0.0001, at)
    gain.gain.exponentialRampToValueAtTime(0.09, at + 0.025)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.24)
    oscillator.connect(gain); gain.connect(context.destination)
    oscillator.start(at); oscillator.stop(at + 0.25)
  })
}

async function api(path, key, options = {}) {
  const response = await fetch(apiUrl(path), { ...options, headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), Authorization: `Bearer ${key}`, ...options.headers } })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.error || 'Request failed.')
  return data
}

export default function AdminDashboard() {
  const path = window.location.pathname.replace(/\/$/, '')
  const ownerMode = path === '/admin' || path === '/owner-login'
  const storageKey = ownerMode ? OWNER_KEY_STORAGE : STAFF_KEY_STORAGE
  const [key, setKey] = useState(() => sessionStorage.getItem(storageKey) || localStorage.getItem(storageKey) || '')
  const [activeStaffName, setActiveStaffName] = useState(() => sessionStorage.getItem(STAFF_NAME_STORAGE) || localStorage.getItem(STAFF_NAME_STORAGE) || '')
  const [rememberStaff, setRememberStaff] = useState(() => Boolean(localStorage.getItem(STAFF_KEY_STORAGE)))
  const [newOrderNotice, setNewOrderNotice] = useState(null)
  const [lastNewOrderNotice, setLastNewOrderNotice] = useState(null)
  const [notificationCount, setNotificationCount] = useState(0)
  const [finishProgress, setFinishProgress] = useState(null)
  const [soundEnabled, setSoundEnabled] = useState(() => localStorage.getItem('palm-daddy-order-sound') !== 'off')
  const knownOrderIds = useRef(null)
  const notificationAudio = useRef(null)
  const isLogin = (path === '/login' && !key) || (ownerMode && !sessionStorage.getItem(OWNER_KEY_STORAGE))
  const [ownerId, setOwnerId] = useState('')
  const [loginValue, setLoginValue] = useState('')
  const [section, setSection] = useState('orders')
  const [period, setPeriod] = useState('day')
  const [date, setDate] = useState(new Date().toLocaleDateString('en-CA'))
  const [orders, setOrders] = useState([])
  const [paymentDrafts, setPaymentDrafts] = useState({})
  const [statusDrafts, setStatusDrafts] = useState({})
  const [report, setReport] = useState(null)
  const [products, setProducts] = useState([])
  const [siteSettings, setSiteSettings] = useState([])
  const [settingsDraft, setSettingsDraft] = useState({})
  const [staffMembers, setStaffMembers] = useState([])
  const [staffName, setStaffName] = useState('')
  const [generatedKey, setGeneratedKey] = useState('')
  const [productForm, setProductForm] = useState(emptyProduct)
  const [editingId, setEditingId] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const loadData = useCallback(async () => {
    if (!key) return
    setBusy(true); setError('')
    try {
      const [orderData, reportData, productData, settingsData, staffData] = await Promise.all([
        api(ownerMode ? '/api/admin/orders' : '/api/staff/orders', key),
        ...(ownerMode ? [api(`/api/admin/reports?period=${period}&date=${date}`, key), api('/api/admin/products', key), api('/api/admin/settings', key), api('/api/admin/staff', key)] : [Promise.resolve(null), Promise.resolve(null), Promise.resolve(null), Promise.resolve(null)]),
      ])
      const fetchedOrders = orderData.orders || []
      setOrders(fetchedOrders)
      if (!ownerMode && knownOrderIds.current === null) {
        knownOrderIds.current = new Set(fetchedOrders.map(order => order.orderId))
        setNotificationCount(new Set(fetchedOrders.filter(order => order.status === 'New').map(order => order.orderId)).size)
      }
      setReport(reportData); setProducts(productData?.products || [])
      if (settingsData?.settings) { setSiteSettings(settingsData.settings); setSettingsDraft(Object.fromEntries(settingsData.settings.map(item => [item.key, item.value]))) }
      setStaffMembers(staffData?.staff || [])
    } catch (e) { setError(e.message) } finally { setBusy(false) }
  }, [key, period, date, ownerMode])

  useEffect(() => { loadData() }, [loadData])
  useEffect(() => { if (!ownerMode && path === '/login' && key) window.location.replace('/staff') }, [key, ownerMode, path])
  useEffect(() => {
    if (ownerMode || !soundEnabled) return undefined
    const unlockAudio = () => {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext
      if (!AudioContextClass) return
      if (!notificationAudio.current) notificationAudio.current = new AudioContextClass()
      if (notificationAudio.current.state === 'suspended') notificationAudio.current.resume().catch(() => {})
    }
    window.addEventListener('pointerdown', unlockAudio)
    return () => window.removeEventListener('pointerdown', unlockAudio)
  }, [ownerMode, soundEnabled])
  useEffect(() => {
    if (ownerMode || !key) return undefined
    const checkForNewOrders = async () => {
      try {
        const data = await api('/api/staff/orders', key)
        const freshOrders = data.orders || []
        const currentIds = new Set(freshOrders.map(order => order.orderId))
        if (knownOrderIds.current === null) {
          knownOrderIds.current = currentIds
          setNotificationCount(new Set(freshOrders.filter(order => order.status === 'New').map(order => order.orderId)).size)
          return
        }
        const arrived = [...currentIds].filter(id => !knownOrderIds.current.has(id))
        knownOrderIds.current = currentIds
        if (arrived.length) {
          setOrders(freshOrders)
          const notice = { count: arrived.length, orderId: arrived[0] }
          setNewOrderNotice(notice)
          setLastNewOrderNotice(notice)
          setNotificationCount(count => count + arrived.length)
          if (soundEnabled) void playOrderChime(notificationAudio.current)
        }
      } catch { /* The normal refresh control reports API errors. */ }
    }
    const timer = window.setInterval(checkForNewOrders, 15000)
    return () => window.clearInterval(timer)
  }, [key, ownerMode, soundEnabled])
  useEffect(() => {
    if (ownerMode || path !== '/staff' || !key) return undefined
    const title = document.title
    const favicon = document.querySelector('link[rel~="icon"]')
    const faviconHref = favicon?.getAttribute('href') || ''
    const faviconType = favicon?.getAttribute('type') || ''
    if (!notificationCount) {
      document.title = 'Palm Daddy — Nature, poured'
      if (favicon && faviconHref.startsWith('data:image/svg+xml')) {
        favicon.setAttribute('href', '/palm-daddy-favicon.png?v=3')
        if (faviconType) favicon.setAttribute('type', faviconType)
        else favicon.removeAttribute('type')
      }
      return () => { document.title = title }
    }

    const countLabel = notificationCount > 99 ? '99+' : String(notificationCount)
    document.title = `🔴 ${countLabel} new order${notificationCount === 1 ? '' : 's'} — Palm Daddy`
    if (favicon) {
      const badgeIcon = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#090a08"/><g fill="none" stroke="#f7f2e8" stroke-linecap="round" stroke-width="4"><path d="M32 34v17M32 31C24 18 15 20 11 23c8 0 13 4 18 11M32 31c8-13 17-11 21-8-8 0-13 4-18 11M32 29c-2-12 3-18 7-20 1 8-1 13-5 20M32 29c2-12-3-18-7-20-1 8 1 13 5 20"/></g><circle cx="51" cy="13" r="10" fill="#090a08"/><circle cx="51" cy="13" r="7" fill="#ef4444"/></svg>'
      favicon.setAttribute('type', 'image/svg+xml')
      favicon.setAttribute('href', `data:image/svg+xml,${encodeURIComponent(badgeIcon)}`)
    }
    return () => {
      document.title = title
      if (favicon) {
        favicon.setAttribute('href', faviconHref.startsWith('data:image/svg+xml') ? '/palm-daddy-favicon.png?v=3' : faviconHref)
        if (faviconType) favicon.setAttribute('type', faviconType)
        else favicon.removeAttribute('type')
      }
    }
  }, [notificationCount, ownerMode, path, key])
  const groupedOrders = useMemo(() => {
    const map = new Map()
    for (const line of orders) {
      if (!map.has(line.orderId)) map.set(line.orderId, { ...line, items: [] })
      map.get(line.orderId).items.push(line)
    }
    return [...map.values()].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
  }, [orders])
  const todayIndia = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date())
  const allFinishedOrders = groupedOrders.filter(order => order.status === 'Completed')
  const finishedToday = allFinishedOrders.filter(order => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date(order.completedAt || order.createdAt)) === todayIndia)
  const visibleOrders = section === 'finished'
    ? (ownerMode ? allFinishedOrders : finishedToday)
    : groupedOrders.filter(order => order.status !== 'Completed')

  function logIn(event) {
    event.preventDefault(); const candidate = loginValue.trim()
    api('/api/auth/verify', candidate, ownerMode ? { headers: { 'X-Admin-Id': ownerId.trim() } } : {}).then(result => {
      if ((ownerMode && result.role !== 'owner') || (!ownerMode && result.role !== 'staff')) throw new Error(ownerMode ? 'Check the owner ID and key.' : 'Use a valid staff key.')
      if (ownerMode) sessionStorage.setItem(storageKey, candidate)
      else if (rememberStaff) {
        localStorage.setItem(storageKey, candidate); sessionStorage.removeItem(storageKey)
        localStorage.setItem(STAFF_NAME_STORAGE, result.staffName || 'Staff'); sessionStorage.removeItem(STAFF_NAME_STORAGE)
      }
      else {
        sessionStorage.setItem(storageKey, candidate); localStorage.removeItem(storageKey)
        sessionStorage.setItem(STAFF_NAME_STORAGE, result.staffName || 'Staff'); localStorage.removeItem(STAFF_NAME_STORAGE)
      }
      if (!ownerMode) setActiveStaffName(result.staffName || 'Staff')
      window.location.assign(ownerMode ? '/admin' : '/staff')
    }).catch(e => setError(e.message))
  }
  function logOut() { sessionStorage.removeItem(storageKey); localStorage.removeItem(storageKey); sessionStorage.removeItem(STAFF_NAME_STORAGE); localStorage.removeItem(STAFF_NAME_STORAGE); setKey(''); window.location.assign(ownerMode ? '/admin' : '/login') }
  async function toggleOrderSound() {
    if (soundEnabled) {
      setSoundEnabled(false); localStorage.setItem('palm-daddy-order-sound', 'off'); return
    }
    const AudioContextClass = window.AudioContext || window.webkitAudioContext
    if (!AudioContextClass) { setError('Order sound is not supported in this browser.'); return }
    if (!notificationAudio.current) notificationAudio.current = new AudioContextClass()
    try {
      await notificationAudio.current.resume()
      setSoundEnabled(true); localStorage.setItem('palm-daddy-order-sound', 'on')
      void playOrderChime(notificationAudio.current)
    } catch { setError('Could not enable order sound in this browser.') }
  }
  async function initializeSheets() {
    setBusy(true); setError(''); setMessage('')
    try { const result = await api('/api/admin/setup', key, { method: 'POST', body: '{}' }); setMessage(`Sheets ready. ${result.seededProducts} starter products loaded.`); await loadData() }
    catch (e) { setError(e.message) } finally { setBusy(false) }
  }
  async function updateOrder(orderId, patch) {
    setError(''); setMessage('')
    try {
      await api(`${ownerMode ? '/api/admin' : '/api/staff'}/orders/${encodeURIComponent(orderId)}`, key, { method: 'PATCH', body: JSON.stringify(patch) })
      setMessage(`${orderId} updated.`)
      void loadData()
      return true
    }
    catch (e) { setError(e.message); return false }
  }
  function paymentDraft(order) {
    return paymentDrafts[order.orderId] || { amountReceived: order.amountReceived > 0 || order.status === 'Completed' ? order.amountReceived : '', paymentMode: order.paymentMode || '' }
  }
  function orderDecision(order) {
    return statusDrafts[order.orderId] ?? (['Completed', 'Cancelled'].includes(order.status) ? order.status : '')
  }
  function setPaymentDraft(order, patch) {
    setPaymentDrafts(current => ({
      ...current,
      [order.orderId]: { ...paymentDraft(order), ...patch },
    }))
  }
  async function finishOrder(order) {
    const draft = paymentDraft(order)
    const decision = orderDecision(order)
    const missing = []
    if (!decision) missing.push('Status')
    if (decision === 'Completed' && (draft.amountReceived === '' || draft.amountReceived === null || draft.amountReceived === undefined || !Number.isFinite(Number(draft.amountReceived)))) missing.push('Amount received')
    if (decision === 'Completed' && !draft.paymentMode) missing.push('Payment mode')
    if (missing.length) { setError(`Fill in ${missing.join(', ')} before saving this order.`); return }
    const patch = decision === 'Cancelled'
      ? { status: 'Cancelled', amountReceived: order.amountReceived || 0, paymentMode: order.paymentMode || '' }
      : { status: 'Completed', amountReceived: Number(draft.amountReceived), paymentMode: draft.paymentMode }
    const startedAt = Date.now()
    setFinishProgress({ phase: 'saving', orderId: order.orderId, status: decision })
    const saved = await updateOrder(order.orderId, patch)
    await new Promise(resolve => window.setTimeout(resolve, Math.max(0, 2000 - (Date.now() - startedAt))))
    if (saved) {
      setPaymentDrafts(current => { const next = { ...current }; delete next[order.orderId]; return next })
      setStatusDrafts(current => { const next = { ...current }; delete next[order.orderId]; return next })
      setFinishProgress({ phase: 'success', orderId: order.orderId, status: decision })
      if (order.status === 'New') setNotificationCount(count => Math.max(0, count - 1))
      setNewOrderNotice(current => current?.orderId === order.orderId ? null : current)
      setLastNewOrderNotice(current => current?.orderId === order.orderId ? null : current)
    } else {
      setFinishProgress({ phase: 'error', orderId: order.orderId, status: decision })
    }
  }
  function editProduct(product) {
    setEditingId(product.id); setProductForm({ ...product, ingredients: (product.ingredients || []).join(', ') }); setSection('products'); window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  async function saveProduct(event) {
    event.preventDefault(); setError(''); setMessage('')
    const body = { ...productForm, price: Number(productForm.price), ingredients: String(productForm.ingredients).split(',').map(s => s.trim()).filter(Boolean) }
    try {
      await api(editingId ? `/api/admin/products/${encodeURIComponent(editingId)}` : '/api/admin/products', key, { method: editingId ? 'PUT' : 'POST', body: JSON.stringify(body) })
      setProductForm(emptyProduct); setEditingId(''); setMessage(editingId ? 'Product updated.' : 'Product added to the catalog.'); await loadData()
    } catch (e) { setError(e.message) }
  }
  async function archiveProduct(product) {
    if (!window.confirm(`Hide ${product.name} from the store?`)) return
    try { await api(`/api/admin/products/${encodeURIComponent(product.id)}`, key, { method: 'DELETE' }); setMessage(`${product.name} hidden from the store.`); await loadData() }
    catch (e) { setError(e.message) }
  }
  async function saveSiteSettings(event) {
    event.preventDefault(); setError(''); setMessage('')
    try { const result = await api('/api/admin/settings', key, { method: 'PUT', body: JSON.stringify({ settings: settingsDraft }) }); setMessage(`Saved ${result.updated} website settings.`); await loadData() }
    catch (e) { setError(e.message) }
  }
  async function generateStaffKey(event) {
    event.preventDefault(); setError(''); setMessage(''); setGeneratedKey('')
    try { const result = await api('/api/admin/staff', key, { method: 'POST', body: JSON.stringify({ name: staffName }) }); setStaffName(''); setGeneratedKey(result.key); setMessage(`Access key created for ${result.staff.name}. Copy it now; it will not be shown again.`); await loadData() }
    catch (e) { setError(e.message) }
  }
  async function toggleStaff(member) {
    try { await api(`/api/admin/staff/${encodeURIComponent(member.id)}`, key, { method: 'PATCH', body: JSON.stringify({ active: !member.active }) }); setMessage(`${member.name} access ${member.active ? 'disabled' : 'enabled'}.`); await loadData() }
    catch (e) { setError(e.message) }
  }

  if (isLogin || !key) return <div className="admin-login-page"><form className="admin-login-card" onSubmit={logIn}>
    <a className="admin-back-link" href="/"><ArrowLeft size={15} /> Storefront</a>
    <span className="admin-kicker">PALM DADDY · {ownerMode ? 'OWNER CONTROL' : 'STAFF PORTAL'}</span><h1>{ownerMode ? 'Owner login' : 'Staff login'}</h1>
    <p>{ownerMode ? 'Private owner access for reports, product catalog, and Google Sheets settings.' : 'Enter the staff key to view orders, record payments, and process or cancel.'}</p>
    {ownerMode && <label>Owner ID<input autoFocus required autoComplete="username" value={ownerId} onChange={e => setOwnerId(e.target.value)} placeholder="Enter owner ID" /></label>}
    <label>{ownerMode ? 'Owner access key' : 'Staff access key'}<input autoFocus={!ownerMode} required autoComplete="current-password" type="password" value={loginValue} onChange={e => setLoginValue(e.target.value)} placeholder="Enter access key" /></label>
    {!ownerMode && <label className="admin-remember-row"><input type="checkbox" checked={rememberStaff} onChange={e => setRememberStaff(e.target.checked)} /> Remember me on this device</label>}
    {!ownerMode && <small className="admin-login-hint">Select this on the shop device to stay signed in between days. Lost keys must be replaced by the owner.</small>}
    {error && <div className="admin-alert is-error">{error}</div>}
    <button className="admin-primary" type="submit">Sign in <span>→</span></button><a className="admin-switch-login" href={ownerMode ? '/login' : '/admin'}>{ownerMode ? 'Staff login' : 'Owner control login'}</a>
  </form></div>

  return <div className="admin-page">
    <header className="admin-topbar"><a className="admin-brand" href="/">PALM DADDY <small>{ownerMode ? 'OWNER CONTROL' : 'STAFF ORDERS'}</small></a><div>{!ownerMode && <span className="admin-user-badge"><span className="admin-user-avatar">{activeStaffName.slice(0, 1).toUpperCase() || 'S'}</span><b>{activeStaffName || 'Staff'}</b></span>}{!ownerMode && <button className="admin-notification-button" aria-label={`${notificationCount} notifications`} title={notificationCount ? `${notificationCount} new order notifications` : 'No new order notifications'} onClick={() => { if (lastNewOrderNotice) { setNewOrderNotice({ ...lastNewOrderNotice, count: notificationCount }); setLastNewOrderNotice(null); setNotificationCount(0) } }}><Bell size={17} />{notificationCount > 0 && <span>{notificationCount > 99 ? '99+' : notificationCount}</span>}</button>}{!ownerMode && <button className={`admin-notification-button ${soundEnabled ? 'is-sound-on' : 'is-sound-off'}`} aria-label={soundEnabled ? 'Turn order sound off' : 'Turn order sound on'} title={soundEnabled ? 'Order sound is on' : 'Enable order sound'} onClick={toggleOrderSound}>{soundEnabled ? <Volume2 size={17} /> : <VolumeX size={17} />}</button>}<a className="admin-store-link" href="/">View store</a><button className="admin-logout" onClick={logOut}><LogOut size={15} /> Log out</button></div></header>
    <main className="admin-main">
      <div className="admin-title-row"><div><span className="admin-kicker">OPERATIONS · BENGALURU</span><h1>{ownerMode ? 'Owner dashboard' : 'Customer orders'}</h1><p>{ownerMode ? 'Orders, collections, sales reports, and your full drinks catalog.' : 'Review incoming orders, record collected payment, process or cancel.'}</p></div><button className="admin-refresh" disabled={busy} onClick={loadData}><RefreshCw size={15} /> Refresh</button></div>
      {(error || message) && <div className={`admin-alert ${error ? 'is-error' : ''}`}>{error || message}<button onClick={() => { setError(''); setMessage('') }}><X size={14} /></button></div>}
      {!ownerMode && newOrderNotice && <div className="admin-new-order-notice" role="status"><BellRing size={20} /><div><b>{newOrderNotice.count === 1 ? 'New order received' : `${newOrderNotice.count} new orders received`}</b><span>{newOrderNotice.orderId}{newOrderNotice.count > 1 ? ' and more' : ''}</span></div><button className="admin-primary" onClick={() => { setSection('orders'); setNewOrderNotice(null); setLastNewOrderNotice(null); setNotificationCount(0); window.scrollTo({ top: 0, behavior: 'smooth' }) }}>View order</button><button className="admin-notice-close" aria-label="Dismiss notification" onClick={() => { setNewOrderNotice(null); setLastNewOrderNotice(null); setNotificationCount(0) }}><X size={16} /></button></div>}
      {ownerMode && <section className="admin-report-panel"><div className="admin-section-heading"><div><BarChart3 size={18} /><h2>Sales reports</h2></div><div className="admin-report-filters"><select value={period} onChange={e => setPeriod(e.target.value)}><option value="day">Daily</option><option value="month">Monthly</option></select><input type={period === 'day' ? 'date' : 'month'} value={period === 'day' ? date : date.slice(0, 7)} onChange={e => setDate(period === 'day' ? e.target.value : `${e.target.value}-01`)} /></div></div>
        <div className="admin-kpis"><article><span>Orders</span><strong>{report?.orderCount ?? '—'}</strong></article><article><span>Sales</span><strong>₹{report?.revenue ?? '—'}</strong></article><article><span>Received</span><strong>₹{report?.amountReceived ?? '—'}</strong></article><article><span>Cash received</span><strong>₹{report?.cashReceived ?? '—'}</strong></article><article><span>Online received</span><strong>₹{report?.onlineReceived ?? '—'}</strong></article><article><span>Units sold</span><strong>{report?.unitsSold ?? '—'}</strong></article><article><span>Avg. order</span><strong>₹{report?.averageOrderValue ?? '—'}</strong></article><article><span>Cancelled</span><strong>{report?.cancelledOrders ?? '—'}</strong></article></div>
        <div className="admin-products-report"><b>Best sellers</b>{report?.topProducts?.length ? report.topProducts.slice(0, 5).map(p => <span key={p.product}>{p.product} <small>{p.units} sold · ₹{p.revenue}</small></span>) : <span className="admin-muted">No sales in this period yet.</span>}</div>
      </section>}
      <nav className="admin-tabs"><button className={section === 'orders' ? 'active' : ''} onClick={() => setSection('orders')}>Orders <span>{groupedOrders.filter(order => order.status !== 'Completed').length}</span></button><button className={section === 'finished' ? 'active' : ''} onClick={() => setSection('finished')}>{ownerMode ? 'Finished orders' : 'Finished today'} <span>{ownerMode ? allFinishedOrders.length : finishedToday.length}</span></button>{ownerMode && <><button className={section === 'settings' ? 'active' : ''} onClick={() => setSection('settings')}>Website Settings</button><button className={section === 'products' ? 'active' : ''} onClick={() => setSection('products')}>Products <span>{products.length}</span></button><button className={section === 'staff' ? 'active' : ''} onClick={() => setSection('staff')}>Staff Access <span>{staffMembers.length}</span></button><button onClick={initializeSheets} disabled={busy}>Initialize Sheets</button></>}</nav>
      {(section === 'orders' || section === 'finished') ? <section className="admin-content-panel"><div className="admin-section-heading"><div><h2>{section === 'finished' ? (ownerMode ? 'All finished orders' : 'Finished today') : 'Customer orders'}</h2><p>{section === 'finished' ? (ownerMode ? 'Complete finished-order history.' : `Finished orders for ${todayIndia}; this list starts fresh each day.`) : 'Order lines are stored individually in Sheets; status, amount received, and payment mode apply to the whole order.'}</p></div></div>
        {visibleOrders.length ? <div className="admin-order-list">{visibleOrders.map(order => <article className={`admin-order-card ${order.status === 'Cancelled' ? 'is-cancelled' : ''}`} key={order.orderId}>
          <div className="admin-order-head"><div><b>{order.orderId}</b><span>{new Date(order.createdAt).toLocaleString('en-IN')}</span></div><strong>₹{order.total}</strong></div>
          <div className="admin-order-info"><span><b>{order.name}</b> · {order.phone}</span><span>{order.fulfillment}{order.tableNumber ? ` · Table ${order.tableNumber}` : ''}{order.preferredTime ? ` · ${order.preferredTime}` : ''}</span>{order.address && <span>{order.address}</span>}</div>
          <div className="admin-order-lines">{order.items.map((line, i) => <div className="admin-order-line" key={`${line.productId || line.product}-${i}`}><div className="admin-order-product"><b>{line.product}</b><small>{line.category || 'Product'}</small></div><span className="admin-order-quantity">× {line.quantity}</span><strong>₹{line.lineTotal}</strong></div>)}</div>
          {(() => { const draft = paymentDraft(order); const decision = orderDecision(order); const isFinal = ['Completed', 'Cancelled'].includes(order.status); const isCancelling = decision === 'Cancelled'; return <><div className="admin-order-controls"><label>Status<select required value={decision} disabled={isFinal} onChange={e => { const nextStatus = e.target.value; setStatusDrafts(current => ({ ...current, [order.orderId]: nextStatus })); if (nextStatus === 'Completed') setPaymentDraft(order, { amountReceived: order.total }) }}><option value="">Select status</option><option value="Completed">Completed</option><option value="Cancelled">Cancel</option></select></label><label>Amount received (₹)<input type="number" min="0" max={order.total} step="1" value={draft.amountReceived} disabled={isFinal || isCancelling} onChange={e => setPaymentDraft(order, { amountReceived: e.target.value })} /></label><label>Payment mode<select value={draft.paymentMode} disabled={isFinal || isCancelling} onChange={e => setPaymentDraft(order, { paymentMode: e.target.value })}><option value="">Select mode</option><option value="Cash">Cash</option><option value="Online">Online</option></select></label></div><div className="admin-order-actions">{isFinal ? <span className={`admin-order-final-state ${order.status === 'Cancelled' ? 'is-cancelled' : ''}`}>{order.status === 'Completed' ? 'Order finished' : 'Order cancelled'}</span> : <button className={isCancelling ? 'admin-cancel-order' : 'admin-finish-order'} onClick={() => finishOrder(order)}>{isCancelling ? 'Save cancellation' : 'Finish order'}</button>}</div></> })()}
          <div className="admin-payment-line"><span>Received <b>₹{order.amountReceived || 0}</b></span><span>Balance <b>₹{Math.max(0, order.total - (order.amountReceived || 0))}</b></span></div>
        </article>)}</div> : <div className="admin-empty">{section === 'finished' ? 'No finished orders for this view yet.' : 'Orders appear here after a customer submits checkout.'}</div>}
      </section> : ownerMode && section === 'products' ? <section className="admin-content-panel"><div className="admin-section-heading"><div><h2>Catalog manager</h2><p>Add Pathaneer, Fresh Juice, or any future product category without changing code.</p></div></div>
        <form className="admin-product-form" onSubmit={saveProduct}><h3>{editingId ? 'Edit product' : 'Add a product'}</h3><div className="admin-form-grid"><label>Product name<input required value={productForm.name} onChange={e => setProductForm({ ...productForm, name: e.target.value })} /></label><label>Category<input required list="product-category-options" value={productForm.category} onChange={e => setProductForm({ ...productForm, category: e.target.value })} placeholder="Pathaneer, Fresh Juice…" /><datalist id="product-category-options">{[...new Set(products.map(p => p.category))].map(c => <option key={c} value={c} />)}<option value="Pathaneer"/><option value="Fresh Juice"/></datalist></label><label>Price (₹)<input required min="0" type="number" value={productForm.price} onChange={e => setProductForm({ ...productForm, price: e.target.value })} /></label><label>Image URL<input required type="url" value={productForm.image} onChange={e => setProductForm({ ...productForm, image: e.target.value })} /></label><label className="wide">Short detail<input value={productForm.detail} onChange={e => setProductForm({ ...productForm, detail: e.target.value })} placeholder="Orange · Mint · Fresh Juice" /></label><label className="wide">Description<textarea rows="2" value={productForm.description} onChange={e => setProductForm({ ...productForm, description: e.target.value })} /></label><label className="wide">Ingredients <small>comma separated</small><input value={productForm.ingredients} onChange={e => setProductForm({ ...productForm, ingredients: e.target.value })} /></label><label>Tag<input value={productForm.tag} onChange={e => setProductForm({ ...productForm, tag: e.target.value })} /></label><label className="admin-checkbox"><input type="checkbox" checked={productForm.featured} onChange={e => setProductForm({ ...productForm, featured: e.target.checked })} /> Show in coffee feature section</label>{productForm.featured && <><label>Feature heading<input value={productForm.featureTitle || ''} onChange={e => setProductForm({ ...productForm, featureTitle: e.target.value })} /></label><label>Feature label<input value={productForm.featureEyebrow || ''} onChange={e => setProductForm({ ...productForm, featureEyebrow: e.target.value })} /></label><label className="wide">Feature description<input value={productForm.featureDescription || ''} onChange={e => setProductForm({ ...productForm, featureDescription: e.target.value })} /></label></>}</div><div className="admin-form-buttons"><button className="admin-primary" type="submit"><Save size={15}/>{editingId ? 'Save changes' : 'Add product'}</button>{editingId && <button type="button" className="admin-secondary" onClick={() => { setEditingId(''); setProductForm(emptyProduct) }}>Cancel edit</button>}</div></form>
        <div className="admin-catalog-list">{products.map(product => <article key={product.id}><img src={product.image} alt=""/><div><b>{product.name}</b><span>{product.category} · ₹{product.price} {product.active ? '' : '· Hidden'}</span></div><button onClick={() => editProduct(product)}>Edit</button>{product.active && <button className="admin-cancel-order" onClick={() => archiveProduct(product)}>Hide</button>}</article>)}</div>
      </section> : ownerMode && section === 'settings' ? <section className="admin-content-panel"><div className="admin-section-heading"><div><h2>Website settings</h2><p>Edit copy, images, contact links, opening hours, and shop location from the Site Settings sheet.</p></div></div>
        <form className="admin-settings-form" onSubmit={saveSiteSettings}>{[...new Set(siteSettings.map(item => item.section))].map(sectionName => <fieldset key={sectionName}><legend>{sectionName}</legend><div className="admin-form-grid">{siteSettings.filter(item => item.section === sectionName).map(item => <label className={item.type === 'textarea' ? 'wide' : ''} key={item.key}>{item.description}{item.type === 'textarea' ? <textarea rows="3" value={settingsDraft[item.key] ?? ''} onChange={e => setSettingsDraft({ ...settingsDraft, [item.key]: e.target.value })} /> : <input type={item.type === 'url' ? 'url' : item.type === 'number' ? 'number' : 'text'} min={item.type === 'number' ? '0' : undefined} step={item.type === 'number' ? '1' : undefined} value={settingsDraft[item.key] ?? ''} onChange={e => setSettingsDraft({ ...settingsDraft, [item.key]: e.target.value })} />}</label>)}</div></fieldset>)}<button className="admin-primary" type="submit"><Save size={15}/>Save website settings</button></form>
      </section> : ownerMode && section === 'staff' ? <section className="admin-content-panel"><div className="admin-section-heading"><div><h2>Staff access keys</h2><p>Create an individual login for each staff member. The key is shown once; the sheet stores only its SHA-256 hash.</p></div></div>
        <form className="admin-staff-form" onSubmit={generateStaffKey}><label>Staff name<input required minLength="2" value={staffName} onChange={e => setStaffName(e.target.value)} placeholder="e.g. Staff member name" /></label><button className="admin-primary" type="submit"><PackagePlus size={15}/>Generate staff key</button></form>
        <p className="admin-staff-key-hint">Easy-to-remember format: Name-PD-####, for example Titus-PD-5509. Copy it for the staff member; if forgotten, issue a new key.</p>
        {generatedKey && <div className="admin-generated-key"><span>Copy this key now. It cannot be retrieved later.</span><code>{generatedKey}</code><button className="admin-secondary" onClick={() => navigator.clipboard.writeText(generatedKey)}>Copy key</button></div>}
        <div className="admin-catalog-list">{staffMembers.length ? staffMembers.map(member => <article key={member.id}><div className="admin-staff-avatar">{member.name.slice(0,1).toUpperCase()}</div><div><b>{member.name}</b><span>{member.id} · {member.active ? 'Active' : 'Disabled'} · Last used: {member.lastUsed ? new Date(member.lastUsed).toLocaleString('en-IN') : 'Never'}</span></div><button onClick={() => toggleStaff(member)}>{member.active ? 'Disable' : 'Enable'}</button></article>) : <div className="admin-empty">No staff keys created yet.</div>}</div>
      </section> : null}
      {finishProgress && <div className="admin-progress-backdrop"><section className={`admin-progress-modal is-${finishProgress.phase}`} role="dialog" aria-modal="true" aria-labelledby="order-progress-title">
        {finishProgress.phase === 'saving' ? <div className="admin-progress-visual"><svg viewBox="0 0 56 56" aria-hidden="true"><circle className="admin-progress-track" cx="28" cy="28" r="23"/><circle className="admin-progress-ring" cx="28" cy="28" r="23"/></svg><span>2s</span></div> : <div className={`admin-progress-check ${finishProgress.phase === 'error' ? 'is-error' : ''}`}>{finishProgress.phase === 'success' ? <Check size={30} /> : <X size={28} />}</div>}
        <span className="admin-kicker">ORDER · {finishProgress.orderId}</span>
        <h2 id="order-progress-title">{finishProgress.phase === 'saving' ? 'Saving order' : finishProgress.phase === 'error' ? 'Could not save order' : finishProgress.status === 'Cancelled' ? 'Order cancelled' : 'Order completed'}</h2>
        <p>{finishProgress.phase === 'saving' ? 'Updating the order and payment details…' : finishProgress.phase === 'error' ? (error || 'Please try again. The order was not marked complete.') : 'Order details are saved successfully.'}</p>
        {finishProgress.phase !== 'saving' && <button className="admin-primary" onClick={() => setFinishProgress(null)}>OK</button>}
      </section></div>}
    </main>
  </div>
}
