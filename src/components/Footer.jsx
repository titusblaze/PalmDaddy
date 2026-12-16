import Brand from './Brand.jsx'

export default function Footer({ settings = {} }) {
  return (
    <footer id="footer" className="footer">
      <div className="footer-top">
        <Brand compact logoUrl={settings.logo_url || '/palm-daddy-logo.png'} />
        <p>{settings.footer_tagline || 'Not Your Ordinary Refreshment.'}</p>
      </div>
    </footer>
  )
}
