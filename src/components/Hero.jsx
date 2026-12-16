import { ArrowRight, Droplet, Leaf, Sprout, Zap } from 'lucide-react'

export default function Hero({ settings = {} }) {
  const heroTitle = (settings.hero_title || 'Palm Nectar\nReimagined.').split(/\\n|\n/)
  const description = settings.hero_description || 'Refreshing, natural beverages crafted with fresh Pathaneer (Neera) – the pure nectar of the palmyra palm.'
  const benefits = [settings.hero_benefit_1, settings.hero_benefit_2, settings.hero_benefit_3, settings.hero_benefit_4]
  return (
    <>
      <section className="hero" id="home">
        <div className="hero-image" aria-hidden="true" style={settings.hero_image_url ? { backgroundImage: `url("${settings.hero_image_url}")` } : undefined} />
        <div className="hero-shade" />

        <div className="hero-content">
          <p className="eyebrow">
            <span /> {settings.hero_eyebrow || 'FRESH FROM THE PALM'} <span />
          </p>
          <h1>
            {heroTitle.map((line, index) => <span key={index}>{index > 0 && <br />}{line}</span>)}
          </h1>
          <p className="hero-copy">
            {description}
          </p>
          <a className="button button-gold" href="#shop">
            {settings.hero_button_text || 'Explore Our Drinks'} <ArrowRight size={16} />
          </a>
        </div>
        <section className="hero-benefits" aria-label="Palm Daddy drink benefits">
          <div className="hero-benefit">
            <Droplet aria-hidden="true" />
            <span>
              {benefits[0] || 'Fresh Pathaneer (Neera)'}
            </span>
          </div>
          <div className="hero-benefit">
            <Leaf aria-hidden="true" />
            <span>
              {benefits[1] || 'Naturally Refreshing'}
            </span>
          </div>
          <div className="hero-benefit">
            <Zap aria-hidden="true" />
            <span>
              {benefits[2] || 'Rich in Vitamins & Minerals'}
            </span>
          </div>
          <div className="hero-benefit">
            <Sprout aria-hidden="true" />
            <span>
              {benefits[3] || 'Cool. Rehydrate. Energize.'}
            </span>
          </div>
        </section>
      </section>
    </>
  )
}
