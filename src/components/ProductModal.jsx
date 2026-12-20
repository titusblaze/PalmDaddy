import { useEffect, useRef, useState } from 'react'
import { Check, ChevronLeft, ChevronRight, Minus, Plus, X } from 'lucide-react'
import { apiUrl } from '../lib/api'

export default function ProductModal({
  products,
  product,
  onClose,
  onAdd,
  onSelectProduct,
  onOpenCart,
}) {
  const [quantity, setQuantity] = useState(1)
  const [added, setAdded] = useState(false)
  const [isDragging, setIsDragging] = useState(false)

  const [showClosedPopup, setShowClosedPopup] = useState(false)
  const [checkingShopStatus, setCheckingShopStatus] = useState(false)
  const [shopOpen, setShopOpen] = useState(true)

  const touchStartX = useRef(null)
  const mouseStartX = useRef(null)
  const wheelLocked = useRef(false)
  const wheelTimer = useRef(null)

  const catalog = products.filter((item) => !item.featured)
  const index = catalog.findIndex((item) => item.id === product.id)

  // Check shop opening status when Product Modal is opened.
  useEffect(() => {
    let active = true

    async function checkShopStatus() {
      setCheckingShopStatus(true)

      try {
        const response = await fetch(apiUrl('/api/order-status'))

        if (!response.ok) {
          throw new Error('Could not check shop opening status.')
        }

        const data = await response.json()

        if (!active) return

        const isOpen = Boolean(data.isOpen)

        setShopOpen(isOpen)

        if (!isOpen) {
          setShowClosedPopup(true)
        } else {
          setShowClosedPopup(false)
        }
      } catch (error) {
        console.error('Shop status check failed:', error)

        if (active) {
          // Allow the modal to open if the status API is temporarily unavailable.
          // The backend must still validate the order before saving it.
          setShopOpen(true)
          setShowClosedPopup(false)
        }
      } finally {
        if (active) {
          setCheckingShopStatus(false)
        }
      }
    }

    checkShopStatus()

    return () => {
      active = false
    }
  }, [])

  // Reset product quantity when changing products.
  useEffect(() => {
    setQuantity(1)
    setAdded(false)
  }, [product.id])

  // Keyboard navigation.
  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        if (showClosedPopup) {
          onClose()
        } else {
          onClose()
        }
      }

      if (
        !showClosedPopup &&
        !checkingShopStatus &&
        event.key === 'ArrowLeft'
      ) {
        navigate(-1)
      }

      if (
        !showClosedPopup &&
        !checkingShopStatus &&
        event.key === 'ArrowRight'
      ) {
        navigate(1)
      }
    }

    window.addEventListener('keydown', onKeyDown)

    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [index, onClose, catalog, showClosedPopup, checkingShopStatus])

  // Clear wheel timer.
  useEffect(() => {
    return () => window.clearTimeout(wheelTimer.current)
  }, [])

  function navigate(direction) {
    if (!catalog.length) return

    const nextIndex =
      (index + direction + catalog.length) % catalog.length

    setQuantity(1)
    onSelectProduct(catalog[nextIndex])
  }

  // Prevent ordering when the shop is closed.
  function handleOrdering(action) {
  if (checkingShopStatus) {
    return
  }

  if (!shopOpen) {
    setShowClosedPopup(true)
    return
  }

  if (action === 'add') {
    onAdd(product, quantity)
    setQuantity(1)
    setAdded(true)
    return
  }

  if (!added) {
    onAdd(product, quantity)
  }

  onClose()
  onOpenCart()
}

  // While checking the shop status, do not show the product modal.
  // if (checkingShopStatus) {
  //   return null
  // }

  // If the shop is closed, show only the Time Out popup.
  if (!shopOpen || showClosedPopup) {
    return (
      <div className="product-modal-backdrop product-timeout-backdrop">
        <section
          className="product-modal-timeout"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="product-timeout-title"
          aria-describedby="product-timeout-copy"
        >
          <h2 id="product-timeout-title">
            Sorry...! Time Out 🌙
          </h2>

          <p id="product-timeout-copy">
            Thank you for choosing Palm Daddy! ❤️ Today's ordering time
            has ended. We need enough time to prepare your drinks fresh
            and maintain their quality. Please visit us again during
            our next opening hours.
          </p>

          <button
            type="button"
            className="product-modal-add"
            onClick={onClose}
            autoFocus
          >
            OK
          </button>
        </section>
      </div>
    )
  }

  return (
    <div className="product-modal-backdrop">
      <section
        className="product-modal"
        role="dialog"
        aria-modal="true"
        aria-label={`${product.name} details`}
        onPointerDown={(event) => {
          if (
            event.pointerType !== 'mouse' ||
            event.button !== 0 ||
            event.target.closest('button')
          ) {
            return
          }

          event.preventDefault()
          mouseStartX.current = event.clientX
          setIsDragging(true)
          event.currentTarget.setPointerCapture(event.pointerId)
        }}
        onPointerUp={(event) => {
          if (mouseStartX.current === null) return

          const deltaX = event.clientX - mouseStartX.current

          mouseStartX.current = null
          setIsDragging(false)

          if (Math.abs(deltaX) > 55) {
            navigate(deltaX < 0 ? 1 : -1)
          }
        }}
        onPointerCancel={() => {
          mouseStartX.current = null
          setIsDragging(false)
        }}
        onWheel={(event) => {
          const horizontalSwipe =
            Math.abs(event.deltaX) > 18 &&
            Math.abs(event.deltaX) > Math.abs(event.deltaY) * 1.15

          if (!horizontalSwipe) return

          event.preventDefault()

          if (wheelLocked.current) return

          wheelLocked.current = true

          navigate(event.deltaX > 0 ? 1 : -1)

          window.clearTimeout(wheelTimer.current)

          wheelTimer.current = window.setTimeout(() => {
            wheelLocked.current = false
          }, 520)
        }}
        onTouchStart={(event) => {
          touchStartX.current = event.changedTouches[0].clientX
        }}
        onTouchEnd={(event) => {
          if (touchStartX.current === null) return

          const deltaX =
            event.changedTouches[0].clientX - touchStartX.current

          if (Math.abs(deltaX) > 55) {
            navigate(deltaX < 0 ? 1 : -1)
          }

          touchStartX.current = null
        }}
        style={{
          cursor: isDragging ? 'grabbing' : 'grab',
          userSelect: isDragging ? 'none' : 'auto',
        }}
      >
        <button
          className="product-modal-close"
          onClick={onClose}
          aria-label="Close product details"
        >
          <X size={20} />
        </button>

        <button
          className="product-modal-arrow product-modal-arrow-desktop previous"
          onClick={() => navigate(-1)}
          aria-label="Previous product"
        >
          <ChevronLeft />
        </button>

        <div className="product-modal-image">
          <img
            src={product.image}
            alt={product.name}
            draggable="false"
          />
        </div>

        <div className="product-modal-content">
          <span className="product-modal-eyebrow">
            PALM DADDY · SIGNATURE DRINK
          </span>

          <h2>{product.name}</h2>

          <p className="product-modal-detail">
            {product.detail}
          </p>

          <p className="product-modal-description">
            {product.description}
          </p>

          <h3>Ingredients</h3>

          <div className="product-ingredients">
            {product.ingredients.map((ingredient) => (
              <span key={ingredient}>
                {ingredient}
              </span>
            ))}
          </div>

          <div className="product-modal-purchase">
            <strong className="product-modal-price">
              ₹{product.price}
            </strong>

            <div className="product-quantity" aria-label="Quantity">
              <button
                onClick={() =>
                  setQuantity((value) => {
                    const nextQuantity = Math.max(0, value - 1)

                    if (nextQuantity === 0) {
                      setAdded(false)
                    }

                    return nextQuantity
                  })
                }
                aria-label="Decrease quantity"
              >
                <Minus size={16} />
              </button>

              <span>{quantity}</span>

              <button
                onClick={() => setQuantity((value) => value + 1)}
                aria-label="Increase quantity"
              >
                <Plus size={16} />
              </button>
            </div>
          </div>

          <div className="product-modal-actions">
            <button
              className={`product-modal-add${added ? ' is-added' : ''}`}
              disabled={quantity === 0}
              onClick={() => handleOrdering('add')}
            >
              {added && <Check size={18} />}

              {added ? 'Added to Cart' : 'Add to Cart'} · ₹
              {product.price * quantity}
            </button>

            <button
              className="product-modal-order"
              disabled={quantity === 0}
              onClick={() => handleOrdering('order')}
            >
              Order Now <ChevronRight size={17} />
            </button>
          </div>

          <div className="product-modal-mobile-navigation">
            <button
              onClick={() => navigate(-1)}
              aria-label="Previous product"
            >
              <ChevronLeft size={18} />
            </button>

            <span>
              {index + 1} / {catalog.length}
            </span>

            <button
              onClick={() => navigate(1)}
              aria-label="Next product"
            >
              <ChevronRight size={18} />
            </button>
          </div>
        </div>

        <button
          className="product-modal-arrow product-modal-arrow-desktop next"
          onClick={() => navigate(1)}
          aria-label="Next product"
        >
          <ChevronRight />
        </button>
      </section>
    </div>
  )
}