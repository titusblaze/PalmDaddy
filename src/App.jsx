import { useEffect, useState } from 'react'
import Header from './components/Header.jsx'
import Hero from './components/Hero.jsx'
import Products from './components/Products.jsx'
import OurPalmDaddy from './components/OurPalmDaddy.jsx'
import Story from './components/Story.jsx'
import FindUs from './components/FindUs.jsx'
import Footer from './components/Footer.jsx'
import CartModal from './components/CartModal.jsx'
import ProductModal from './components/ProductModal.jsx'
import EnquiryModal from './components/EnquiryModal.jsx'
import { coffeeShot, products } from './data/products.js'
import CoffeeShot from './components/CoffeeShot.jsx'
import AdminDashboard from './components/AdminDashboard.jsx'
import { apiUrl } from './lib/api.js'

export default function App() {
  if (window.location.pathname.startsWith('/admin') || window.location.pathname.startsWith('/login') || window.location.pathname.startsWith('/staff')) return <AdminDashboard />
  return <Storefront />
}

function Storefront() {
  const [catalog, setCatalog] = useState(products)
  const [siteSettings, setSiteSettings] = useState({})
  const [cart, setCart] = useState({})
  const [cartOpen, setCartOpen] = useState(false)
  const [cartStep, setCartStep] = useState('cart')
  const [enquiryOpen, setEnquiryOpen] = useState(false)
  const [selectedProduct, setSelectedProduct] = useState(null)

  useEffect(() => {
    let live = true
    Promise.all([
      fetch(apiUrl('/api/products')).then(response => response.ok ? response.json() : Promise.reject()).then(data => { if (live && Array.isArray(data.products) && data.products.length) setCatalog(data.products) }).catch(() => {}),
      fetch(apiUrl('/api/settings')).then(response => response.ok ? response.json() : Promise.reject()).then(data => { if (live && data.settings) setSiteSettings(data.settings) }).catch(() => {}),
    ])
    return () => { live = false }
  }, [])
  const featuredCoffee = catalog.find(product => product.featured) || coffeeShot

  const count = Object.values(cart).reduce(
    (sum, item) => sum + item.quantity,
    0,
  )

  function add(product, quantity = 1, openCart = true) {
    setCart((previous) => ({
      ...previous,
      [product.id]: {
        ...product,
        quantity: (previous[product.id]?.quantity || 0) + quantity,
      },
    }))
    if (openCart) {
      setCartStep('cart')
      setCartOpen(true)
    }
  }

  function change(id, amount) {
    setCart((previous) => {
      const quantity = (previous[id]?.quantity || 0) + amount
      const next = { ...previous }

      if (quantity <= 0) {
        delete next[id]
      } else {
        next[id] = { ...next[id], quantity }
      }

      return next
    })
  }

  function openCart() {
    setCartStep('cart')
    setCartOpen(true)
  }

  return (
    <>
      <Header
        count={count}
        onCart={openCart}
        onEnquire={() => setEnquiryOpen(true)}
        settings={siteSettings}
      />
      <main>
        <Hero settings={siteSettings} />
        <Products products={catalog} onSelect={setSelectedProduct} settings={siteSettings} />
        {featuredCoffee && <CoffeeShot product={featuredCoffee} onAdd={add} settings={siteSettings} />}
        <Story settings={siteSettings} />
        <OurPalmDaddy settings={siteSettings} />
        <FindUs settings={siteSettings} />
      </main>
      <Footer settings={siteSettings} />
      {selectedProduct && (
        <ProductModal
          products={catalog}
          product={selectedProduct}
          onSelectProduct={setSelectedProduct}
          onClose={() => setSelectedProduct(null)}
          onAdd={(product, quantity) => add(product, quantity, false)}
          onOpenCart={openCart}
        />
      )}
      {cartOpen && (
        <CartModal
          cart={cart}
          settings={siteSettings}
          onClose={() => setCartOpen(false)}
          onChange={change}
          onOrderPlaced={() => { setCart({}); setCartOpen(false) }}
          step={cartStep}
          setStep={setCartStep}
        />
      )}
      {enquiryOpen && (
        <EnquiryModal settings={siteSettings} onClose={() => setEnquiryOpen(false)} />
      )}
    </>
  )
}
