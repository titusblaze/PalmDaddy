import { useState } from 'react'
import { ArrowLeft, Minus, Plus, X } from 'lucide-react'
import { apiUrl } from '../lib/api.js'

export default function CartModal({
  cart,
  onClose,
  onChange,
  step,
  setStep,
  onOrderPlaced,
  settings = {},
}) {
  const entries = Object.values(cart)
  const total = entries.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0,
  )

  function update(id, amount) {
    onChange(id, amount)
  }

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section
        className="cart-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cart-title"
      >
        <div className="modal-head">
          {step === 'checkout' && (
            <button
              className="icon-button"
              onClick={() => setStep('cart')}
              aria-label="Back to cart"
            >
              <ArrowLeft size={19} />
            </button>
          )}
          <div>
            <span className="eyebrow">
              PALM DADDY / {step === 'cart' ? 'YOUR BAG' : 'CHECKOUT'}
            </span>
            <h2 id="cart-title">
              {step === 'cart' ? 'Your cart' : 'Almost yours.'}
            </h2>
          </div>
          <button
            className="icon-button close-button"
            onClick={onClose}
            aria-label="Close cart"
          >
            <X size={20} />
          </button>
        </div>

        {step === 'cart' ? (
          <>
            {entries.length > 0 ? (
              <div className="cart-items">
                {entries.map((item) => (
                  <article className="cart-item" key={item.id}>
                    <img src={item.image} alt="" />
                    <div className="cart-item-info">
                      <h3>{item.name}</h3>
                      <p>₹{item.price} · {item.detail}</p>
                      <div className="quantity-control">
                        <button
                          onClick={() => update(item.id, -1)}
                          aria-label="Decrease quantity"
                        >
                          <Minus size={13} />
                        </button>
                        <span>{item.quantity}</span>
                        <button
                          onClick={() => update(item.id, 1)}
                          aria-label="Increase quantity"
                        >
                          <Plus size={13} />
                        </button>
                      </div>
                    </div>
                    <strong>₹{item.price * item.quantity}</strong>
                  </article>
                ))}
              </div>
            ) : (
              <div className="empty-cart">
                <span className="empty-icon">✳</span>
                <p>Your cart is taking a little breather.</p>
                <button className="text-link" onClick={onClose}>
                  Explore the collection →
                </button>
              </div>
            )}

            <div className="cart-footer">
              <div className="subtotal">
                <span>Subtotal</span>
                <strong>₹{total}</strong>
              </div>
              <p>Shipping and taxes calculated at checkout.</p>
              <button
                className="button button-gold checkout-button"
                disabled={!entries.length}
                onClick={() => setStep('checkout')}
              >
                Continue to checkout <span>→</span>
              </button>
            </div>
          </>
        ) : (
          <Checkout entries={entries} total={total} onOrderPlaced={onOrderPlaced} settings={settings} />
        )}
      </section>
    </div>
  )
}

