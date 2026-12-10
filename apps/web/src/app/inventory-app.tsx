import { useEffect, useMemo, useState } from 'react';
import './inventory-store.css';
import './inventory-photo-pending.css';
import { apiAssetUrl, apiUrl } from './api-url';

type Product = {
  id: string;
  sku: string;
  nombre: string;
  marca?: string | null;
  descripcion?: string | null;
  categoria?: string;
  precio: number | string;
  stock: number;
  stockMinimo: number;
  activo?: boolean;
  imagen?: string | null;
};

type Dialog = 'login' | 'create' | 'edit' | 'entrada' | 'salida' | null;

function InventoryPhoto({ product }: { product: Product }) {
  const [pending, setPending] = useState(!product.imagen);
  useEffect(() => setPending(!product.imagen), [product.id, product.imagen]);
  return pending ? (
    <span className="product-thumb product-thumb-pending">Imagen pendiente</span>
  ) : (
    <img
      className="product-thumb"
      src={apiAssetUrl(product.imagen!)}
      alt={product.nombre}
      onError={() => setPending(true)}
    />
  );
}

const currency = new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' });
const productPhotoLimit = 5 * 1024 * 1024;
const acceptedProductPhotoTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
const otherCategoryOption = '__other_category__';
const defaultProductCategories = [
  'Champú',
  'Acondicionador',
  'Perfume',
  'Esmalte',
  'Labial',
  'Cera para cabello',
  'Aceite para barba',
];

function validateProductForm(form: FormData, photo: File | null, existingSku?: string): string {
  const sku = String(form.get('sku') ?? '').trim();
  const nombre = String(form.get('nombre') ?? '').trim();
  const marca = String(form.get('marca') ?? '').trim();
  const descripcion = String(form.get('descripcion') ?? '').trim();
  const categoryChoice = String(form.get('categoriaSeleccion') ?? '').trim();
  const categoria =
    categoryChoice === otherCategoryOption
      ? String(form.get('nuevaCategoria') ?? '').trim()
      : categoryChoice;
  const precioValue = String(form.get('precio') ?? '').trim();
  const precio = Number(precioValue);
  const stockMinimoValue = String(form.get('stockMinimo') ?? '0').trim() || '0';
  const stockMinimo = Number(stockMinimoValue);

  if (!sku) return 'Ingresa el SKU real del producto.';
  if (sku.length > 60) return 'El SKU no puede superar los 60 caracteres.';
  const unchangedExistingSku =
    existingSku !== undefined && sku.toUpperCase() === existingSku.trim().toUpperCase();
  if (/^DEMO-/i.test(sku) && !unchangedExistingSku)
    return 'Los SKU que comienzan con DEMO- están reservados para pruebas.';
  if (nombre.length < 2 || nombre.length > 120)
    return 'El nombre debe tener entre 2 y 120 caracteres.';
  if (marca.length > 120) return 'La marca no puede superar los 120 caracteres.';
  if (descripcion.length > 1000) return 'La descripción no puede superar los 1000 caracteres.';
  if (!categoria)
    return categoryChoice === otherCategoryOption
      ? 'Escribe la nueva categoría.'
      : 'Selecciona una categoría.';
  if (categoria.length < 2 || categoria.length > 80)
    return 'La categoría debe tener entre 2 y 80 caracteres.';
  if (
    !/^(?:\d+)(?:\.\d{1,2})?$/.test(precioValue) ||
    !Number.isFinite(precio) ||
    precio < 0.01 ||
    precio > 99999999.99
  )
    return 'Ingresa un precio positivo con máximo dos decimales.';
  if (
    !/^\d+$/.test(stockMinimoValue) ||
    !Number.isSafeInteger(stockMinimo) ||
    stockMinimo < 0 ||
    stockMinimo > 2147483647
  )
    return 'El stock mínimo debe ser un número entero igual o mayor que cero.';

  if (photo && photo.size > 0) {
    if (photo.size > productPhotoLimit) return 'La fotografía no puede superar los 5 MB.';
    if (photo.type && !acceptedProductPhotoTypes.has(photo.type))
      return 'La fotografía debe ser JPG, PNG o WEBP.';
  }
  return '';
}

