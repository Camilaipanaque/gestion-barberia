import { useEffect, useMemo, useState } from 'react';
import { apiUrl } from './api-url';

type CatalogItem = {
  id: string;
  nombre: string;
  precio: number | string;
  stock?: number;
  sku?: string;
  descripcion?: string | null;
};
type CartLine = {
  tipo: 'producto' | 'servicio';
  referenciaId: string;
  nombre: string;
  sku?: string;
  precio: number;
  cantidad: number;
  stock?: number;
};
type Ticket = {
  id: string;
  codigoTicket: string;
  fecha: string;
  cliente: string;
  cajero: string;
  metodoPago: string | null;
  estado: string;
  total: string;
  detalles: Array<{
    nombre: string;
    cantidad: number;
    precioUnitario: string;
    total: string;
    tipo: string;
  }>;
};
type Sale = {
  id: string;
  codigoTicket: string;
  creadoEn: string;
  total: string;
  metodoPago: string | null;
  estado?: string;
  cliente?: { nombres: string; apellidos: string } | null;
  detalles?: Array<{ nombreItem: string; cantidad: number }>;
};

const demoProducts: CatalogItem[] = [
  {
    id: 'demo-product-1',
    sku: 'BEL-001',
    nombre: 'Cera modeladora',
    precio: 35.9,
    stock: 18,
    descripcion: 'Fijación media · acabado mate',
  },
  {
    id: 'demo-product-2',
    sku: 'BEL-002',
    nombre: 'Aceite para barba',
    precio: 42,
    stock: 4,
    descripcion: 'Hidratación con aroma a cedro',
  },
  {
    id: 'demo-product-3',
    sku: 'BEL-003',
    nombre: 'Shampoo revitalizante',
    precio: 52.5,
    stock: 12,
    descripcion: 'Limpieza suave · 250 ml',
  },
];
const demoServices: CatalogItem[] = [
  { id: 'demo-service-1', nombre: 'Corte clásico', precio: 35, descripcion: 'Corte y acabado' },
  { id: 'demo-service-2', nombre: 'Corte + barba', precio: 58, descripcion: 'Servicio completo' },
  {
    id: 'demo-service-3',
    nombre: 'Arreglo de barba',
    precio: 28,
    descripcion: 'Perfilado con toalla caliente',
  },
];
const money = new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' });

