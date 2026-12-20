import { useMemo, useState } from 'react'
import { ArrowLeft, Minus, Plus, X, CheckCircle2 } from 'lucide-react'
import { apiUrl } from '../lib/api.js'

const money = (value) => `₹${Number(value || 0).toFixed(2)}`
const CUSTOMER_KEY = 'palmDaddyCheckoutCustomer'

function numberSetting(value, fallback = 0) {
  const number = Number(value)
  return Number.isFinite(number) ? number : fallback
}

function enabled(value) {
  return value === true || String(value).toLowerCase() === 'true' ||
    String(value) === '1' || String(value).toLowerCase() === 'on'
}

function createOrderId() {
  const token = globalThis.crypto?.randomUUID?.().slice(0, 8) ||
    Math.random().toString(36).slice(2, 10)
  return `PD-${token.toUpperCase()}`
}

function getCurrentTime() {
  const now = new Date()
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
}

function getSavedCustomer() {
  try {
    return JSON.parse(localStorage.getItem(CUSTOMER_KEY) || '{}')
  } catch {
    return {}
  }
}

export default function CartModal({
  cart, onClose, onChange, step, setStep, onOrderPlaced, settings = {},
}) {
  const entries = Object.values(cart)
  const subtotal = entries.reduce((sum, item) => sum + item.price * item.quantity, 0)

  return (
    <div className="modal-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose()
    }}>
      <section className="cart-modal" role="dialog" aria-modal="true" aria-labelledby="cart-title">
        <div className="modal-head">
          {step === 'checkout' && (
            <button className="icon-button" onClick={() => setStep('cart')} aria-label="Back to cart">
              <ArrowLeft size={19} />
            </button>
          )}
          <div>
            <span className="eyebrow">PALM DADDY / {step === 'cart' ? 'YOUR BAG' : 'CHECKOUT'}</span>
            <h2 id="cart-title">{step === 'cart' ? 'Your cart' : 'Almost yours.'}</h2>
          </div>
          <button className="icon-button close-button" onClick={onClose} aria-label="Close cart">
            <X size={20} />
          </button>
        </div>

        {step === 'cart' ? (
          <>
            {entries.length ? (
              <div className="cart-items">
                {entries.map((item) => (
                  <article className="cart-item" key={item.id}>
                    <img src={item.image} alt="" />
                    <div className="cart-item-info">
                      <h3>{item.name}</h3>
                      <p>{money(item.price)} · {item.detail}</p>
                      <div className="quantity-control">
                        <button type="button" onClick={() => onChange(item.id, -1)} aria-label="Decrease quantity"><Minus size={13} /></button>
                        <span>{item.quantity}</span>
                        <button type="button" onClick={() => onChange(item.id, 1)} aria-label="Increase quantity"><Plus size={13} /></button>
                      </div>
                    </div>
                    <strong>{money(item.price * item.quantity)}</strong>
                  </article>
                ))}
              </div>
            ) : (
              <div className="empty-cart">
                <span className="empty-icon">✳</span>
                <p>Your cart is taking a little breather.</p>
                <button className="text-link" onClick={onClose}>Explore the collection →</button>
              </div>
            )}
            <div className="cart-footer">
              <div className="subtotal"><span>Subtotal</span><strong>{money(subtotal)}</strong></div>
              <p>Final charges will be shown during checkout.</p>
              <button className="button checkout-button" disabled={!entries.length} onClick={() => setStep('checkout')}>
                Continue to checkout <span>→</span>
              </button>
            </div>
          </>
        ) : (
          <Checkout entries={entries} subtotal={subtotal} settings={settings} onOrderPlaced={onOrderPlaced} onClose={onClose} />
        )}
      </section>
    </div>
  )
}

