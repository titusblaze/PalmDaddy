import ProductCard from './ProductCard.jsx'

export default function Products({ products, onSelect, settings = {} }) {
  return (
    <section className="products section-wrap" id="shop">
      <div className="signature-heading">
        <span className="signature-rule" />
        <h2>{settings.drinks_title || 'Our Signature Drinks'}</h2>
        <span className="signature-rule" />
      </div>
      <p className="signature-subtitle">
        {settings.drinks_subtitle || 'A modern beverage collection crafted with Pathaneer, natural flavours and real ingredients.'}
      </p>
      <div className="product-grid">
        {products.filter((product) => !product.featured).map((product) => (
          <ProductCard key={product.id} product={product} onSelect={onSelect} />
        ))}
      </div>
    </section>
  )
}
