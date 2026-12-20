import ProductCard from './ProductCard.jsx'

export default function Products({ products, onSelect, settings = {} }) {
  const visibleProducts = products.filter(
    (product) => !product.featured
  )

  const groupedProducts = visibleProducts.reduce((groups, product) => {
    const category = product.category?.trim() || 'Other'

    if (!groups[category]) {
      groups[category] = []
    }

    groups[category].push(product)

    return groups
  }, {})

  return (
    <section className="products section-wrap" id="shop">

      <div className="signature-heading">
        <span className="signature-rule" />
        <h2>{settings.drinks_title || 'Our Signature Drinks'}</h2>
        <span className="signature-rule" />
      </div>

      <p className="signature-subtitle">
        {settings.drinks_subtitle ||
          'A modern beverage collection crafted with Pathaneer, natural flavours and real ingredients.'}
      </p>

      {Object.entries(groupedProducts).map(([category, categoryProducts]) => (
        <div className="product-category" key={category}>

          <h3 className="category-title">
            {category}
            <span>{categoryProducts.length} products</span>
          </h3>

          <div className="product-grid">
            {categoryProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                onSelect={onSelect}
              />
            ))}
          </div>

        </div>
      ))}

    </section>
  )
}