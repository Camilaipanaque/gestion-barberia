import { useEffect, useMemo, useState } from 'react';
import './customer-store.css';
import { apiAssetUrl, apiUrl } from './api-url';

type Product = {
  id: string;
  sku: string;
  nombre: string;
  marca: string | null;
  categoria: string;
  descripcion: string | null;
  precio: string;
  stock: number;
  imagen: string | null;
};
type Line = { product: Product; quantity: number };
const money = new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' });

const referenceImages: { [key: string]: string } = {
  shampoo: '/images/product-references/shampoo.png',
  conditioner: '/images/product-references/conditioner.png',
  perfume: '/images/product-references/perfume.png',
  enamel: '/images/product-references/nail-polish.png',
  lipstick: '/images/product-references/lipstick.png',
  wax: '/images/product-references/hair-wax.png',
  beardOil: '/images/product-references/beard-oil.png',
  general: '/images/product-references/general.png',
};

function referenceFor(product: Product) {
  const text = `${product.nombre} ${product.categoria} ${product.descripcion ?? ''}`
    .toLocaleLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (/acondicionador|conditioner/.test(text)) return referenceImages.conditioner;
  if (/champu|shampoo/.test(text)) return referenceImages.shampoo;
  if (/perfume|colonia|fragancia/.test(text)) return referenceImages.perfume;
  if (/esmalte|nail polish/.test(text)) return referenceImages.enamel;
  if (/labial|lipstick|barra de labios/.test(text)) return referenceImages.lipstick;
  if (/aceite.{0,24}barba|barba.{0,24}aceite|beard oil/.test(text)) return referenceImages.beardOil;
  if (/cera|wax|peinar|styling/.test(text)) return referenceImages.wax;
  return referenceImages.general;
}

function ProductPhoto({ product, className = '' }: { product: Product; className?: string }) {
  const [useReference, setUseReference] = useState(!product.imagen);
  useEffect(() => setUseReference(!product.imagen), [product.id, product.imagen]);
  const isReference = useReference || !product.imagen;
  const src = isReference ? referenceFor(product) : product.imagen;
  if (!src)
    return (
      <span
        className={`store-image-pending ${className}`}
        role="img"
        aria-label={`Fotografía no disponible para ${product.nombre}`}
      >
        Fotografía no disponible
      </span>
    );
  return (
    <span className={`store-photo-frame ${className}`}>
      <img
        src={apiAssetUrl(src)}
        alt={isReference ? `Imagen ilustrativa para ${product.nombre}` : product.nombre}
        onError={() => {
          if (!isReference) setUseReference(true);
        }}
      />
    </span>
  );
}

