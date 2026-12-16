import { X } from 'lucide-react'

export default function EnquiryModal({ onClose, settings = {} }) {
  function submitEnquiry(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const message = [
      'Hi Palm Daddy! I would like to enquire about a special juice order.',
      '',
      `Name: ${form.get('name')}`,
      `Phone: ${form.get('phone')}`,
      `Enquiry: ${form.get('type')}`,
      `Quantity / servings: ${form.get('quantity') || 'Not decided yet'}`,
      `Needed on: ${form.get('date') || 'Flexible'}`,
      `Juice / flavour preference: ${form.get('details') || 'Please suggest options'}`,
    ].join('\n')
    const whatsapp = String(settings.whatsapp_number || '919042210988').replace(/\D/g, '')
    const url = `https://wa.me/${whatsapp}?text=${encodeURIComponent(message)}`

    window.open(url, '_blank', 'noopener,noreferrer')
    onClose()
  }

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section
        className="cart-modal enquiry-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="enquiry-title"
      >
        <div className="modal-head">
          <div>
            <span className="eyebrow">PALM DADDY / SPECIAL ORDERS</span>
            <h2 id="enquiry-title">Plan a fresh pour.</h2>
          </div>
          <button
            className="icon-button close-button"
            onClick={onClose}
            aria-label="Close enquiry form"
          >
            <X size={20} />
          </button>
        </div>

        <p className="checkout-intro">
          Tell us what you have in mind for your juice order. We’ll continue the
          conversation with you on WhatsApp.
        </p>
        <form className="checkout-form" onSubmit={submitEnquiry}>
          <label>
            Your name
            <input required name="name" autoComplete="name" placeholder="Name" />
          </label>
          <label>
            Phone number
            <input
              required
              type="tel"
              name="phone"
              autoComplete="tel"
              placeholder="Your WhatsApp number"
            />
          </label>
          <label>
            What is this for?
            <select required name="type" defaultValue="">
              <option value="" disabled>
                Select an enquiry
              </option>
              <option>Special juice order</option>
              <option>Party or event</option>
              <option>Bulk juice order</option>
              <option>Custom flavour request</option>
            </select>
          </label>
          <div className="enquiry-fields">
            <label>
              Quantity / servings
              <input name="quantity" placeholder="e.g. 25 bottles" />
            </label>
            <label>
              Needed on
              <input type="date" name="date" />
            </label>
          </div>
          <label>
            Juice / flavour details
            <textarea
              name="details"
              rows="3"
              placeholder="Flavours, delivery area, or any special request"
            />
          </label>
          <button className="button button-gold checkout-button" type="submit">
            <span>Continue on WhatsApp</span>
            <span>→</span>
          </button>
          <p className="checkout-footnote">
            This opens WhatsApp with your enquiry ready to send to Palm Daddy.
          </p>
        </form>
      </section>
    </div>
  )
}
