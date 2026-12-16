import './CoffeeShot.css'

export default function CoffeeShot({
  product,
  onAdd,
  settings = {},
}) {
  const featureProduct = {
    ...product,
    price: Number(
      settings.coffee_feature_price || product.price
    ),
  }

  const title =
    settings.coffee_feature_title ||
    product.featureTitle ||
    'PRE-GAME COFFEE SHOT'

  const imageStyle = settings.coffee_background_url
    ? {
        '--coffee-feature-image': `url("${settings.coffee_background_url}")`,
      }
    : undefined

  return (
    <section
      className="coffee-shot"
      aria-label="Coffee shot special"
      style={imageStyle}
    >
      <div
        className="coffee-shot-image"
        aria-hidden="true"
      />

      <span
        className="coffee-shot-divider"
        aria-hidden="true"
      />

      <div className="coffee-shot-title">
        <span>
          {settings.coffee_feature_eyebrow ||
            product.featureEyebrow ||
            'THE'}
        </span>

        <h2>{title}</h2>
      </div>

      <p className="coffee-shot-copy">
        {settings.coffee_feature_description ||
          product.featureDescription}
      </p>

      <button
        type="button"
        className="coffee-shot-price"
        onClick={() => onAdd(featureProduct)}
        aria-label={`Add ${featureProduct.name} to cart for ₹${featureProduct.price}`}
      >
        ₹{featureProduct.price}
      </button>
    </section>
  )
}