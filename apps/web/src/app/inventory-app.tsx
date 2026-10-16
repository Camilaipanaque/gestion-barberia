import { useEffect, useMemo, useState } from 'react';

type Product = {
  id: string;
  sku: string;
  nombre: string;
  descripcion?: string | null;
  categoria?: string;
  precio: number | string;
  stock: number;
  stockMinimo: number;
  activo?: boolean;
};

type Dialog = 'login' | 'create' | 'edit' | 'entrada' | 'salida' | null;

const demoProducts: Product[] = [
  { id: 'demo-1', sku: 'BEL-001', nombre: 'Cera modeladora', descripcion: 'Fijación media · acabado mate', precio: 35.9, stock: 18, stockMinimo: 5 },
  { id: 'demo-2', sku: 'BEL-002', nombre: 'Aceite para barba', descripcion: 'Hidratación con aroma a cedro', precio: 42, stock: 4, stockMinimo: 6 },
  { id: 'demo-3', sku: 'BEL-003', nombre: 'Shampoo revitalizante', descripcion: 'Limpieza suave · 250 ml', precio: 52.5, stock: 12, stockMinimo: 4 },
  { id: 'BEL-004', sku: 'BEL-004', nombre: 'Polvo texturizador', descripcion: 'Volumen ligero · 20 g', precio: 48, stock: 2, stockMinimo: 5 },
  { id: 'BEL-005', sku: 'BEL-005', nombre: 'Bálsamo para barba', descripcion: 'Control y suavidad', precio: 39.9, stock: 9, stockMinimo: 3 },
];

const currency = new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' });

