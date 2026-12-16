import { CalendarDays, Instagram, MapPin, MessageCircle } from 'lucide-react'

export default function FindUs({ settings = {} }) {
  const whatsapp = String(settings.whatsapp_number || '919042210988').replace(/\D/g, '')
  const instagram = settings.instagram_url || 'https://instagram.com/palmdaddy'
  const location = settings.shop_location || 'Palm Daddy Kiosk, Bangalore, Karnataka'
  const hours = settings.opening_hours || 'Open Daily · 11:00 AM – 9:00 PM'
  return (
    <section className="find-us" id="find-us">
      <h2>{settings.find_us_title || 'Find Us'}</h2>
      <div className="find-us-details">
        <a className="find-us-item" href={settings.shop_map_url || '#find-us'} target={settings.shop_map_url ? '_blank' : undefined} rel={settings.shop_map_url ? 'noreferrer' : undefined}><MapPin /><span>{location}</span></a>
        <div className="find-us-item"><CalendarDays /><span>{hours}</span></div>
        <a className="find-us-item" href={`https://wa.me/${whatsapp}`} target="_blank" rel="noreferrer"><MessageCircle /><span>WhatsApp<br />Order / Enquire</span></a>
        <a className="find-us-item" href={instagram} target="_blank" rel="noreferrer"><Instagram /><span>Follow Us<br />{settings.instagram_handle || '@palmdaddy'}</span></a>
      </div>
    </section>
  )
}