function Checkout({ entries, subtotal, settings, onOrderPlaced, onClose }) {
  const [currentStep, setCurrentStep] = useState(1)
  const [customer, setCustomer] = useState(getSavedCustomer)
  const [fulfillment, setFulfillment] = useState('delivery')
  const [checkingDelivery, setCheckingDelivery] = useState(false)
  const [deliveryMessage, setDeliveryMessage] = useState('')
  const [deliveryEligible, setDeliveryEligible] = useState(false)
  const [deliveryUnavailable, setDeliveryUnavailable] = useState(false)
  const [checkedAddress, setCheckedAddress] = useState('')
  const [submitError, setSubmitError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [placedOrder, setPlacedOrder] = useState(null)
  const [orderId] = useState(createOrderId)

  const totalQuantity = entries.reduce((sum, item) => sum + Number(item.quantity || 0), 0)
  const packingPerUnit = numberSetting(settings.packing_charge_per_product, 10)
  const basePacking = fulfillment === 'dine-in' ? 0 : packingPerUnit * totalQuantity
  const commissionEnabled = enabled(settings.payment_commission_enabled)
  const commissionRate = commissionEnabled ? numberSetting(settings.payment_commission_rate, 2) : 0
  const commission = fulfillment === 'dine-in' ? 0 : subtotal * commissionRate / 100
  const packingTotal = basePacking + commission
  const gstEnabled = enabled(settings.gst_enabled)
  const gstRate = gstEnabled ? numberSetting(settings.gst_percentage, 0) : 0
  const gstInclusive = String(settings.gst_calculation_mode || 'exclusive').toLowerCase() === 'inclusive'
  const gstAmount = gstEnabled
    ? (gstInclusive ? (subtotal + packingTotal) * gstRate / (100 + gstRate) : (subtotal + packingTotal) * gstRate / 100)
    : 0
  const deliveryCustomerCost = 0
  const totalAmount = subtotal + packingTotal + (gstEnabled && !gstInclusive ? gstAmount : 0)
  const packingLabel = commissionEnabled
    ? `Packing & handling (includes ${commissionRate}% service component)`
    : 'Packing charge'

  function updateCustomer(field, value) {
    setCustomer((previous) => ({ ...previous, [field]: value }))
    if (['addressLine', 'landmark', 'city', 'pincode'].includes(field)) {
      setDeliveryEligible(false)
      setDeliveryUnavailable(false)
      setCheckedAddress('')
      setDeliveryMessage('')
    }
  }

  function fullAddress(data = customer) {
    return [data.addressLine, data.landmark, data.city, data.pincode, 'India']
      .map((value) => String(value || '').trim()).filter(Boolean).join(', ')
  }

  function persistCustomer(data = customer) {
    const safeDetails = {
      name: data.name || '',
      phone: String(data.phone || '').replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '').slice(0, 10),
      addressLine: data.addressLine || '',
      landmark: data.landmark || '',
      city: data.city || '',
      pincode: data.pincode || '',
      preferredTime: data.preferredTime || '',
      tableNumber: data.tableNumber || '',
    }
    try { localStorage.setItem(CUSTOMER_KEY, JSON.stringify(safeDetails)) } catch { /* storage is optional */ }
    setCustomer(safeDetails)
  }

  async function checkDeliveryAddress() {
    const address = fullAddress()
    if (address.length < 12 || !customer.addressLine?.trim() || !customer.city?.trim() || !/^[1-9][0-9]{5}$/.test(customer.pincode || '')) {
      setDeliveryEligible(false)
      setDeliveryMessage('Enter your complete address, city and valid 6-digit PIN code.')
      return
    }
    setCheckingDelivery(true)
    setDeliveryMessage('')
    setDeliveryEligible(false)
    setDeliveryUnavailable(false)
    setCheckedAddress('')
    try {
      const response = await fetch(apiUrl('/api/delivery/check'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ address }),
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || 'Could not check this delivery address. Please try again.')
      const eligible = Boolean(result.eligible)
      setDeliveryEligible(eligible)
      setDeliveryUnavailable(!eligible)
      setCheckedAddress(eligible ? address : '')
      setDeliveryMessage(result.message || (eligible ? 'Delivery is available for this address.' : 'This address is outside the current delivery area. Our team can review your request.'))
    } catch (error) {
      setDeliveryMessage(error.message || 'Address checking is temporarily unavailable.')
    } finally {
      setCheckingDelivery(false)
    }
  }

  function continueToCost() {
    setSubmitError('')
    if (!entries.length || entries.some((item) => !item.id || Number(item.quantity) < 1 || !Number.isFinite(Number(item.price)))) {
      setSubmitError('Please add at least one valid product to your cart before continuing.')
      return
    }
    if (!customer.name?.trim() || !/^\d{10}$/.test(String(customer.phone || '').replace(/\D/g, ''))) {
      setSubmitError('Please enter a valid 10-digit mobile number.')
      return
    }
    if (fulfillment === 'delivery') {
      if (!customer.addressLine?.trim() || !customer.city?.trim() || !/^[1-9][0-9]{5}$/.test(customer.pincode || '')) {
        setSubmitError('Please enter the complete delivery address and valid PIN code.')
        return
      }
      if (!deliveryEligible && !deliveryUnavailable) {
        setSubmitError('Please check delivery availability before continuing.')
        return
      }
      if (deliveryEligible && checkedAddress !== fullAddress()) {
        setSubmitError('Your address changed. Please check delivery availability again.')
        return
      }
    }
    if (fulfillment === 'pickup' && !customer.preferredTime) {
      setSubmitError('Please select your preferred pickup time.')
      return
    }
    if (fulfillment === 'dine-in' && !customer.tableNumber?.trim()) {
      setSubmitError('Please enter your table number.')
      return
    }
    persistCustomer()
    setCurrentStep(3)
  }

  async function placeOrder() {
    if (submitting || placedOrder) return
    // Final guard: never submit an incomplete checkout, even if a user reaches this step unexpectedly.
    if (!entries.length || !customer.name?.trim() || !/^\d{10}$/.test(String(customer.phone || '').replace(/\D/g, ''))) {
      setSubmitError('Please complete your name and enter a valid 10-digit mobile number before placing the order.')
      setCurrentStep(2)
      return
    }
    if (fulfillment === 'delivery' && (!customer.addressLine?.trim() || !customer.city?.trim() || !/^[1-9][0-9]{5}$/.test(customer.pincode || '') || (!deliveryEligible && !deliveryUnavailable) || (deliveryEligible && checkedAddress !== fullAddress()))) {
      setSubmitError('Please complete your delivery address and check delivery availability before placing the order.')
      setCurrentStep(2)
      return
    }
    if (fulfillment === 'pickup' && !customer.preferredTime) {
      setSubmitError('Please select your preferred pickup time.')
      setCurrentStep(2)
      return
    }
    if (fulfillment === 'dine-in' && !customer.tableNumber?.trim()) {
      setSubmitError('Please enter your table number.')
      setCurrentStep(2)
      return
    }
    setSubmitting(true)
    setSubmitError('')
    const address = fulfillment === 'delivery' ? fullAddress() : ''
    const items = entries.map((item) => ({
      id: item.id,
      name: item.name,
      category: item.category || 'Pathaneer',
      quantity: item.quantity,
      unitPrice: item.price,
    }))
    const destination = fulfillment === 'delivery'
      ? `Third-party delivery · ${address}`
      : fulfillment === 'pickup'
        ? `Pickup · ${customer.preferredTime || 'Time to be confirmed'}`
        : `Dine-in · Table ${customer.tableNumber}`

    const message = [
      'Hi Palm Daddy! I would like to place an order.',
      '',
      `Order ID: ${orderId}`,
      `Name: ${customer.name}`,
      `Phone: ${customer.phone}`,
      `Order type: ${destination}`,
      ...(deliveryUnavailable ? ['Delivery status: Outside current delivery area - team review required'] : []),
      '',
      'Order details:',
      ...entries.map((item) => `• ${item.name} × ${item.quantity} — ${money(item.price * item.quantity)}`),
      '',
      `Product cost: ${money(subtotal)}`,
      `${packingLabel}: ${money(packingTotal)}`,
      `Delivery cost to customer: ${money(deliveryCustomerCost)} (paid by Palm Daddy)`,
      ...(gstEnabled ? [`GST (${gstRate}% · ${gstInclusive ? 'inclusive' : 'exclusive'}): ${money(gstAmount)}`] : []),
      `Total amount: ${money(totalAmount)}`,
      'Order status: Pending',
      'Payment status: Pending',
    ].join('\n')

    const whatsapp = String(settings.whatsapp_number || '919042210988').replace(/\D/g, '')
    const whatsappUrl = `https://wa.me/${whatsapp}?text=${encodeURIComponent(message)}`

    try {
      const response = await fetch(apiUrl('/api/orders'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId,
          name: customer.name.trim(),
          phone: `+91${String(customer.phone || '').replace(/\D/g, '')}`, 
          fulfillment,
          address,
          tableNumber: customer.tableNumber || '',
          preferredTime: customer.preferredTime || '',
          deliveryUnavailable: fulfillment === 'delivery' && deliveryUnavailable,
          paymentMethod: 'pending',
          paymentStatus: 'pending',
          subtotal,
          packingCharge: packingTotal,
          packingRate: packingPerUnit,
          deliveryCharge: deliveryCustomerCost,
          gstAmount,
          totalAmount,
          items,
        }),
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || 'Could not place your order. Please try again.')

      setPlacedOrder({ orderId, totalAmount, result })
      persistCustomer()
      onOrderPlaced?.()
      // Open WhatsApp only after the backend confirms the order was created.
      window.open(whatsappUrl, '_blank', 'noopener,noreferrer')
    } catch (error) {
      setSubmitError(error.message || 'Order could not be placed. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  const steps = ['Products', 'Address', 'Cost', 'Review']

  if (placedOrder) {
    return (
      <div className="checkout-success" role="status" aria-live="polite">
        <div className="checkout-success-icon"><CheckCircle2 size={34} /></div>
        <p className="checkout-success-kicker">PALM DADDY · ORDER CONFIRMED</p>
        <h3>Order Placed Successfully!</h3>
        <div className="checkout-order-id"><span>ORDER ID</span><strong>{placedOrder.orderId}</strong></div>
        <div className="checkout-success-total"><span>Total amount</span><strong>{money(placedOrder.totalAmount)}</strong></div>
        <p>Your order request has been received. Our team will contact you to confirm the next steps.</p>
        <p className="checkout-footnote">Order status: Pending · Payment status: Pending</p>
        <button type="button" className="button checkout-button" onClick={onClose}>Done</button>
      </div>
    )
  }

  return (
    <div className="checkout-form">
      <div className="checkout-progress" aria-label={`Checkout step ${currentStep} of 4`}>
        {steps.map((label, index) => (
          <div key={label} className={`checkout-progress-step ${currentStep >= index + 1 ? 'active' : ''}`}>
            <span>{index + 1}</span><small>{label}</small>
          </div>
        ))}
      </div>

      {currentStep === 1 && (
        <>
          <p className="checkout-intro">Review your selected Palm Daddy products.</p>
          <div className="cart-items checkout-review-items">
            {entries.map((item) => (
              <article className="cart-item" key={item.id}>
                <img src={item.image} alt="" />
                <div className="cart-item-info">
                  <h3>{item.name}</h3>
                  <p>{money(item.price)} each</p>
                  <p className="checkout-item-quantity">Quantity: {item.quantity}</p>
                </div>
                <strong>{money(item.price * item.quantity)}</strong>
              </article>
            ))}
          </div>
          <div className="checkout-summary-row"><span>Product subtotal</span><strong>{money(subtotal)}</strong></div>
          <button type="button" className="button checkout-button" disabled={!entries.length || entries.some((item) => Number(item.quantity) < 1)} onClick={() => { setSubmitError(''); setCurrentStep(2) }}>Continue to address →</button>
        </>
      )}

      {currentStep === 2 && (
        <>
          <p className="checkout-intro">Your details are remembered on this device for a quicker next order.</p>
          <div className="checkout-order-id"><span>ORDER ID</span><strong>{orderId}</strong></div>
          <label>Full name
            <input required autoComplete="name" value={customer.name || ''} onChange={(e) => updateCustomer('name', e.target.value)} placeholder="Your name" />
          </label>
          <label>Phone number
            <div className="checkout-phone-field"><span className="checkout-phone-prefix">+91</span><input required type="tel" inputMode="numeric" autoComplete="tel-national" maxLength={10} minLength={10} pattern="[0-9]{10}" value={customer.phone || ''} onChange={(e) => updateCustomer('phone', e.target.value.replace(/\D/g, '').slice(0, 10))} placeholder="10-digit mobile number" /></div>
          </label>
          <label>How would you like to receive your order?
            <select value={fulfillment} onChange={(e) => { setFulfillment(e.target.value); setSubmitError('') }}>
              <option value="delivery">Delivery via courier</option>
              <option value="pickup">Pick up from shop</option>
              <option value="dine-in">Dine-in at shop</option>
            </select>
          </label>
          {fulfillment === 'delivery' && (
            <>
              <label>Address
                <input autoComplete="address-line1" value={customer.addressLine || ''} onChange={(e) => updateCustomer('addressLine', e.target.value)} placeholder="House no, street, area" />
              </label>
              <label>Landmark
                <input value={customer.landmark || ''} onChange={(e) => updateCustomer('landmark', e.target.value)} placeholder="Near..." />
              </label>
              <div className="checkout-address-row">
                <label>City
                  <input autoComplete="address-level2" value={customer.city || ''} onChange={(e) => updateCustomer('city', e.target.value)} placeholder="City" />
                </label>
                <label>Pincode
                  <input autoComplete="postal-code" inputMode="numeric" pattern="[1-9][0-9]{5}" maxLength={6} value={customer.pincode || ''} onChange={(e) => updateCustomer('pincode', e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="6-digit pincode" />
                </label>
              </div>
              <button type="button" className="button checkout-button checkout-secondary-button" disabled={checkingDelivery} onClick={checkDeliveryAddress}>
                {checkingDelivery ? 'Checking availability…' : 'Check delivery availability'}
              </button>
              {deliveryMessage && <p className={`checkout-delivery-note ${deliveryEligible ? 'is-available' : ''}`} role="status">{deliveryMessage}</p>}
            </>
          )}
          {fulfillment === 'pickup' && (
            <label>Preferred pickup time
              <input type="time" value={customer.preferredTime || ''} onChange={(e) => updateCustomer('preferredTime', e.target.value)} />
            </label>
          )}
          {fulfillment === 'dine-in' && (
            <label>Table number
              <input value={customer.tableNumber || ''} onChange={(e) => updateCustomer('tableNumber', e.target.value)} placeholder="Enter your table number" />
            </label>
          )}
          {submitError && <div className="checkout-submit-error" role="alert">{submitError}</div>}
          <button type="button" className="button checkout-button" onClick={continueToCost}>Continue to cost confirmation →</button>
        </>
      )}

      {currentStep === 3 && (
        <>
          <p className="checkout-intro">Review the complete order amount.</p>
          <div className="checkout-order-id"><span>ORDER ID</span><strong>{orderId}</strong></div>
          <div className="checkout-cost-breakdown">
            <div><span>Product cost <small>{totalQuantity} item{totalQuantity === 1 ? '' : 's'}</small></span><strong>{money(subtotal)}</strong></div>
            {fulfillment !== 'dine-in' && <div><span>{packingLabel}<small>{money(packingPerUnit)} × {totalQuantity}{commissionEnabled ? ` + ${commissionRate}% service component` : ''}</small></span><strong>{money(packingTotal)}</strong></div>}
            <div><span>Delivery cost <small>Paid by Palm Daddy</small></span><strong>{money(deliveryCustomerCost)}</strong></div>
            {gstEnabled && <div><span>GST <small>{gstRate}% · {gstInclusive ? 'inclusive' : 'exclusive'}</small></span><strong>{money(gstAmount)}</strong></div>}
            <div className="checkout-total-row"><span>Total amount</span><strong>{money(totalAmount)}</strong></div>
          </div>
          <p className="checkout-footnote">Courier charges are borne by Palm Daddy and are not added to your checkout total.</p>
          <button type="button" className="button checkout-button" onClick={() => setCurrentStep(4)}>Review order →</button>
        </>
      )}

      {currentStep === 4 && (
        <>
          <p className="checkout-intro">Please check your order details before placing the order.</p>
          <div className="checkout-order-id"><span>ORDER ID</span><strong>{orderId}</strong></div>
          <section className="checkout-review-card">
            <h3>Customer details</h3>
            <p><span>Name</span><strong>{customer.name}</strong></p>
            <p><span>Phone</span><strong>{customer.phone}</strong></p>
            <p><span>Order type</span><strong>{fulfillment === 'delivery' ? 'Delivery' : fulfillment === 'pickup' ? 'Pickup' : 'Dine-in'}</strong></p>
            {fulfillment === 'delivery' && <p><span>Address</span><strong>{fullAddress()}</strong></p>}
            {fulfillment === 'pickup' && <p><span>Pickup time</span><strong>{customer.preferredTime || 'To be confirmed'}</strong></p>}
            {fulfillment === 'dine-in' && <p><span>Table</span><strong>{customer.tableNumber}</strong></p>}
            {deliveryUnavailable && <p className="checkout-review-warning">Delivery availability needs team review.</p>}
          </section>
          <section className="checkout-review-card">
            <h3>Order summary</h3>
            {entries.map((item) => (
              <p key={item.id}><span>{item.name} × {item.quantity}</span><strong>{money(item.price * item.quantity)}</strong></p>
            ))}
          </section>
          <div className="checkout-cost-breakdown compact">
            <div><span>Product cost</span><strong>{money(subtotal)}</strong></div>
            {fulfillment !== 'dine-in' && <div><span>{packingLabel}</span><strong>{money(packingTotal)}</strong></div>}
            <div><span>Delivery cost</span><strong>{money(deliveryCustomerCost)}</strong></div>
            {gstEnabled && <div><span>GST</span><strong>{money(gstAmount)}</strong></div>}
            <div className="checkout-total-row"><span>Total amount</span><strong>{money(totalAmount)}</strong></div>
          </div>
          <p className="checkout-footnote">Payment is not collected online at this stage. Payment status will remain Pending until confirmed by Palm Daddy.</p>
          {submitError && <div className="checkout-submit-error" role="alert">{submitError}</div>}
          <button type="button" className="button checkout-button" disabled={submitting} onClick={placeOrder}>
            {submitting ? 'Placing order…' : 'Place Order →'}
          </button>
        </>
      )}

      <div className="checkout-step-actions">
        {currentStep > 1 && <button type="button" className="checkout-back-link" onClick={() => { setSubmitError(''); setCurrentStep((value) => value - 1) }}>← Back</button>}
      </div>
    </div>
  )
}