export function SalesApp() {
  const [token, setToken] = useState(() => localStorage.getItem('barbers-token') ?? '');
  const [products, setProducts] = useState(demoProducts);
  const [services, setServices] = useState(demoServices);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [view] = useState<'pos' | 'history'>(() =>
    window.location.pathname.endsWith('/historial') ? 'history' : 'pos',
  );
  const [category, setCategory] = useState<'producto' | 'servicio'>('producto');
  const [search, setSearch] = useState('');
  const [payment, setPayment] = useState('efectivo');
  const [history, setHistory] = useState<Sale[]>([]);
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [showLogin, setShowLogin] = useState(false);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [connected, setConnected] = useState(false);

  const request = async (url: string, init: RequestInit = {}) => {
    const response = await fetch(apiUrl(url), {
      ...init,
      signal: init.signal ?? AbortSignal.timeout(15000),
      headers: { ...(init.headers ?? {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.message ?? 'No se pudo completar la solicitud.');
    return data;
  };

  const loadCatalog = async (accessToken: string) => {
    setBusy(true);
    try {
      const headers = { Authorization: `Bearer ${accessToken}` };
      const [productResponse, serviceResponse] = await Promise.all([
        fetch(apiUrl('/api/inventario/productos?limite=100'), { headers }),
        fetch(apiUrl('/api/servicios?limite=100'), { headers }),
      ]);
      if (productResponse.status === 401 || serviceResponse.status === 401) {
        localStorage.removeItem('barbers-token');
        setToken('');
        setConnected(false);
        setShowLogin(true);
        throw new Error('La sesión venció. Inicia sesión otra vez.');
      }
      if (!productResponse.ok || !serviceResponse.ok)
        throw new Error('No se pudo cargar el catálogo. Revisa que la API esté activa.');
      const productData = (await productResponse.json()) as { items: CatalogItem[] };
      const serviceData = (await serviceResponse.json()) as { items: CatalogItem[] };
      setProducts(productData.items.filter((item) => !item.sku?.toUpperCase().startsWith('DEMO-')));
      setServices(serviceData.items);
      setConnected(true);
      setNotice('');
    } catch (error) {
      setConnected(false);
      setNotice(
        error instanceof DOMException && error.name === 'TimeoutError'
          ? 'La API tardó demasiado en responder. Verifica la conexión e inténtalo nuevamente.'
          : error instanceof Error
            ? error.message
            : 'No se pudo conectar con la API.',
      );
    } finally {
      setBusy(false);
    }
  };

  const loadHistory = async () => {
    if (!token) return;
    try {
      const data = (await request('/api/ventas?pagina=1&limite=50')) as { items: Sale[] };
      setHistory(data.items);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'No se pudo cargar el historial.');
    }
  };

  useEffect(() => {
    if (token) void loadCatalog(token);
  }, []);
  useEffect(() => {
    if (view === 'history' && connected) void loadHistory();
  }, [view, connected]);

  const catalog = category === 'producto' ? products : services;
  const visible = catalog.filter((item) =>
    `${item.nombre} ${item.sku ?? ''}`.toLowerCase().includes(search.toLowerCase()),
  );
  const total = useMemo(
    () => cart.reduce((sum, item) => sum + Math.round(item.precio * 100) * item.cantidad, 0) / 100,
    [cart],
  );

  const add = (item: CatalogItem) => {
    if (category === 'producto' && (item.stock ?? 0) < 1)
      return setNotice('Este producto no tiene existencias disponibles.');
    setCart((current) => {
      const key = `${category}:${item.id}`;
      const existing = current.find((line) => `${line.tipo}:${line.referenciaId}` === key);
      if (existing) {
        if (category === 'producto' && existing.cantidad >= (item.stock ?? 0)) {
          setNotice(`Solo hay ${item.stock} unidades disponibles.`);
          return current;
        }
        return current.map((line) =>
          `${line.tipo}:${line.referenciaId}` === key
            ? { ...line, cantidad: line.cantidad + 1 }
            : line,
        );
      }
      return [
        ...current,
        {
          tipo: category,
          referenciaId: item.id,
          nombre: item.nombre,
          sku: item.sku,
          precio: Number(item.precio),
          cantidad: 1,
          stock: item.stock,
        },
      ];
    });
    setNotice('');
  };

  const changeQuantity = (line: CartLine, delta: number) =>
    setCart((current) =>
      current.flatMap((item) => {
        if (item.referenciaId !== line.referenciaId || item.tipo !== line.tipo) return [item];
        const cantidad = item.cantidad + delta;
        if (cantidad < 1) return [];
        if (item.tipo === 'producto' && cantidad > (item.stock ?? 0)) {
          setNotice(`Solo hay ${item.stock} unidades disponibles de ${item.nombre}.`);
          return [item];
        }
        return [{ ...item, cantidad }];
      }),
    );

  const signIn = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    try {
      const response = await fetch(apiUrl('/api/identidad/sesiones'), {
        signal: AbortSignal.timeout(15000),
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: form.get('email'), password: form.get('password') }),
      });
      const result = (await response.json()) as { accessToken?: string; message?: string };
      if (!response.ok || !result.accessToken)
        throw new Error(result.message ?? 'Credenciales inválidas o API no disponible.');
      localStorage.setItem('barbers-token', result.accessToken);
      setToken(result.accessToken);
      setCart([]);
      setShowLogin(false);
      await loadCatalog(result.accessToken);
    } catch (error) {
      setNotice(
        error instanceof DOMException && error.name === 'TimeoutError'
          ? 'El inicio de sesión tardó demasiado. Verifica la conexión e inténtalo nuevamente.'
          : error instanceof Error
            ? error.message
            : 'No se pudo iniciar sesión.',
      );
    } finally {
      setBusy(false);
    }
  };

  const checkout = async () => {
    if (!connected || !token) {
      setShowLogin(true);
      return;
    }
    if (!cart.length) return;
    setBusy(true);
    try {
      const sale = (await request('/api/ventas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          metodoPago: payment,
          items: cart.map(({ tipo, referenciaId, cantidad }) => ({ tipo, referenciaId, cantidad })),
        }),
      })) as { id: string };
      const receipt = (await request(`/api/ventas/${sale.id}/ticket`)) as Ticket;
      setTicket(receipt);
      setCart([]);
      setNotice('Venta cobrada. El ticket está listo para imprimir.');
      await loadCatalog(token);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'No se pudo registrar la venta.');
    } finally {
      setBusy(false);
    }
  };

  const printTicket = async (saleId: string) => {
    try {
      const receipt = (await request(`/api/ventas/${saleId}/ticket`)) as Ticket;
      setTicket(receipt);
      window.setTimeout(() => window.print(), 100);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'No se pudo abrir el ticket.');
    }
  };

  const updateOrder = async (
    saleId: string,
    estado: 'cancelada' | 'pagada',
    metodoPago?: 'efectivo' | 'yape',
  ) => {
    if (
      estado === 'pagada' &&
      !window.confirm('Confirma que recibiste este pago por efectivo o Yape.')
    )
      return;
    setBusy(true);
    try {
      const confirmingPayment = estado === 'pagada';
      await request(
        confirmingPayment ? `/api/ventas/${saleId}/confirmar-pago` : `/api/ventas/${saleId}/estado`,
        {
          method: confirmingPayment ? 'POST' : 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(
            confirmingPayment ? { metodoPago, confirmaRecepcion: true } : { estado },
          ),
        },
      );
      await loadHistory();
      if (token) await loadCatalog(token);
      setNotice(
        estado === 'cancelada'
          ? 'Pedido cancelado.'
          : `Pago confirmado en ${metodoPago}. Stock actualizado.`,
      );
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'No se pudo actualizar el pedido.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="sales-shell">
      <header className="sales-header">
        <a href="/admin" className="sales-brand">
          <span>B.</span> BARBERS CAMILA
        </a>
        <nav>
          <a href="/admin">Inventario</a>
          <a className={view === 'pos' ? 'current' : ''} href="/ventas">
            Nueva venta
          </a>
          <a className={view === 'history' ? 'current' : ''} href="/ventas/historial">
            Historial
          </a>
          <a href="/reportes">Panel</a>
        </nav>
        <div className="sales-user">
          <span className={connected ? 'online' : ''} />
          {connected ? 'API conectada' : 'Vista previa'}
          <button
            onClick={() =>
              connected
                ? (localStorage.removeItem('barbers-token'),
                  setToken(''),
                  setConnected(false),
                  setProducts(demoProducts),
                  setServices(demoServices))
                : setShowLogin(true)
            }
          >
            {connected ? 'Salir' : 'Iniciar sesión'}
          </button>
        </div>
      </header>
      <main className="sales-main">
        <div className="sales-title">
          <div>
            <small>OPERACIONES / VENTAS</small>
            <h1>{view === 'history' ? 'Historial de ventas' : 'Punto de venta'}</h1>
            <p>
              {view === 'history'
                ? 'Consulta tus ventas y vuelve a imprimir un ticket.'
                : 'Agrega productos y servicios para crear una nueva venta.'}
            </p>
          </div>
          {view === 'history' && (
            <a className="sale-primary" href="/ventas">
              ＋ Nueva venta
            </a>
          )}
        </div>
        {notice && (
          <div className="sales-notice">
            <span>ⓘ</span>
            {notice}
            <button onClick={() => setNotice('')}>×</button>
          </div>
        )}
        {!connected && (
          <div className="sales-preview">
            <b>Vista previa de demostración</b>
            <span>
              Los artículos son ejemplos. Conecta la API para cobrar y guardar ventas reales.
            </span>
            <button onClick={() => setShowLogin(true)}>Conectar →</button>
          </div>
        )}

        {view === 'pos' ? (
          <div className="pos-layout">
            <section className="catalog-pane">
              <div className="catalog-tools">
                <div className="sale-tabs">
                  <button
                    className={category === 'producto' ? 'active' : ''}
                    onClick={() => setCategory('producto')}
                  >
                    Productos
                  </button>
                  <button
                    className={category === 'servicio' ? 'active' : ''}
                    onClick={() => setCategory('servicio')}
                  >
                    Servicios
                  </button>
                </div>
                <label className="sale-search">
                  ⌕{' '}
                  <input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Buscar producto o servicio"
                  />
                </label>
              </div>
              <div className="catalog-grid">
                {visible.map((item, index) => (
                  <button className="catalog-card" key={item.id} onClick={() => add(item)}>
                    <span className={`catalog-art art-${index % 4}`}>
                      {category === 'producto'
                        ? ['✳', '◉', '✦', '◌'][index % 4]
                        : ['✂', '✧', '✳', '◈'][index % 4]}
                    </span>
                    <span className="catalog-info">
                      <b>{item.nombre}</b>
                      <small>
                        {category === 'producto'
                          ? `${item.sku} · ${item.stock} disponibles`
                          : item.descripcion || 'Servicio'}
                      </small>
                      <strong>{money.format(Number(item.precio))}</strong>
                    </span>
                    <span className="catalog-add">＋</span>
                  </button>
                ))}
              </div>
              {visible.length === 0 && (
                <div className="catalog-empty">No hay resultados para esta búsqueda.</div>
              )}
            </section>
            <aside className="cart-pane">
              <div className="cart-heading">
                <div>
                  <h2>Venta actual</h2>
                  <small>
                    {cart.length} {cart.length === 1 ? 'artículo' : 'artículos'}
                  </small>
                </div>
                <button onClick={() => setCart([])} disabled={!cart.length}>
                  Vaciar
                </button>
              </div>
              {cart.length === 0 ? (
                <div className="cart-empty">
                  <span>◫</span>
                  <b>Tu venta está vacía</b>
                  <small>
                    Selecciona un producto o servicio
                    <br />
                    para comenzar.
                  </small>
                </div>
              ) : (
                <div className="cart-lines">
                  {cart.map((line) => (
                    <div className="cart-line" key={`${line.tipo}:${line.referenciaId}`}>
                      <div className="cart-line-top">
                        <span className="cart-type">
                          {line.tipo === 'producto' ? 'PRODUCTO' : 'SERVICIO'}
                        </span>
                        <button
                          onClick={() =>
                            setCart((current) => current.filter((entry) => entry !== line))
                          }
                        >
                          ×
                        </button>
                      </div>
                      <b>{line.nombre}</b>
                      <div className="cart-line-bottom">
                        <div className="quantity-control">
                          <button onClick={() => changeQuantity(line, -1)}>−</button>
                          <span>{line.cantidad}</span>
                          <button onClick={() => changeQuantity(line, 1)}>＋</button>
                        </div>
                        <strong>{money.format(line.precio * line.cantidad)}</strong>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <div className="cart-summary">
                <div>
                  <span>Subtotal</span>
                  <b>{money.format(total)}</b>
                </div>
                <div className="summary-total">
                  <span>Total</span>
                  <strong>{money.format(total)}</strong>
                </div>
                <label className="payment-select">
                  Método de pago
                  <select value={payment} onChange={(event) => setPayment(event.target.value)}>
                    <option value="efectivo">Efectivo</option>
                    <option value="tarjeta">Tarjeta</option>
                    <option value="transferencia">Transferencia</option>
                    <option value="yape">Yape</option>
                    <option value="plin">Plin</option>
                  </select>
                </label>
                <button
                  className="checkout-button"
                  disabled={!cart.length || busy}
                  onClick={() => void checkout()}
                >
                  {busy
                    ? 'Procesando…'
                    : connected
                      ? 'Confirmar pago recibido'
                      : 'Conectar para cobrar'}{' '}
                  <span>→</span>
                </button>
                <small className="secure-note">
                  Al confirmar registras el pago recibido. No se procesa ningún pago automático.
                </small>
              </div>
            </aside>
          </div>
        ) : (
          <section className="history-card">
            <div className="history-toolbar">
              <h2>Ventas recientes</h2>
              <label>
                Buscar ticket
                <input
                  placeholder="Código de ticket"
                  onChange={(event) => setSearch(event.target.value)}
                />
              </label>
            </div>
            {connected ? (
              <div className="history-table-wrap">
                <table className="history-table">
                  <thead>
                    <tr>
                      <th>TICKET</th>
                      <th>FECHA</th>
                      <th>CLIENTE</th>
                      <th>ARTÍCULOS</th>
                      <th>MÉTODO</th>
                      <th>ESTADO</th>
                      <th>TOTAL</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {history
                      .filter((sale) =>
                        sale.codigoTicket.toLowerCase().includes(search.toLowerCase()),
                      )
                      .map((sale) => (
                        <tr key={sale.id}>
                          <td>
                            <b>{sale.codigoTicket}</b>
                          </td>
                          <td>{new Date(sale.creadoEn).toLocaleString('es-PE')}</td>
                          <td>
                            {sale.cliente
                              ? `${sale.cliente.nombres} ${sale.cliente.apellidos}`
                              : 'Público general'}
                          </td>
                          <td>
                            {sale.detalles
                              ?.map((line) => `${line.cantidad} × ${line.nombreItem}`)
                              .join(', ') || '—'}
                          </td>
                          <td>
                            <span className="payment-pill">{sale.metodoPago ?? '—'}</span>
                          </td>
                          <td>{sale.estado === 'pendiente' ? 'Pendiente de pago' : sale.estado}</td>
                          <td>
                            <b>{money.format(Number(sale.total))}</b>
                          </td>
                          <td>
                            {sale.estado === 'pendiente' ? (
                              <div style={{ display: 'grid', gap: 6 }}>
                                <button
                                  className="print-button"
                                  disabled={busy}
                                  onClick={() => void updateOrder(sale.id, 'pagada', 'efectivo')}
                                >
                                  Confirmar efectivo
                                </button>
                                <button
                                  className="print-button"
                                  disabled={busy}
                                  onClick={() => void updateOrder(sale.id, 'pagada', 'yape')}
                                >
                                  Confirmar Yape
                                </button>
                                <button
                                  className="print-button"
                                  disabled={busy}
                                  onClick={() => void updateOrder(sale.id, 'cancelada')}
                                >
                                  Cancelar pedido
                                </button>
                              </div>
                            ) : (
                              <button
                                className="print-button"
                                onClick={() => void printTicket(sale.id)}
                              >
                                Imprimir ticket
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
                {history.length === 0 && (
                  <div className="catalog-empty">Aún no hay ventas registradas.</div>
                )}
              </div>
            ) : (
              <div className="history-preview">
                <span>▤</span>
                <b>El historial aparecerá al conectar la API</b>
                <p>Inicia sesión para consultar ventas guardadas y reimprimir sus tickets.</p>
                <button className="sale-primary" onClick={() => setShowLogin(true)}>
                  Iniciar sesión
                </button>
              </div>
            )}
          </section>
        )}
      </main>

      {ticket && (
        <div
          className="ticket-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setTicket(null);
          }}
        >
          <section className="print-ticket">
            <button className="ticket-close no-print" onClick={() => setTicket(null)}>
              ×
            </button>
            <div className="ticket-brand">BARBERS CAMILA</div>
            <small className="ticket-subtitle">COMPROBANTE INTERNO DE VENTA</small>
            <div className="ticket-rule" />
            <div className="ticket-meta">
              <span>Ticket</span>
              <b>{ticket.codigoTicket}</b>
              <span>Fecha</span>
              <b>{new Date(ticket.fecha).toLocaleString('es-PE')}</b>
              <span>Cliente</span>
              <b>{ticket.cliente}</b>
              <span>Atendió</span>
              <b>{ticket.cajero}</b>
              <span>Estado</span>
              <b>
                {ticket.estado === 'pendiente'
                  ? 'PEDIDO PENDIENTE · SIN PAGO REGISTRADO'
                  : (ticket.metodoPago?.toUpperCase() ?? '—')}
              </b>
            </div>
            <div className="ticket-rule" />
            <div className="ticket-lines">
              {ticket.detalles.map((line, index) => (
                <div key={`${line.nombre}-${index}`}>
                  <span>
                    {line.cantidad} × {line.nombre}
                  </span>
                  <b>{money.format(Number(line.total))}</b>
                  <small>{money.format(Number(line.precioUnitario))} c/u</small>
                </div>
              ))}
            </div>
            <div className="ticket-rule" />
            <div className="ticket-total">
              <span>TOTAL</span>
              <b>{money.format(Number(ticket.total))}</b>
            </div>
            <p className="ticket-thanks">
              {ticket.estado === 'pendiente' ? 'Pedido pendiente de pago' : 'Gracias por tu visita'}
            </p>
            <button className="sale-primary no-print" onClick={() => window.print()}>
              Imprimir ticket
            </button>
          </section>
        </div>
      )}
      {showLogin && (
        <div
          className="sales-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setShowLogin(false);
          }}
        >
          <section className="sales-modal">
            <button className="sales-modal-close" onClick={() => setShowLogin(false)}>
              ×
            </button>
            <span className="login-mark">B.</span>
            <small>BARBERS CAMILA</small>
            <h2>Conecta tu cuenta</h2>
            <p>Inicia sesión para registrar ventas reales y actualizar existencias.</p>
            <form onSubmit={signIn}>
              {notice && <p role="alert">{notice}</p>}
              <label>
                Correo
                <input type="email" name="email" required placeholder="tu@barberscamila.com" />
              </label>
              <label>
                Contraseña
                <input type="password" name="password" required />
              </label>
              <button className="checkout-button" disabled={busy}>
                {busy ? 'Conectando…' : 'Iniciar sesión →'}
              </button>
            </form>
            <small className="api-hint">La API debe estar activa en localhost:3000.</small>
          </section>
        </div>
      )}
    </div>
  );
}