function Checkout({ entries, total, onOrderPlaced, settings }) {
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [fulfillment, setFulfillment] = useState('delivery')
  const [orderId] = useState(() => createOrderId())

  async function submitOrder(event) {
    event.preventDefault()
    setSubmitting(true)
    setSubmitError('')
    const form = new FormData(event.currentTarget)
    const customer = String(form.get('name') || '').trim()
    const phone = String(form.get('phone') || '').trim()
    const address = String(form.get('address') || '').trim()
    const tableNumber = String(form.get('tableNumber') || '').trim()
    const preferredTime = String(form.get('preferredTime') || '').trim()
    const orderLines = entries.map(item => `• ${item.name} × ${item.quantity} — ₹${item.price * item.quantity}`)
    const destination = fulfillment === 'dine-in'
      ? `Dine-in · Table ${form.get('tableNumber')}`
      : fulfillment === 'pickup'
        ? `Pick up from shop · ${preferredTime}`
        : `Third-party delivery · ${address} · Preferred time ${preferredTime}`
    const message = [
      'Hi Palm Daddy! I would like to place an order.',
      '',
      `Order ID: ${orderId}`,
      `Name: ${customer}`,
      `Phone: ${phone}`,
      `Order type: ${destination}`,
      `Shop location: ${settings.shop_location || 'Palm Daddy Kiosk, Bangalore, Karnataka'}${tableNumber ? ` · Table ${tableNumber}` : ''}`,
      '',
      'Order details:',
      ...orderLines,
      '',
      `Subtotal: ₹${total}`,
      '',
      'Please confirm the order ID and collection / delivery details with the customer.',
    ].join('\n')
    const whatsapp = String(settings.whatsapp_number || '919042210988').replace(/\D/g, '')
    const whatsappUrl = `https://wa.me/${whatsapp}?text=${encodeURIComponent(message)}`
    const whatsappTab = window.open('about:blank', '_blank')
    try {
      const response = await fetch(apiUrl('/api/orders'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId, name: customer, phone, fulfillment, address, tableNumber, preferredTime,
          items: entries.map(item => ({ id: item.id, name: item.name, category: item.category || 'Pathaneer', quantity: item.quantity, unitPrice: item.price })),
        }),
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || 'Could not save your order. Please try again.')
      if (whatsappTab) whatsappTab.location.href = whatsappUrl
      else window.location.assign(whatsappUrl)
      onOrderPlaced?.()
    } catch (error) {
      if (whatsappTab) whatsappTab.close()
      setSubmitError(error.message || 'Order could not be submitted. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form className="checkout-form" onSubmit={submitOrder}>
      <p className="checkout-intro">
        Leave your details and our team will help arrange your order.
      </p>
      <div className="checkout-order-id">
        <span>ORDER ID</span>
        <strong>{orderId}</strong>
      </div>
      <label>
        Full name
        <input required name="name" placeholder="Your name" />
      </label>
      <label>
        Phone number
        <input
          required
          type="tel"
          name="phone"
          defaultValue="+91 "
          placeholder="00000 00000"
        />
      </label>
      <label>
        How would you like to receive your order?
        <select
          name="fulfillment"
          value={fulfillment}
          onChange={(event) => setFulfillment(event.target.value)}
        >
          <option value="delivery">Delivery via 3rd-party</option>
          <option value="pickup">Pick up from shop</option>
          <option value="dine-in">Dine-in at shop</option>
        </select>
      </label>
      {fulfillment === 'dine-in' ? (
        <label>
          Table number
          <input required name="tableNumber" placeholder="Enter your table number" />
        </label>
      ) : (
        <>
          {fulfillment === 'delivery' && (
            <label>
              Delivery address
              <textarea
                required
                name="address"
                rows="3"
                placeholder="House, street, city, PIN code"
              />
            </label>
          )}
          <label>
            Preferred {fulfillment === 'pickup' ? 'pickup' : 'delivery'} time
            <input
              required
              type="time"
              name="preferredTime"
              defaultValue={getCurrentTime()}
              onClick={(event) => event.currentTarget.showPicker?.()}
            />
          </label>
          {fulfillment === 'delivery' && (
            <p className="checkout-footnote checkout-delivery-note">
              Delivery is arranged through a third-party service. Our team will confirm availability and delivery charges.
            </p>
          )}
        </>
      )}
      {submitError && <div className="checkout-submit-error" role="alert">{submitError}</div>}
      <button className="button button-gold checkout-button" type="submit" disabled={submitting}>
        {submitting ? 'Saving order…' : 'Place order request'} <span>→</span>
      </button>
      <p className="checkout-footnote">
        Payment is confirmed separately with the Palm Daddy team.
      </p>
    </form>
  )
}

function createOrderId() {
  const token = globalThis.crypto?.randomUUID?.().slice(0, 8)
    || Math.random().toString(36).slice(2, 10)
  return `PD-${token.toUpperCase()}`
}

function getCurrentTime() {
  const now = new Date()
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
}