export function InventoryApp() {
  const [products, setProducts] = useState<Product[]>([]);
  const [token, setToken] = useState(() => localStorage.getItem('barbers-token') ?? '');
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'todos' | 'bajo'>('todos');
  const [dialog, setDialog] = useState<Dialog>(null);
  const [selected, setSelected] = useState<Product | null>(null);
  const [formError, setFormError] = useState('');
  const [categoryOptions, setCategoryOptions] = useState(defaultProductCategories);
  const [categoryChoice, setCategoryChoice] = useState('');
  const [newCategory, setNewCategory] = useState('');

  const refresh = async (accessToken: string) => {
    setLoading(true);
    try {
      const response = await fetch(
        apiUrl('/api/inventario/productos?incluirInactivos=true&limite=100'),
        {
          signal: AbortSignal.timeout(15000),
          headers: { Authorization: `Bearer ${accessToken}` },
        },
      );
      if (response.status === 401) {
        localStorage.removeItem('barbers-token');
        setToken('');
        setDialog('login');
        throw new Error('La sesión venció. Inicia sesión otra vez.');
      }
      if (!response.ok)
        throw new Error(
          'No se pudo cargar inventario. Verifica que el backend y la migración estén activos.',
        );
      const data = (await response.json()) as { items: Product[]; paginas?: number };
      const allProducts = [...data.items];
      for (let page = 2; page <= (data.paginas ?? 1); page += 1) {
        const pageResponse = await fetch(
          apiUrl(`/api/inventario/productos?incluirInactivos=true&limite=100&pagina=${page}`),
          {
            headers: { Authorization: `Bearer ${accessToken}` },
          },
        );
        if (!pageResponse.ok)
          throw new Error('No se pudieron cargar todas las categorías del inventario.');
        const pageData = (await pageResponse.json()) as { items: Product[] };
        allProducts.push(...pageData.items);
      }
      const categories = new Set([
        ...defaultProductCategories,
        ...allProducts.map((product) => product.categoria?.trim() ?? '').filter(Boolean),
      ]);
      setCategoryOptions([...categories].sort((left, right) => left.localeCompare(right, 'es')));
      setProducts(data.items.map((product) => ({ ...product, imagen: product.imagen ?? null })));
      setConnected(true);
      setMessage('');
    } catch (error) {
      setConnected(false);
      setMessage(
        error instanceof DOMException && error.name === 'TimeoutError'
          ? 'La API tardó demasiado en responder. Verifica que el backend siga activo e inténtalo nuevamente.'
          : error instanceof Error
            ? error.message
            : 'No se pudo conectar con la API.',
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (token) void refresh(token);
  }, []);

  const visibleProducts = useMemo(
    () =>
      products.filter((product) => {
        const matchesQuery = `${product.nombre} ${product.sku}`
          .toLowerCase()
          .includes(query.trim().toLowerCase());
        const matchesFilter = filter === 'todos' || product.stock <= product.stockMinimo;
        return matchesQuery && matchesFilter;
      }),
    [products, query, filter],
  );

  const lowStockCount = products.filter((product) => product.stock <= product.stockMinimo).length;
  const totalUnits = products.reduce((sum, product) => sum + product.stock, 0);
  const inventoryValue = products.reduce(
    (sum, product) => sum + Number(product.precio) * product.stock,
    0,
  );

  const exportProducts = () => {
    const columns = [
      'sku',
      'nombre',
      'descripcion',
      'categoria',
      'precio',
      'stock',
      'stockMinimo',
      'estado',
    ];
    const escape = (value: string | number | null | undefined) =>
      `"${String(value ?? '').replaceAll('"', '""')}"`;
    const lines = [
      columns.join(','),
      ...visibleProducts.map((product) =>
        [
          product.sku,
          product.nombre,
          product.descripcion,
          product.categoria,
          product.precio,
          product.stock,
          product.stockMinimo,
          product.activo === false ? 'inactivo' : 'activo',
        ]
          .map(escape)
          .join(','),
      ),
    ];
    const url = URL.createObjectURL(
      new Blob([`\uFEFF${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8' }),
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = 'inventario-barbers-camila.csv';
    link.click();
    URL.revokeObjectURL(url);
    setMessage(`${visibleProducts.length} productos exportados en CSV.`);
  };

  const openDialog = (kind: Exclude<Dialog, null>, product?: Product) => {
    if (!connected && kind !== 'login') {
      setMessage('Inicia sesión para registrar cambios. La vista previa es solo demostrativa.');
      setDialog('login');
      return;
    }
    setFormError('');
    setSelected(product ?? null);
    setCategoryChoice(product?.categoria ?? '');
    setNewCategory('');
    setDialog(kind);
  };

  const signIn = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setLoading(true);
    try {
      const response = await fetch(apiUrl('/api/identidad/sesiones'), {
        signal: AbortSignal.timeout(15000),
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: form.get('email'), password: form.get('password') }),
      });
      const result = (await response.json()) as { accessToken?: string; message?: string };
      if (!response.ok || !result.accessToken)
        throw new Error(
          result.message ??
            'No se pudo iniciar sesión. Revisa tus credenciales y que la API esté activa.',
        );
      localStorage.setItem('barbers-token', result.accessToken);
      setToken(result.accessToken);
      setDialog(null);
      await refresh(result.accessToken);
    } catch (error) {
      setMessage(
        error instanceof DOMException && error.name === 'TimeoutError'
          ? 'El inicio de sesión tardó demasiado. Verifica la conexión e inténtalo nuevamente.'
          : error instanceof Error
            ? error.message
            : 'No se pudo iniciar sesión.',
      );
    } finally {
      setLoading(false);
    }
  };

  const submitAction = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token || !dialog) return;
    const formElement = event.currentTarget;
    const photoInput = formElement.elements.namedItem('fotografia') as HTMLInputElement | null;
    const photo = photoInput?.files?.[0] ?? null;
    const form = new FormData(formElement);
    const isMovement = dialog === 'entrada' || dialog === 'salida';
    const isEdit = dialog === 'edit';
    if (!isMovement) {
      const validationError = validateProductForm(form, photo, isEdit ? selected?.sku : undefined);
      if (validationError) {
        setFormError(validationError);
        return;
      }
    } else {
      const quantity = Number(form.get('cantidad'));
      const reason = String(form.get('motivo') ?? '').trim();
      if (!Number.isInteger(quantity) || quantity < 1) {
        setFormError('La cantidad debe ser un número entero mayor que cero.');
        return;
      }
      if (reason.length < 3 || reason.length > 500) {
        setFormError('Escribe un motivo de entre 3 y 500 caracteres.');
        return;
      }
    }
    setFormError('');
    const path = isMovement
      ? `/api/inventario/productos/${selected?.id}/${dialog === 'entrada' ? 'entradas' : 'salidas'}`
      : isEdit
        ? `/api/inventario/productos/${selected?.id}`
        : '/api/inventario/productos';
    const payload = isMovement
      ? { cantidad: Number(form.get('cantidad')), motivo: String(form.get('motivo') ?? '').trim() }
      : {
          sku: String(form.get('sku') ?? '').trim(),
          nombre: String(form.get('nombre') ?? '').trim(),
          marca: String(form.get('marca') ?? '').trim() || null,
          descripcion: String(form.get('descripcion') ?? '').trim() || null,
          categoria:
            String(form.get('categoriaSeleccion') ?? '') === otherCategoryOption
              ? String(form.get('nuevaCategoria') ?? '').trim()
              : String(form.get('categoriaSeleccion') ?? '').trim(),
          precio: Number(form.get('precio')),
          stockMinimo: Number(form.get('stockMinimo') || 0),
          activo: form.get('activo') === 'on',
        };
    setLoading(true);
    let productSaved = false;
    try {
      const response = await fetch(apiUrl(path), {
        method: isEdit ? 'PATCH' : 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const result = (await response.json()) as { message?: string; id?: string };
      if (!response.ok) throw new Error(result.message ?? 'No se pudo guardar el cambio.');
      if (!isMovement) productSaved = true;
      const productId = selected?.id ?? result.id;
      if (!isMovement && photo && photo.size) {
        if (!productId)
          throw new Error(
            'El producto se guardó, pero la API no devolvió su identificador para cargar la fotografía.',
          );
        const upload = new FormData();
        upload.append('imagen', photo);
        const uploaded = await fetch(apiUrl(`/api/inventario/productos/${productId}/imagen`), {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          body: upload,
        });
        const photoResult = (await uploaded.json()) as { message?: string };
        if (!uploaded.ok)
          throw new Error(
            photoResult.message ?? 'El producto se guardó, pero no se pudo subir su fotografía.',
          );
      }
      setDialog(null);
      await refresh(token);
      setMessage(
        dialog === 'create'
          ? 'Producto registrado.'
          : isEdit
            ? 'Producto actualizado.'
            : 'Movimiento de stock registrado.',
      );
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'No se pudo guardar el cambio.';
      if (productSaved) {
        setDialog(null);
        await refresh(token);
        setMessage(
          `El producto quedó guardado, pero no se pudo completar la fotografía: ${errorMessage}`,
        );
      } else {
        setFormError(errorMessage);
      }
    } finally {
      setLoading(false);
    }
  };

  const signOut = () => {
    localStorage.removeItem('barbers-token');
    setToken('');
    setConnected(false);
    setProducts([]);
    setMessage('Vista previa local. Inicia sesión para ver los datos reales.');
  };

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a
          className="brand"
          href="/admin"
          aria-label="Ir al panel de administración de Barbers Camila"
        >
          <span className="brand-mark">
            B<span>.</span>
          </span>
          <span className="brand-name">
            BARBERS <b>CAMILA</b>
          </span>
        </a>
        <div className="workspace-label">ESPACIO DE TRABAJO</div>
        <div className="workspace-card">
          <span className="workspace-icon">✦</span>
          <span>
            <b>Camila Studio</b>
            <small>Local principal</small>
          </span>
          <span className="chevron">⌄</span>
        </div>
        <div className="nav-label">GESTIÓN</div>
        <nav className="side-nav">
          <a href="/agenda">
            <span>▦</span> Agenda <small>›</small>
          </a>
          <a href="/clientes">
            <span>♙</span> Clientes <small>›</small>
          </a>
          <a href="/servicios">
            <span>✂</span> Servicios <small>›</small>
          </a>
          <a className="active" href="#inventario">
            <span>▤</span> Inventario <small>›</small>
          </a>
          <a href="/opiniones">
            <span>☆</span> Opiniones y reclamos <small>›</small>
          </a>
          <a href="/ventas">
            <span>◫</span> Ventas <small>›</small>
          </a>
          <a href="/reportes">
            <span>⌁</span> Reportes <small>›</small>
          </a>
        </nav>
        <div className="sidebar-bottom">
          <div className="help-card">
            <span className="help-icon">?</span>
            <b>¿Necesitas ayuda?</b>
            <p>Estamos aquí para ayudarte a gestionar tu negocio.</p>
            <button
              onClick={() =>
                setMessage(
                  'Ayuda de inventario: usa “Nuevo producto” para ampliar el catálogo y los botones + / − de cada fila para registrar movimientos.',
                )
              }
            >
              Centro de ayuda <span>↗</span>
            </button>
          </div>
          <div className="profile">
            <div className="avatar">C</div>
            <a className="profile-details" href="/perfil">
              <b>Camila</b>
              <small>Administradora · Mi perfil</small>
            </a>
            <button
              aria-label="Abrir perfil de Camila administradora"
              title="Abrir mi perfil"
              onClick={() => {
                window.location.href = '/perfil';
              }}
            >
              •••
            </button>
          </div>
        </div>
      </aside>

      <main className="main-content" id="inventario">
        <header className="topbar">
          <div className="breadcrumb">
            Gestión <span>/</span> <b>Inventario</b>
          </div>
          <div className="top-actions">
            <button
              className="icon-button"
              aria-label="Notificaciones de stock bajo"
              title="Ver productos con stock bajo"
              onClick={() => {
                setFilter('bajo');
                setMessage(`${lowStockCount} productos están en o bajo su stock mínimo.`);
              }}
            >
              ♧<i />
            </button>
            <div className="top-divider" />
            {connected ? (
              <button className="connection-button connected" onClick={signOut}>
                <i /> API conectada <span>⌄</span>
              </button>
            ) : (
              <button className="connection-button" onClick={() => openDialog('login')}>
                <i /> Conectar API <span>↗</span>
              </button>
            )}
            <button
              className="avatar top-avatar"
              aria-label="Abrir mi perfil"
              title="Mi perfil"
              onClick={() => {
                window.location.href = '/perfil';
              }}
            >
              C
            </button>
          </div>
        </header>

        <div className="page-wrap">
          <div className="page-heading">
            <div>
              <div className="eyebrow">
                <span className="heading-icon">▤</span> OPERACIONES
              </div>
              <h1>Productos e inventario</h1>
              <p>Controla tus productos, existencias y movimientos desde un solo lugar.</p>
            </div>
            <button className="primary-button" onClick={() => openDialog('create')}>
              <span>＋</span> Nuevo producto
            </button>
          </div>

          {!connected && (
            <div className="preview-banner">
              <span className="preview-dot" />
              <div>
                <b>Conecta tu inventario</b>
                <small>
                  Inicia sesión para consultar los productos reales registrados en MySQL.
                </small>
              </div>
              <button onClick={() => openDialog('login')}>
                Conectar con mi cuenta <span>→</span>
              </button>
            </div>
          )}
          {message && !dialog && (
            <div className="notice">
              <span>ⓘ</span>
              {message}
              <button onClick={() => setMessage('')} aria-label="Cerrar aviso">
                ×
              </button>
            </div>
          )}

          <section className="metrics-grid" aria-label="Resumen del inventario">
            <article className="metric-card">
              <div className="metric-top">
                <span className="metric-icon purple">▤</span>
                <span className="metric-caption">CATÁLOGO</span>
                <span className="metric-more">•••</span>
              </div>
              <strong>{products.length}</strong>
              <div className="metric-foot">
                <span className="metric-mark purple-text">↑</span> Productos registrados
              </div>
            </article>
            <article className="metric-card">
              <div className="metric-top">
                <span className="metric-icon green">⌑</span>
                <span className="metric-caption">EXISTENCIAS</span>
                <span className="metric-more">•••</span>
              </div>
              <strong>{totalUnits}</strong>
              <div className="metric-foot">
                <span className="metric-mark green-text">↗</span> Unidades disponibles
              </div>
            </article>
            <article className="metric-card">
              <div className="metric-top">
                <span className="metric-icon amber">⚠</span>
                <span className="metric-caption">ATENCIÓN</span>
                <span className="metric-more">•••</span>
              </div>
              <strong>
                {lowStockCount}
                <em> productos</em>
              </strong>
              <div className="metric-foot">
                <span className="metric-mark amber-text">!</span> En o bajo el mínimo
              </div>
            </article>
            <article className="metric-card">
              <div className="metric-top">
                <span className="metric-icon blue">S/</span>
                <span className="metric-caption">VALOR EN STOCK</span>
                <span className="metric-more">•••</span>
              </div>
              <strong className="money-value">{currency.format(inventoryValue)}</strong>
              <div className="metric-foot">
                <span className="metric-mark blue-text">◈</span> Según precio de venta
              </div>
            </article>
          </section>

          <section className="inventory-panel">
            <div className="panel-heading">
              <div>
                <h2>Catálogo de productos</h2>
                <p>Administra tus productos y mantén tus existencias al día.</p>
              </div>
              <button className="export-button" onClick={exportProducts}>
                <span>⇩</span> Exportar CSV
              </button>
            </div>
            <div className="table-toolbar">
              <div className="tabs">
                <button
                  className={filter === 'todos' ? 'selected' : ''}
                  onClick={() => setFilter('todos')}
                >
                  Todos <span>{products.length}</span>
                </button>
                <button
                  className={filter === 'bajo' ? 'selected' : ''}
                  onClick={() => setFilter('bajo')}
                >
                  Stock bajo <span className="tab-alert">{lowStockCount}</span>
                </button>
              </div>
              <label className="search-box">
                <span>⌕</span>
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Buscar producto o SKU..."
                />
                <kbd>⌘ K</kbd>
              </label>
              <button
                className="filter-button"
                onClick={() => setFilter(filter === 'todos' ? 'bajo' : 'todos')}
              >
                ☷ <span>Filtros</span>
              </button>
            </div>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>
                      <input type="checkbox" aria-label="Seleccionar todos" />
                    </th>
                    <th>
                      PRODUCTO <span>↕</span>
                    </th>
                    <th>
                      SKU <span>↕</span>
                    </th>
                    <th>
                      PRECIO <span>↕</span>
                    </th>
                    <th>
                      STOCK DISPONIBLE <span>↕</span>
                    </th>
                    <th>ESTADO</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {visibleProducts.map((product) => {
                    const low = product.stock <= product.stockMinimo;
                    return (
                      <tr key={product.id}>
                        <td>
                          <input type="checkbox" aria-label={`Seleccionar ${product.nombre}`} />
                        </td>
                        <td>
                          <div className="product-cell">
                            <InventoryPhoto product={product} />
                            <div>
                              <b>{product.nombre}</b>
                              <small>
                                {product.marca ? `${product.marca} · ` : ''}
                                {product.descripcion || 'Descripción pendiente'}
                              </small>
                            </div>
                          </div>
                        </td>
                        <td className="sku-cell">{product.sku}</td>
                        <td className="price-cell">{currency.format(Number(product.precio))}</td>
                        <td>
                          <div className="stock-cell">
                            <b>
                              {product.stock} <small>unid.</small>
                            </b>
                            <div className="stock-track">
                              <i
                                className={low ? 'low' : ''}
                                style={{
                                  width: `${Math.min(100, Math.max(12, product.stock * 5))}%`,
                                }}
                              />
                            </div>
                          </div>
                        </td>
                        <td>
                          <span
                            className={`status-pill ${product.activo === false ? 'low-status' : low ? 'low-status' : 'good-status'}`}
                          >
                            <i />
                            {product.activo === false
                              ? 'Inactivo'
                              : low
                                ? 'Stock bajo'
                                : 'Disponible'}
                          </span>
                        </td>
                        <td>
                          <div className="row-actions">
                            <button
                              title="Editar producto"
                              aria-label={`Editar ${product.nombre}`}
                              onClick={() => openDialog('edit', product)}
                            >
                              ✎
                            </button>
                            <button
                              title="Registrar entrada de stock"
                              aria-label={`Registrar entrada de stock de ${product.nombre}`}
                              onClick={() => openDialog('entrada', product)}
                            >
                              ＋
                            </button>
                            <button
                              title="Registrar salida de stock"
                              aria-label={`Registrar salida de stock de ${product.nombre}`}
                              onClick={() => openDialog('salida', product)}
                            >
                              −
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {visibleProducts.length === 0 && (
              <div className="empty-state">
                <span>⌕</span>
                <b>No encontramos productos</b>
                <p>Prueba con otro nombre o cambia el filtro.</p>
              </div>
            )}
            <footer className="table-footer">
              <span>
                Mostrando{' '}
                <b>
                  {visibleProducts.length ? 1 : 0}–{visibleProducts.length}
                </b>{' '}
                de <b>{visibleProducts.length}</b> productos
              </span>
              <div>
                <button disabled>← Anterior</button>
                <button className="page-number">1</button>
                <button disabled>Siguiente →</button>
              </div>
            </footer>
          </section>
          <div className="page-footnote">
            <span>✦</span> Mantener actualizado tu inventario te ayuda a brindar siempre la mejor
            experiencia.
          </div>
        </div>
      </main>

      {dialog && (
        <div
          className="modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setDialog(null);
          }}
        >
          <section className="modal" role="dialog" aria-modal="true">
            <button className="modal-close" onClick={() => setDialog(null)} aria-label="Cerrar">
              ×
            </button>
            {dialog === 'login' ? (
              <>
                <div className="modal-icon">↗</div>
                <div className="modal-kicker">CONECTA TU CUENTA</div>
                <h2>Inicia sesión</h2>
                <p>Conéctate para consultar el inventario real y registrar movimientos.</p>
                <form onSubmit={signIn}>
                  {message && <p role="alert">{message}</p>}
                  <label>
                    Correo electrónico
                    <input name="email" type="email" placeholder="tu@barberscamila.com" required />
                  </label>
                  <label>
                    Contraseña
                    <input name="password" type="password" placeholder="Tu contraseña" required />
                  </label>
                  <button className="primary-button full-button" disabled={loading}>
                    {loading ? 'Conectando…' : 'Iniciar sesión'} <span>→</span>
                  </button>
                </form>
                <small className="modal-hint">La API debe estar activa en localhost:3000.</small>
              </>
            ) : dialog === 'entrada' || dialog === 'salida' ? (
              <>
                <div className="modal-icon">{dialog === 'entrada' ? '↙' : '↗'}</div>
                <div className="modal-kicker">INVENTARIO</div>
                <h2>{dialog === 'entrada' ? 'Registrar entrada' : 'Registrar salida'}</h2>
                <p>
                  {selected?.nombre} · Stock actual: {selected?.stock} unidades
                </p>
                <form onSubmit={submitAction}>
                  <label>
                    Cantidad
                    <input
                      name="cantidad"
                      type="number"
                      min="1"
                      max={dialog === 'salida' ? selected?.stock : undefined}
                      placeholder="0"
                      required
                    />
                  </label>
                  <label>
                    Motivo
                    <input
                      name="motivo"
                      placeholder={
                        dialog === 'entrada'
                          ? 'Compra a proveedor'
                          : 'Producto dañado, uso interno…'
                      }
                      required
                      minLength={3}
                      maxLength={500}
                    />
                  </label>
                  <button className="primary-button full-button" disabled={loading}>
                    {loading ? 'Guardando…' : 'Guardar'} <span>→</span>
                  </button>
                </form>
              </>
            ) : (
              <>
                <div className="modal-icon">{dialog === 'edit' ? '✎' : '＋'}</div>
                <div className="modal-kicker">INVENTARIO</div>
                <h2>{dialog === 'edit' ? 'Editar producto' : 'Nuevo producto'}</h2>
                <p>
                  {dialog === 'edit'
                    ? 'Actualiza los datos y el estado. Ajusta existencias con entradas y salidas para conservar su historial.'
                    : 'Registra los datos reales del producto. El stock comienza en cero; luego registra la entrada inicial.'}
                </p>
                <form className="inventory-product-form" onSubmit={submitAction}>
                  <div className="inventory-product-fields" onChange={() => setFormError('')}>
                    <label>
                      SKU
                      <input
                        name="sku"
                        placeholder="SKU interno del producto"
                        defaultValue={dialog === 'edit' ? selected?.sku : ''}
                        required
                        maxLength={60}
                      />
                      <small>
                        Usa el SKU real del producto. Los códigos DEMO- se reservan para datos de
                        prueba y no se publican en la tienda.
                      </small>
                    </label>
                    <label>
                      Nombre del producto
                      <input
                        name="nombre"
                        placeholder="Nombre del producto"
                        defaultValue={dialog === 'edit' ? selected?.nombre : ''}
                        required
                        minLength={2}
                        maxLength={120}
                      />
                    </label>
                    <label>
                      Marca
                      <input
                        name="marca"
                        list="barbers-product-brands"
                        placeholder="Selecciona o escribe una marca"
                        maxLength={120}
                        defaultValue={dialog === 'edit' ? (selected?.marca ?? '') : ''}
                      />
                      <datalist id="barbers-product-brands">
                        <option value="Ésika" />
                        <option value="L'Bel" />
                        <option value="Cyzone" />
                      </datalist>
                    </label>
                    <label>
                      Descripción <small>(opcional)</small>
                      <input
                        name="descripcion"
                        placeholder="Detalle breve del producto"
                        defaultValue={dialog === 'edit' ? (selected?.descripcion ?? '') : ''}
                        maxLength={1000}
                      />
                    </label>
                    <label>
                      Categoría
                      <select
                        name="categoriaSeleccion"
                        value={categoryChoice}
                        onChange={(event) => {
                          setCategoryChoice(event.target.value);
                          setFormError('');
                        }}
                        required
                      >
                        <option value="">Selecciona una categoría</option>
                        {categoryOptions.map((category) => (
                          <option key={category} value={category}>
                            {category}
                          </option>
                        ))}
                        <option value={otherCategoryOption}>OTROS</option>
                      </select>
                    </label>
                    {categoryChoice === otherCategoryOption && (
                      <label>
                        Escribe la nueva categoría
                        <input
                          name="nuevaCategoria"
                          value={newCategory}
                          onChange={(event) => {
                            setNewCategory(event.target.value);
                            setFormError('');
                          }}
                          placeholder="Nombre de la categoría"
                          required
                          minLength={2}
                          maxLength={80}
                        />
                      </label>
                    )}
                    <div className="form-row">
                      <label>
                        Precio (S/)
                        <input
                          name="precio"
                          type="number"
                          step="0.01"
                          min="0.01"
                          defaultValue={dialog === 'edit' ? selected?.precio : ''}
                          required
                        />
                      </label>
                      <label>
                        Stock mínimo
                        <input
                          name="stockMinimo"
                          type="number"
                          min="0"
                          defaultValue={dialog === 'edit' ? selected?.stockMinimo : 0}
                        />
                      </label>
                    </div>
                    <label>
                      Fotografía
                      <input
                        name="fotografia"
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                      />
                      <small>
                        JPG, PNG o WEBP, hasta 5 MB. La tienda mostrará una fotografía ilustrativa
                        hasta que subas la fotografía real.
                      </small>
                    </label>
                    <label className="inventory-active-check">
                      <input
                        type="checkbox"
                        name="activo"
                        defaultChecked={dialog === 'create' || selected?.activo !== false}
                      />{' '}
                      Producto activo y visible en la tienda
                    </label>
                  </div>
                  <div className="inventory-product-form-actions">
                    {formError && (
                      <p className="inventory-form-error" role="alert">
                        {formError}
                      </p>
                    )}
                    <button className="primary-button full-button" disabled={loading}>
                      {loading
                        ? 'Guardando…'
                        : dialog === 'edit'
                          ? 'Guardar cambios'
                          : 'Guardar producto'}{' '}
                      <span>→</span>
                    </button>
                  </div>
                </form>
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
