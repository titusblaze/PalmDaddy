export default function Brand({ compact = false, logoUrl = '/palm-daddy-logo.png' }) {
  const className = `brand ${compact ? 'brand--compact' : ''}`

  return (
    <a className={className} href="#home" aria-label="Palm Daddy home">
      <img className="brand-mark" src={logoUrl} alt="Palm Daddy" />
    </a>
  )
}
