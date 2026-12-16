import { useEffect, useState } from 'react'
import { MessageCircle, Menu, ShoppingBag, X } from 'lucide-react'
import Brand from './Brand.jsx'

export default function Header({ count, onCart, onEnquire, settings = {} }) {
  const [activeLink, setActiveLink] = useState('home')
  const [menuOpen, setMenuOpen] = useState(false)
  const [mobileScrollUp, setMobileScrollUp] = useState(false)

  const navigation = [
    ['home', 'Home'],
    ['shop', 'Our Drinks'],
    ['story', 'Our Story'],
    ['find-us', 'Find Us'],
  ]

  function navLinkClass(section) {
    return activeLink === section ? 'nav-active' : ''
  }

  useEffect(() => {
    const sectionIds = ['home', 'shop', 'story', 'find-us']
    const sections = sectionIds
      .map((id) => document.getElementById(id))
      .filter(Boolean)

    function updateActiveLink() {
      const activationPoint = window.innerHeight * 0.35
      let current = 'home'

      sections.forEach((section) => {
        if (section.getBoundingClientRect().top <= activationPoint) {
          current = section.id === 'find-us' ? 'find' : section.id
        }
      })

      if (
        window.innerHeight + window.scrollY >=
        document.documentElement.scrollHeight - 2
      ) {
        current = 'find'
      }

      setActiveLink(current)
    }

    updateActiveLink()
    window.addEventListener('scroll', updateActiveLink, { passive: true })
    window.addEventListener('resize', updateActiveLink)

    return () => {
      window.removeEventListener('scroll', updateActiveLink)
      window.removeEventListener('resize', updateActiveLink)
    }
  }, [])

  useEffect(() => {
    let previousY = window.scrollY
    const updateScrollDirection = () => {
      const currentY = window.scrollY
      const isMobile = window.matchMedia('(max-width: 760px)').matches
      setMobileScrollUp(isMobile && currentY > 24 && currentY < previousY)
      previousY = currentY
    }
    window.addEventListener('scroll', updateScrollDirection, { passive: true })
    window.addEventListener('resize', updateScrollDirection)
    return () => {
      window.removeEventListener('scroll', updateScrollDirection)
      window.removeEventListener('resize', updateScrollDirection)
    }
  }, [])

  useEffect(() => {
    if (!menuOpen) return undefined
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const closeOnEscape = (event) => event.key === 'Escape' && setMenuOpen(false)
    window.addEventListener('keydown', closeOnEscape)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', closeOnEscape)
    }
  }, [menuOpen])

  function navigate(event, section) {
    event.preventDefault()
    setActiveLink(section === 'find-us' ? 'find' : section)
    setMenuOpen(false)
    document.getElementById(section)?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    })
  }

  function renderNavigationLinks() {
    return navigation.map(([section, label]) => (
      <a
        key={section}
        className={navLinkClass(section === 'find-us' ? 'find' : section)}
        href={`#${section}`}
        onClick={(event) => navigate(event, section)}
      >
        {label}
      </a>
    ))
  }

  return (
    <header className={`site-header${mobileScrollUp ? ' is-mobile-scrolling-up' : ''}`}>
      <div className="header-inner">
        <button
          className="mobile-menu icon-button"
          aria-label={menuOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={menuOpen}
          aria-controls="mobile-navigation"
          onClick={() => setMenuOpen((open) => !open)}
        >
          {menuOpen ? <X size={21} /> : <Menu size={21} />}
        </button>
        <div className="header-left">
          <Brand logoUrl={settings.logo_url || '/palm-daddy-logo.png'} />
          <nav className="main-nav">{renderNavigationLinks()}</nav>
        </div>
        <div className="header-actions">
          <button className="cart-trigger" onClick={onCart} aria-label={`Open cart, ${count} items`}>
            <ShoppingBag size={16} strokeWidth={1.8} />
            <span>Cart</span>
            {count > 0 && <b>{count}</b>}
          </button>
          <button type="button" className="enquire-link" onClick={onEnquire}>
            <MessageCircle size={16} strokeWidth={1.8} />
            <span>Order / Enquire</span>
          </button>
        </div>
      </div>
      {menuOpen && (
        <div className="mobile-nav-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setMenuOpen(false)}>
          <nav className="mobile-nav-modal" id="mobile-navigation" role="dialog" aria-modal="true" aria-label="Main navigation">
            <div className="mobile-nav-heading">
              <span>PALM DADDY / MENU</span>
              <button className="icon-button" onClick={() => setMenuOpen(false)} aria-label="Close menu"><X size={21} /></button>
            </div>
            <div className="mobile-nav-links">{renderNavigationLinks()}</div>
          </nav>
        </div>
      )}
    </header>
  )
}