export function CustomerStore({ token, onSignIn }: { token: string; onSignIn: () => void }) {
  const [products, setProducts] = useState<Product[]>([]),
    [lines, setLines] = useState<Line[]>([]),
    [detail, setDetail] = useState<Product | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [notice, setNotice] = useState('');
  const total = useMemo(
    () =>
      lines.reduce(
        (sum, line) => sum + Math.round(Number(line.product.precio) * 100) * line.quantity,
        0,
      ) / 100,
    [lines],
  );
  useEffect(() => {
    let active = true;
    fetch(apiUrl('/api/publico/productos'))
      .then(async (r) => {
        if (!r.ok) throw new Error('No se pudo cargar la tienda.');
        return r.json() as Promise<Product[]>;
      })
      .then((data) => {
        if (active) setProducts(data);
      })
      .catch((e) => {
        if (active) setError(e instanceof Error ? e.message : 'No se pudo cargar la tienda.');
      });
    return () => {
      active = false;
    };
  }, []);
  const add = (product: Product) => {
    if (product.stock < 1) {
      setNotice('Este producto no tiene stock disponible.');
      return;
    }
    setLines((current) => {
      const old = current.find((line) => line.product.id === product.id);
      if (old) {
        if (old.quantity >= product.stock) return current;
        return current.map((line) =>
          line.product.id === product.id ? { ...line, quantity: line.quantity + 1 } : line,
        );
      }
      return [...current, { product, quantity: 1 }];
    });
    setNotice(`${product.nombre} agregado al carrito.`);
  };
  const quantity = (id: string, delta: number) =>
    setLines((current) =>
      current.flatMap((line) =>
        line.product.id !== id
          ? [line]
          : line.quantity + delta < 1
            ? []
            : [{ ...line, quantity: Math.min(line.product.stock, line.quantity + delta) }],
      ),
    );
  const checkout = async () => {
    if (!token) {
      setNotice('Inicia sesión como cliente para confirmar tu pedido.');
      onSignIn();
      return;
    }
    if (!lines.length) return;
    const signature = lines
      .map((line) => `${line.product.id}:${line.quantity}`)
      .sort()
      .join('|');
    const keysKey = 'barbers-store-order-keys';
    let keys: Record<string, string> = {};
    try {
      keys = JSON.parse(localStorage.getItem(keysKey) ?? '{}') as Record<string, string>;
    } catch {
      keys = {};
    }
    const idempotencyKey = keys[signature] ?? crypto.randomUUID();
    keys[signature] = idempotencyKey;
    localStorage.setItem(keysKey, JSON.stringify(keys));
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch(apiUrl('/api/ventas/tienda'), {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify({
          items: lines.map((line) => ({ referenciaId: line.product.id, cantidad: line.quantity })),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message ?? 'No se pudo guardar el pedido.');
      delete keys[signature];
      localStorage.setItem(keysKey, JSON.stringify(keys));
      setNotice(
        `Pedido ${result.codigoTicket} · Pendiente de pago · ${money.format(Number(result.total))}`,
      );
      setLines([]);
      const refresh = await fetch(apiUrl('/api/publico/productos'));
      if (refresh.ok) setProducts((await refresh.json()) as Product[]);
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'No se pudo guardar el pedido. Puedes intentarlo de nuevo; el identificador evita duplicarlo.',
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <section
      id="tienda"
      className="home-discovery-card customer-store"
      aria-labelledby="home-shop-title"
    >
      <div className="store-heading">
        <div>
          <span className="customer-eyebrow">CUIDADO MÁS ALLÁ DE TU VISITA</span>
          <h2 id="home-shop-title">Tienda de productos</h2>
          <p>Precios y existencias actuales del inventario.</p>
        </div>
        <span className="store-stock-label">{products.length} productos activos</span>
      </div>
      {error && (
        <p role="alert" className="store-message">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="store-message">
          {notice}
        </p>
      )}
      <div className="store-layout">
        <div className="store-products">
          {products.length === 0 && !error ? (
            <p className="store-empty">
              Todavía no hay productos activos publicados en el inventario.
            </p>
          ) : (
            products.map((product) => (
              <article className="store-product" key={product.id}>
                <button
                  className="store-photo-button"
                  onClick={() => setDetail(product)}
                  aria-label={`Ver detalles de ${product.nombre}`}
                >
                  <ProductPhoto product={product} />
                </button>
                <div className="store-product-info">
                  <span>
                    {product.marca ? `${product.marca} · ` : ''}
                    {product.categoria}
                  </span>
                  <h3>{product.nombre}</h3>
                  <p>{product.descripcion || 'Descripción pendiente.'}</p>
                  <div>
                    <strong>{money.format(Number(product.precio))}</strong>
                    <small>{product.stock} disponibles</small>
                  </div>
                  <button className="store-details" onClick={() => setDetail(product)}>
                    Ver detalles
                  </button>
                  <button
                    className="store-add"
                    onClick={() => add(product)}
                    disabled={product.stock < 1}
                  >
                    Agregar al carrito
                  </button>
                </div>
              </article>
            ))
          )}
        </div>
        <aside className="store-cart">
          <h3>
            Tu carrito <span>{lines.reduce((n, line) => n + line.quantity, 0)}</span>
          </h3>
          {!lines.length ? (
            <p>Agrega productos para ver el importe.</p>
          ) : (
            <>
              {lines.map((line) => (
                <div className="store-cart-line" key={line.product.id}>
                  <b>{line.product.nombre}</b>
                  <small>{money.format(Number(line.product.precio))} por unidad</small>
                  <div>
                    <button
                      onClick={() => quantity(line.product.id, -1)}
                      aria-label={`Disminuir ${line.product.nombre}`}
                    >
                      −
                    </button>
                    <span>{line.quantity}</span>
                    <button
                      onClick={() => quantity(line.product.id, 1)}
                      disabled={line.quantity >= line.product.stock}
                      aria-label={`Aumentar ${line.product.nombre}`}
                    >
                      +
                    </button>
                    <strong>{money.format(Number(line.product.precio) * line.quantity)}</strong>
                    <button
                      className="store-remove"
                      onClick={() =>
                        setLines((current) =>
                          current.filter((entry) => entry.product.id !== line.product.id),
                        )
                      }
                      aria-label={`Quitar ${line.product.nombre} del carrito`}
                    >
                      Quitar
                    </button>
                  </div>
                </div>
              ))}
              <div className="store-total">
                <span>Subtotal</span>
                <strong>{money.format(total)}</strong>
              </div>
              <div className="store-total">
                <span>Total</span>
                <strong>{money.format(total)}</strong>
              </div>
              <button className="store-checkout" disabled={busy} onClick={() => void checkout()}>
                {busy ? 'Procesando…' : 'Confirmar pedido'}
              </button>
              <small>
                Para continuar, inicia sesión. El pedido debe quedar pendiente de pago y sin afectar
                el stock físico.
              </small>
            </>
          )}
        </aside>
      </div>
      {detail && (
        <div
          className="store-modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setDetail(null);
          }}
        >
          <section
            className="store-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="store-detail-title"
          >
            <button
              className="store-modal-close"
              onClick={() => setDetail(null)}
              aria-label="Cerrar detalles"
            >
              ×
            </button>
            <ProductPhoto product={detail} />
            <span>
              {detail.marca ? `${detail.marca} · ` : ''}
              {detail.categoria}
            </span>
            <h2 id="store-detail-title">{detail.nombre}</h2>
            <p>{detail.descripcion || 'Descripción pendiente.'}</p>
            <strong>{money.format(Number(detail.precio))}</strong>
            <p>{detail.stock} disponibles</p>
            <button
              className="store-add"
              onClick={() => {
                add(detail);
                setDetail(null);
              }}
              disabled={detail.stock < 1}
            >
              Agregar al carrito
            </button>
          </section>
        </div>
      )}
    </section>
  );
}