export function InventoryApp() {
  const [products, setProducts] = useState<Product[]>(demoProducts);
  const [token, setToken] = useState(() => localStorage.getItem('barbers-token') ?? '');
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'todos' | 'bajo'>('todos');
  const [dialog, setDialog] = useState<Dialog>(null);
  const [selected, setSelected] = useState<Product | null>(null);

  const refresh = async (accessToken: string) => {
    setLoading(true);
    try {
      const response = await fetch('/api/inventario/productos?incluirInactivos=true&limite=100', {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!response.ok) throw new Error(response.status === 401 ? 'La sesión venció. Inicia sesión otra vez.' : 'No se pudo cargar inventario. Verifica que el backend y la migración estén activos.');
      const data = await response.json() as { items: Product[] };
      setProducts(data.items);
      setConnected(true);
      setMessage('');
    } catch (error) {
      setConnected(false);
      setMessage(error instanceof Error ? error.message : 'No se pudo conectar con la API.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (token) void refresh(token);
  }, []);

  const visibleProducts = useMemo(() => products.filter((product) => {
    const matchesQuery = `${product.nombre} ${product.sku}`.toLowerCase().includes(query.trim().toLowerCase());
    const matchesFilter = filter === 'todos' || product.stock <= product.stockMinimo;
    return matchesQuery && matchesFilter;
  }), [products, query, filter]);

  const lowStockCount = products.filter((product) => product.stock <= product.stockMinimo).length;
  const totalUnits = products.reduce((sum, product) => sum + product.stock, 0);
  const inventoryValue = products.reduce((sum, product) => sum + Number(product.precio) * product.stock, 0);

  const openDialog = (kind: Exclude<Dialog, null>, product?: Product) => {
    if (!connected && kind !== 'login') {
      setMessage('Inicia sesión para registrar cambios. La vista previa es solo demostrativa.');
      setDialog('login');
      return;
    }
    setSelected(product ?? null);
    setDialog(kind);
  };

  const signIn = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setLoading(true);
    try {
      const response = await fetch('/api/identidad/sesiones', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: form.get('email'), password: form.get('password') }),
      });
      const result = await response.json() as { accessToken?: string; message?: string };
      if (!response.ok || !result.accessToken) throw new Error(result.message ?? 'No se pudo iniciar sesión. Revisa tus credenciales y que la API esté activa.');
      localStorage.setItem('barbers-token', result.accessToken);
      setToken(result.accessToken);
      setDialog(null);
      await refresh(result.accessToken);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudo iniciar sesión.');
    } finally {
      setLoading(false);
    }
  };

  const submitAction = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token || !dialog) return;
    const form = new FormData(event.currentTarget);
    const isMovement = dialog === 'entrada' || dialog === 'salida';
    const isEdit = dialog === 'edit';
    const path = isMovement
      ? `/api/inventario/productos/${selected?.id}/${dialog === 'entrada' ? 'entradas' : 'salidas'}`
      : isEdit ? `/api/inventario/productos/${selected?.id}` : '/api/inventario/productos';
    const payload = isMovement
      ? { cantidad: Number(form.get('cantidad')), motivo: String(form.get('motivo') ?? '') }
      : { sku: form.get('sku'), nombre: form.get('nombre'), descripcion: form.get('descripcion') || null, categoria: form.get('categoria') || 'general', precio: Number(form.get('precio')), stockMinimo: Number(form.get('stockMinimo') || 0) };
    setLoading(true);
    try {
      const response = await fetch(path, {
        method: isEdit ? 'PATCH' : 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const result = await response.json() as { message?: string };
      if (!response.ok) throw new Error(result.message ?? 'No se pudo guardar el cambio.');
      setDialog(null);
      await refresh(token);
      setMessage(dialog === 'create' ? 'Producto registrado.' : isEdit ? 'Producto actualizado.' : 'Movimiento de stock registrado.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudo guardar el cambio.');
    } finally {
      setLoading(false);
    }
  };

  const signOut = () => {
    localStorage.removeItem('barbers-token');
    setToken('');
    setConnected(false);
    setProducts(demoProducts);
    setMessage('Vista previa local. Inicia sesión para ver los datos reales.');
  };

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#inicio" aria-label="Barbers Camila inicio">
          <span className="brand-mark">B<span>.</span></span>
          <span className="brand-name">BARBERS <b>CAMILA</b></span>
        </a>
        <div className="workspace-label">ESPACIO DE TRABAJO</div>
        <div className="workspace-card"><span className="workspace-icon">✦</span><span><b>Camila Studio</b><small>Local principal</small></span><span className="chevron">⌄</span></div>
        <div className="nav-label">GESTIÓN</div>
        <nav className="side-nav">
          <a href="#agenda"><span>▦</span> Agenda <small>›</small></a>
          <a href="#clientes"><span>♙</span> Clientes <small>›</small></a>
          <a href="#servicios"><span>✂</span> Servicios <small>›</small></a>
          <a className="active" href="#inventario"><span>▤</span> Inventario <small>›</small></a>
          <a href="/ventas"><span>◫</span> Ventas <small>›</small></a>
          <a href="/reportes"><span>⌁</span> Reportes <small>›</small></a>
        </nav>
        <div className="sidebar-bottom">
          <div className="help-card"><span className="help-icon">?</span><b>¿Necesitas ayuda?</b><p>Estamos aquí para ayudarte a gestionar tu negocio.</p><button onClick={() => setMessage('Pronto podrás contactar al equipo de soporte desde aquí.')}>Centro de ayuda <span>↗</span></button></div>
          <div className="profile"><div className="avatar">C</div><div><b>Camila</b><small>Administradora</small></div><button aria-label="Opciones de perfil">•••</button></div>
        </div>
      </aside>

      <main className="main-content" id="inventario">
        <header className="topbar">
          <div className="breadcrumb">Gestión <span>/</span> <b>Inventario</b></div>
          <div className="top-actions"><button className="icon-button" aria-label="Notificaciones">♧<i /></button><div className="top-divider" />
            {connected ? <button className="connection-button connected" onClick={signOut}><i /> API conectada <span>⌄</span></button> : <button className="connection-button" onClick={() => openDialog('login')}><i /> Conectar API <span>↗</span></button>}
            <div className="avatar top-avatar">C</div>
          </div>
        </header>

        <div className="page-wrap">
          <div className="page-heading">
            <div><div className="eyebrow"><span className="heading-icon">▤</span> OPERACIONES</div><h1>Productos e inventario</h1><p>Controla tus productos, existencias y movimientos desde un solo lugar.</p></div>
            <button className="primary-button" onClick={() => openDialog('create')}><span>＋</span> Nuevo producto</button>
          </div>

          {!connected && <div className="preview-banner"><span className="preview-dot" /><div><b>Estás viendo una vista previa</b><small>Los datos son de ejemplo. Inicia sesión para consultar y actualizar tu inventario.</small></div><button onClick={() => openDialog('login')}>Conectar con mi cuenta <span>→</span></button></div>}
          {message && <div className="notice"><span>ⓘ</span>{message}<button onClick={() => setMessage('')} aria-label="Cerrar aviso">×</button></div>}

          <section className="metrics-grid" aria-label="Resumen del inventario">
            <article className="metric-card"><div className="metric-top"><span className="metric-icon purple">▤</span><span className="metric-caption">CATÁLOGO</span><span className="metric-more">•••</span></div><strong>{products.length}</strong><div className="metric-foot"><span className="metric-mark purple-text">↑</span> Productos registrados</div></article>
            <article className="metric-card"><div className="metric-top"><span className="metric-icon green">⌑</span><span className="metric-caption">EXISTENCIAS</span><span className="metric-more">•••</span></div><strong>{totalUnits}</strong><div className="metric-foot"><span className="metric-mark green-text">↗</span> Unidades disponibles</div></article>
            <article className="metric-card"><div className="metric-top"><span className="metric-icon amber">⚠</span><span className="metric-caption">ATENCIÓN</span><span className="metric-more">•••</span></div><strong>{lowStockCount}<em> productos</em></strong><div className="metric-foot"><span className="metric-mark amber-text">!</span> En o bajo el mínimo</div></article>
            <article className="metric-card"><div className="metric-top"><span className="metric-icon blue">S/</span><span className="metric-caption">VALOR EN STOCK</span><span className="metric-more">•••</span></div><strong className="money-value">{currency.format(inventoryValue)}</strong><div className="metric-foot"><span className="metric-mark blue-text">◈</span> Según precio de venta</div></article>
          </section>

          <section className="inventory-panel">
            <div className="panel-heading"><div><h2>Catálogo de productos</h2><p>Administra tus productos y mantén tus existencias al día.</p></div><button className="export-button" onClick={() => setMessage('La exportación estará disponible próximamente.')}><span>⇩</span> Exportar</button></div>
            <div className="table-toolbar"><div className="tabs"><button className={filter === 'todos' ? 'selected' : ''} onClick={() => setFilter('todos')}>Todos <span>{products.length}</span></button><button className={filter === 'bajo' ? 'selected' : ''} onClick={() => setFilter('bajo')}>Stock bajo <span className="tab-alert">{lowStockCount}</span></button></div>
              <label className="search-box"><span>⌕</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar producto o SKU..." /><kbd>⌘ K</kbd></label>
              <button className="filter-button" onClick={() => setFilter(filter === 'todos' ? 'bajo' : 'todos')}>☷ <span>Filtros</span></button>
            </div>
            <div className="table-scroll"><table><thead><tr><th><input type="checkbox" aria-label="Seleccionar todos" /></th><th>PRODUCTO <span>↕</span></th><th>SKU <span>↕</span></th><th>PRECIO <span>↕</span></th><th>STOCK DISPONIBLE <span>↕</span></th><th>ESTADO</th><th /></tr></thead>
              <tbody>{visibleProducts.map((product, index) => {
                const low = product.stock <= product.stockMinimo;
                return <tr key={product.id}><td><input type="checkbox" aria-label={`Seleccionar ${product.nombre}`} /></td><td><div className="product-cell"><div className={`product-thumb product-thumb-${index % 5}`}>{['✳', '◉', '✦', '◌', '✺'][index % 5]}</div><div><b>{product.nombre}</b><small>{product.descripcion || 'Producto de belleza'}</small></div></div></td><td className="sku-cell">{product.sku}</td><td className="price-cell">{currency.format(Number(product.precio))}</td><td><div className="stock-cell"><b>{product.stock} <small>unid.</small></b><div className="stock-track"><i className={low ? 'low' : ''} style={{ width: `${Math.min(100, Math.max(12, product.stock * 5))}%` }} /></div></div></td><td><span className={`status-pill ${low ? 'low-status' : 'good-status'}`}><i />{low ? 'Stock bajo' : 'Disponible'}</span></td><td><div className="row-actions"><button title="Editar producto" aria-label={`Editar ${product.nombre}`} onClick={() => openDialog('edit', product)}>✎</button><button title="Registrar entrada" onClick={() => openDialog('entrada', product)}>＋</button><button title="Registrar salida" onClick={() => openDialog('salida', product)}>−</button></div></td></tr>;
              })}</tbody></table></div>
            {visibleProducts.length === 0 && <div className="empty-state"><span>⌕</span><b>No encontramos productos</b><p>Prueba con otro nombre o cambia el filtro.</p></div>}
            <footer className="table-footer"><span>Mostrando <b>{visibleProducts.length ? 1 : 0}–{visibleProducts.length}</b> de <b>{visibleProducts.length}</b> productos</span><div><button disabled>← Anterior</button><button className="page-number">1</button><button disabled>Siguiente →</button></div></footer>
          </section>
          <div className="page-footnote"><span>✦</span> Mantener actualizado tu inventario te ayuda a brindar siempre la mejor experiencia.</div>
        </div>
      </main>

      {dialog && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setDialog(null); }}><section className="modal" role="dialog" aria-modal="true">
        <button className="modal-close" onClick={() => setDialog(null)} aria-label="Cerrar">×</button>
        {dialog === 'login' ? <>
          <div className="modal-icon">↗</div><div className="modal-kicker">CONECTA TU CUENTA</div><h2>Inicia sesión</h2>
          <p>Conéctate para consultar el inventario real y registrar movimientos.</p>
          <form onSubmit={signIn}>
            <label>Correo electrónico<input name="email" type="email" placeholder="tu@barberscamila.com" required /></label>
            <label>Contraseña<input name="password" type="password" placeholder="Tu contraseña" required /></label>
            <button className="primary-button full-button" disabled={loading}>{loading ? 'Conectando…' : 'Iniciar sesión'} <span>→</span></button>
          </form>
          <small className="modal-hint">La API debe estar activa en localhost:3000.</small>
        </> : dialog === 'entrada' || dialog === 'salida' ? <>
          <div className="modal-icon">{dialog === 'entrada' ? '↙' : '↗'}</div><div className="modal-kicker">INVENTARIO</div>
          <h2>{dialog === 'entrada' ? 'Registrar entrada' : 'Registrar salida'}</h2>
          <p>{selected?.nombre} · Stock actual: {selected?.stock} unidades</p>
          <form onSubmit={submitAction}>
            <label>Cantidad<input name="cantidad" type="number" min="1" max={dialog === 'salida' ? selected?.stock : undefined} placeholder="0" required /></label>
            <label>Motivo<input name="motivo" placeholder={dialog === 'entrada' ? 'Compra a proveedor' : 'Producto dañado, uso interno…'} required minLength={3} maxLength={500} /></label>
            <button className="primary-button full-button" disabled={loading}>{loading ? 'Guardando…' : 'Guardar'} <span>→</span></button>
          </form>
        </> : <>
          <div className="modal-icon">{dialog === 'edit' ? '✎' : '＋'}</div><div className="modal-kicker">INVENTARIO</div>
          <h2>{dialog === 'edit' ? 'Editar producto' : 'Nuevo producto'}</h2>
          <p>{dialog === 'edit' ? 'Actualiza la información, el precio y el stock mínimo del producto.' : 'Añade un producto al catálogo. El stock inicial comienza en cero.'}</p>
          <form onSubmit={submitAction}>
            <label>SKU<input name="sku" placeholder="BEL-006" defaultValue={dialog === 'edit' ? selected?.sku : ''} required maxLength={60} /></label>
            <label>Nombre del producto<input name="nombre" placeholder="Nombre del producto" defaultValue={dialog === 'edit' ? selected?.nombre : ''} required minLength={2} maxLength={120} /></label>
            <label>Descripción <small>(opcional)</small><input name="descripcion" placeholder="Detalle breve del producto" defaultValue={dialog === 'edit' ? selected?.descripcion ?? '' : ''} maxLength={1000} /></label>
            <label>Categoría<input name="categoria" placeholder="cabello, barba…" defaultValue={dialog === 'edit' ? selected?.categoria ?? 'general' : ''} maxLength={80} /></label>
            <div className="form-row">
              <label>Precio (S/)<input name="precio" type="number" step="0.01" min="0.01" defaultValue={dialog === 'edit' ? selected?.precio : ''} required /></label>
              <label>Stock mínimo<input name="stockMinimo" type="number" min="0" defaultValue={dialog === 'edit' ? selected?.stockMinimo : 0} /></label>
            </div>
            <button className="primary-button full-button" disabled={loading}>{loading ? 'Guardando…' : dialog === 'edit' ? 'Guardar cambios' : 'Registrar producto'} <span>→</span></button>
          </form>
        </>}
      </section></div>}
    </div>
  );
}
