import { Plus } from 'lucide-react'

export default function ProductCard({ product, onSelect }) {
  return (
    <article
      className="product-card"
      onClick={() => onSelect(product)}
    >
      <div className="product-visual">
        <img
          src={product.image}
          alt={product.name}
        />

        <span className="product-tag">
          {product.tag}
        </span>

        <button
          className="quick-add"
          onClick={(event) => {
            event.stopPropagation()
            onSelect(product)
          }}
          aria-label={`View ${product.name} details`}
        >
          <Plus size={18} />
        </button>
      </div>

      <div className="product-meta">
        <div>
          <h3>{product.name}</h3>
          <p>{product.detail}</p>
        </div>

        <strong>₹{product.price}</strong>
      </div>
    </article>
  )
}