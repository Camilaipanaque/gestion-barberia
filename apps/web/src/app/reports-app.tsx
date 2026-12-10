import { useEffect, useState } from 'react';
import { apiUrl } from './api-url';

type Metrics = {
  citasHoy: number;
  ventasHoy: { cantidad: number; total: number };
  ventasMes: { cantidad: number; total: number };
  inventario: { productos: number; unidades: number; stockBajo: number };
  clientesFrecuentes: number;
};
type FrequentClient = {
  id: string;
  nombres: string;
  apellidos: string;
  telefono: string | null;
  visitas: number;
  ultimaVisita: string;
  ventas: number;
  gastoTotal: string | number;
};
type TableReport = {
  periodo?: { desde: string; hasta: string };
  resumen?: Record<string, string | number>;
  porEstado?: Record<string, string | number>[];
  porDia?: Record<string, string | number>[];
  porMetodoPago?: Record<string, string | number>[];
  items?: Record<string, string | number>[];
};

const sampleMetrics: Metrics = {
  citasHoy: 18,
  ventasHoy: { cantidad: 14, total: 1260 },
  ventasMes: { cantidad: 286, total: 24890 },
  inventario: { productos: 42, unidades: 318, stockBajo: 4 },
  clientesFrecuentes: 36,
};
const sampleFrequent: FrequentClient[] = [
  {
    id: 'demo-1',
    nombres: 'Lucía',
    apellidos: 'Ramos Vega',
    telefono: '+51 987 654 321',
    visitas: 12,
    ultimaVisita: '2026-10-14',
    ventas: 4,
    gastoTotal: 580,
  },
  {
    id: 'demo-2',
    nombres: 'Andrés',
    apellidos: 'Paredes Soto',
    telefono: '+51 981 234 567',
    visitas: 9,
    ultimaVisita: '2026-10-12',
    ventas: 3,
    gastoTotal: 420,
  },
  {
    id: 'demo-3',
    nombres: 'Mariana',
    apellidos: 'Quispe León',
    telefono: '+51 983 456 789',
    visitas: 7,
    ultimaVisita: '2026-10-10',
    ventas: 2,
    gastoTotal: 310,
  },
  {
    id: 'demo-4',
    nombres: 'Diego',
    apellidos: 'Salazar Cruz',
    telefono: '+51 989 123 456',
    visitas: 5,
    ultimaVisita: '2026-10-08',
    ventas: 2,
    gastoTotal: 265,
  },
];
const money = new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' });
const dateValue = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

export function ReportsApp() {
  const [token, setToken] = useState(() => localStorage.getItem('barbers-token') ?? '');
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [section, setSection] = useState<'panel' | 'clientes' | 'reportes'>('panel');
  const [metrics, setMetrics] = useState(sampleMetrics);
  const [clients, setClients] = useState(sampleFrequent);
  const [reportType, setReportType] = useState('ventas');
  const [report, setReport] = useState<TableReport | null>(null);
  const [fromDate, setFromDate] = useState(() =>
    dateValue(new Date(new Date().getFullYear(), new Date().getMonth(), 1)),
  );
  const [toDate, setToDate] = useState(() => dateValue(new Date()));
  const [minimumVisits, setMinimumVisits] = useState(3);
  const [modal, setModal] = useState<'login' | 'promotion' | null>(null);
  const [targetClient, setTargetClient] = useState<FrequentClient | null>(null);
  const [message, setMessage] = useState('');

  const call = async <T,>(path: string, init: RequestInit = {}): Promise<T> => {
    const response = await fetch(apiUrl(path), {
      ...init,
      headers: { ...(init.headers ?? {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.message ?? 'La solicitud no se pudo completar.');
    return data as T;
  };

  const loadOverview = async (accessToken = token) => {
    setBusy(true);
    try {
      const headers = { Authorization: `Bearer ${accessToken}` };
      const [panelResponse, frequentResponse] = await Promise.all([
        fetch(apiUrl('/api/reportes/panel'), { headers }),
        fetch(
          apiUrl(`/api/fidelizacion/clientes-frecuentes?minVisitas=${minimumVisits}&limite=20`),
          { headers },
        ),
      ]);
      if (!panelResponse.ok || !frequentResponse.ok)
        throw new Error(
          'No se pudieron cargar los indicadores. Comprueba la API y las migraciones.',
        );
      const panel = (await panelResponse.json()) as Metrics;
      const frequent = (await frequentResponse.json()) as { items: FrequentClient[] };
      setMetrics(panel);
      setClients(frequent.items);
      setConnected(true);
      setMessage('');
    } catch (error) {
      setConnected(false);
      setMessage(error instanceof Error ? error.message : 'No se pudo conectar con la API.');
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (token) void loadOverview(token);
  }, []);

  const signIn = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    try {
      const response = await fetch(apiUrl('/api/identidad/sesiones'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: form.get('email'), password: form.get('password') }),
      });
      const result = (await response.json()) as { accessToken?: string; message?: string };
      if (!response.ok || !result.accessToken)
        throw new Error(result.message ?? 'Credenciales inválidas o API no disponible.');
      localStorage.setItem('barbers-token', result.accessToken);
      setToken(result.accessToken);
      setModal(null);
      await loadOverview(result.accessToken);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudo iniciar sesión.');
    } finally {
      setBusy(false);
    }
  };

  const loadReport = async () => {
    if (!connected) {
      setModal('login');
      return;
    }
    if (fromDate > toDate) {
      setMessage('La fecha inicial debe ser anterior a la fecha final.');
      return;
    }
    setBusy(true);
    try {
      const path =
        reportType === 'inventario'
          ? '/api/reportes/inventario'
          : `/api/reportes/${reportType}?desde=${fromDate}&hasta=${toDate}`;
      setReport(await call<TableReport>(path));
      setMessage('');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudo generar el reporte.');
    } finally {
      setBusy(false);
    }
  };

  const createPromotion = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!targetClient) return;
    const form = new FormData(event.currentTarget);
    setBusy(true);
    try {
      await call('/api/fidelizacion/promociones', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clienteId: targetClient.id,
          nombre: form.get('nombre'),
          descripcion: form.get('descripcion'),
          tipoDescuento: form.get('tipoDescuento'),
          valorDescuento: Number(form.get('valorDescuento')),
          validaDesde: form.get('validaDesde'),
          validaHasta: form.get('validaHasta'),
        }),
      });
      setModal(null);
      setMessage(`Promoción registrada para ${targetClient.nombres} ${targetClient.apellidos}.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudo guardar la promoción.');
    } finally {
      setBusy(false);
    }
  };

  const openPromotion = (client: FrequentClient) => {
    if (!connected) {
      setModal('login');
      return;
    }
    setTargetClient(client);
    setModal('promotion');
  };

  const signOut = () => {
    localStorage.removeItem('barbers-token');
    setToken('');
    setConnected(false);
    setMetrics(sampleMetrics);
    setClients(sampleFrequent);
    setReport(null);
    setMessage(
      'Vista previa con datos ilustrativos. Inicia sesión para consultar información real.',
    );
  };

  const reportSections: Array<[string, string]> =
    reportType === 'citas'
      ? [
          ['porEstado', 'Citas por estado'],
          ['porDia', 'Citas por día'],
        ]
      : reportType === 'ventas'
        ? [
            ['resumen', 'Resumen del período'],
            ['porDia', 'Ventas por día'],
            ['porMetodoPago', 'Ventas por método de pago'],
          ]
        : reportType === 'servicios-realizados'
          ? [['items', 'Servicios finalizados']]
          : [
              ['resumen', 'Resumen de inventario'],
              ['items', 'Existencias'],
            ];

  return (
    <div className="reports-shell">
      <aside className="reports-sidebar">
        <a className="reports-brand" href="/admin">
          <span>B.</span>
          <b>
            BARBERS<small>CAMILA</small>
          </b>
        </a>
        <small className="reports-sidebar-caption">ADMINISTRACIÓN</small>
        <nav>
          <button
            className={section === 'panel' ? 'active' : ''}
            onClick={() => setSection('panel')}
          >
            <span>◫</span> Panel principal
          </button>
          <button
            className={section === 'clientes' ? 'active' : ''}
            onClick={() => setSection('clientes')}
          >
            <span>♙</span> Clientes frecuentes
          </button>
          <button
            className={section === 'reportes' ? 'active' : ''}
            onClick={() => setSection('reportes')}
          >
            <span>▤</span> Reportes
          </button>
        </nav>
        <div className="reports-sidebar-links">
          <a href="/admin">
            Inventario <span>↗</span>
          </a>
          <a href="/ventas">
            Punto de venta <span>↗</span>
          </a>
        </div>
        <div className="reports-profile">
          <span>C</span>
          <div>
            <b>Camila</b>
            <small>Administradora</small>
          </div>
          <button onClick={connected ? signOut : () => setModal('login')}>
            {connected ? 'Salir' : 'Ingresar'}
          </button>
        </div>
      </aside>
      <main className="reports-main">
        <header className="reports-topbar">
          <div className="reports-breadcrumb">
            Barbers Camila <span>/</span>{' '}
            {section === 'panel'
              ? 'Panel principal'
              : section === 'clientes'
                ? 'Fidelización'
                : 'Reportes'}
          </div>
          <div className="reports-topstatus">
            <i className={connected ? 'online' : ''} />
            {connected ? 'Conectado' : 'Vista previa'}
            <button onClick={() => (connected ? signOut() : setModal('login'))}>
              {connected ? 'Cerrar sesión' : 'Conectar API'}
            </button>
          </div>
        </header>
        <div className="reports-content">
          <div className="reports-heading">
            <div>
              <small>RESUMEN DEL NEGOCIO</small>
              <h1>
                {section === 'panel'
                  ? 'Panel administrativo'
                  : section === 'clientes'
                    ? 'Clientes frecuentes'
                    : 'Reportes'}
              </h1>
              <p>
                {section === 'panel'
                  ? 'Una vista clara del movimiento de tu barbería.'
                  : section === 'clientes'
                    ? 'Reconoce a quienes vuelven y crea promociones especiales.'
                    : 'Analiza el desempeño del negocio por período.'}
              </p>
            </div>
            <button
              className="reports-refresh"
              onClick={() => (connected ? void loadOverview() : setModal('login'))}
            >
              ↻ <span>Actualizar</span>
            </button>
          </div>
          {!connected && (
            <div className="reports-preview">
              <span>✦</span>
              <div>
                <b>Vista previa con datos de ejemplo</b>
                <small>Conecta la API para ver los indicadores e historiales de tu negocio.</small>
              </div>
              <button onClick={() => setModal('login')}>Conectar mi cuenta →</button>
            </div>
          )}
          {message && (
            <div className="reports-message">
              <span>ⓘ</span>
              {message}
              <button onClick={() => setMessage('')}>×</button>
            </div>
          )}

          {section === 'panel' && (
            <>
              <div className="report-metrics">
                <article>
                  <div>
                    <span className="report-icon green">▦</span>
                    <small>CITAS DE HOY</small>
                  </div>
                  <b>{metrics.citasHoy}</b>
                  <p>Reservas programadas para hoy</p>
                </article>
                <article>
                  <div>
                    <span className="report-icon blue">S/</span>
                    <small>VENTAS DE HOY</small>
                  </div>
                  <b>{money.format(metrics.ventasHoy.total)}</b>
                  <p>{metrics.ventasHoy.cantidad} transacciones registradas</p>
                </article>
                <article>
                  <div>
                    <span className="report-icon violet">↗</span>
                    <small>VENTAS DEL MES</small>
                  </div>
                  <b>{money.format(metrics.ventasMes.total)}</b>
                  <p>{metrics.ventasMes.cantidad} ventas completadas</p>
                </article>
                <article>
                  <div>
                    <span className="report-icon amber">⚠</span>
                    <small>STOCK BAJO</small>
                  </div>
                  <b>
                    {metrics.inventario.stockBajo}
                    <em> productos</em>
                  </b>
                  <p>{metrics.inventario.productos} productos en catálogo</p>
                </article>
              </div>
              <div className="report-dashboard-grid">
                <section className="report-card sales-chart">
                  <header>
                    <div>
                      <h2>Ventas del mes</h2>
                      <p>Resumen de ingresos y actividad</p>
                    </div>
                    <span className="chart-period">Este mes ⌄</span>
                  </header>
                  <div className="chart-summary">
                    <b>{money.format(metrics.ventasMes.total)}</b>
                    <span>
                      <i /> Total cobrado
                    </span>
                  </div>
                  <div className="bar-chart" aria-label="Gráfico ilustrativo de ventas">
                    <div className="chart-y">
                      <span>S/ 1,500</span>
                      <span>S/ 1,000</span>
                      <span>S/ 500</span>
                      <span>S/ 0</span>
                    </div>
                    <div className="chart-bars">
                      {[38, 55, 47, 72, 62, 83, 58, 92, 67, 76, 52, 88].map((height, index) => (
                        <div key={index}>
                          <i style={{ height: `${height}%` }} />
                          <small>
                            {
                              ['1', '3', '5', '7', '9', '11', '13', '15', '17', '19', '21', '23'][
                                index
                              ]
                            }
                          </small>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="chart-foot">
                    <span>
                      <i /> Ventas cobradas
                    </span>
                    <small>Vista ilustrativa del mes actual</small>
                  </div>
                </section>
                <section className="report-card frequent-summary">
                  <header>
                    <div>
                      <h2>Clientes frecuentes</h2>
                      <p>Visitas finalizadas · últimos 90 días</p>
                    </div>
                    <button onClick={() => setSection('clientes')}>Ver lista →</button>
                  </header>
                  <div className="frequent-total">
                    <b>{metrics.clientesFrecuentes}</b>
                    <span>clientes con 3 o más visitas</span>
                  </div>
                  {clients.slice(0, 3).map((client, index) => (
                    <div className="mini-client" key={client.id}>
                      <span className={`client-initial initial-${index}`}>{client.nombres[0]}</span>
                      <div>
                        <b>
                          {client.nombres} {client.apellidos}
                        </b>
                        <small>{client.visitas} visitas</small>
                      </div>
                      <strong>{money.format(Number(client.gastoTotal))}</strong>
                    </div>
                  ))}
                </section>
              </div>
              <div className="report-bottom-grid">
                <section className="report-card">
                  <header>
                    <div>
                      <h2>Resumen de inventario</h2>
                      <p>Existencias en el local</p>
                    </div>
                    <a href="/admin">Ver inventario →</a>
                  </header>
                  <div className="inventory-summary">
                    <div>
                      <b>{metrics.inventario.productos}</b>
                      <small>Productos</small>
                    </div>
                    <div>
                      <b>{metrics.inventario.unidades}</b>
                      <small>Unidades</small>
                    </div>
                    <div>
                      <b className="warning-number">{metrics.inventario.stockBajo}</b>
                      <small>Stock bajo</small>
                    </div>
                  </div>
                </section>
                <section className="report-card quick-report">
                  <header>
                    <div>
                      <h2>Reportes rápidos</h2>
                      <p>Consulta un área en detalle</p>
                    </div>
                  </header>
                  <div className="quick-links">
                    <button
                      onClick={() => {
                        setReportType('citas');
                        setSection('reportes');
                      }}
                    >
                      Reporte de citas <span>→</span>
                    </button>
                    <button
                      onClick={() => {
                        setReportType('ventas');
                        setSection('reportes');
                      }}
                    >
                      Ventas por período <span>→</span>
                    </button>
                    <button
                      onClick={() => {
                        setReportType('servicios-realizados');
                        setSection('reportes');
                      }}
                    >
                      Servicios realizados <span>→</span>
                    </button>
                  </div>
                </section>
              </div>
            </>
          )}

          {section === 'clientes' && (
            <section className="report-card frequent-page">
              <header>
                <div>
                  <h2>Frecuencia de visitas</h2>
                  <p>Clientes con citas finalizadas dentro del período.</p>
                </div>
                <div className="min-visits">
                  <label>
                    Mínimo de visitas
                    <select
                      value={minimumVisits}
                      onChange={(event) => setMinimumVisits(Number(event.target.value))}
                    >
                      <option value={2}>2 visitas</option>
                      <option value={3}>3 visitas</option>
                      <option value={5}>5 visitas</option>
                      <option value={10}>10 visitas</option>
                    </select>
                  </label>
                  <button onClick={() => (connected ? void loadOverview() : setModal('login'))}>
                    Aplicar
                  </button>
                </div>
              </header>
              <div className="report-table-wrap">
                <table className="frequent-table">
                  <thead>
                    <tr>
                      <th>CLIENTE</th>
                      <th>VISITAS</th>
                      <th>ÚLTIMA VISITA</th>
                      <th>COMPRAS</th>
                      <th>GASTO REGISTRADO</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {clients.map((client, index) => (
                      <tr key={client.id}>
                        <td>
                          <div className="frequent-person">
                            <span className={`client-initial initial-${index % 4}`}>
                              {client.nombres[0]}
                            </span>
                            <div>
                              <b>
                                {client.nombres} {client.apellidos}
                              </b>
                              <small>{client.telefono || 'Sin teléfono registrado'}</small>
                            </div>
                          </div>
                        </td>
                        <td>
                          <span className="visit-badge">{client.visitas} visitas</span>
                        </td>
                        <td>
                          {client.ultimaVisita
                            ? new Date(client.ultimaVisita).toLocaleDateString('es-PE')
                            : '—'}
                        </td>
                        <td>{client.ventas}</td>
                        <td>
                          <b>{money.format(Number(client.gastoTotal))}</b>
                        </td>
                        <td>
                          <button
                            className="promotion-action"
                            onClick={() => openPromotion(client)}
                          >
                            ＋ Promoción
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {clients.length === 0 && (
                <div className="report-empty">
                  No hay clientes que cumplan el mínimo de visitas seleccionado.
                </div>
              )}
              <footer className="report-table-footer">
                Mostrando {clients.length} clientes{' '}
                <span>El conteo utiliza citas finalizadas en el período consultado.</span>
              </footer>
            </section>
          )}

          {section === 'reportes' && (
            <section className="report-card reports-detail">
              <div className="report-filters">
                <label>
                  Tipo de reporte
                  <select
                    value={reportType}
                    onChange={(event) => {
                      setReportType(event.target.value);
                      setReport(null);
                    }}
                  >
                    <option value="ventas">Ventas por período</option>
                    <option value="citas">Citas</option>
                    <option value="servicios-realizados">Servicios realizados</option>
                    <option value="inventario">Inventario</option>
                  </select>
                </label>
                {reportType !== 'inventario' && (
                  <>
                    <label>
                      Desde
                      <input
                        type="date"
                        value={fromDate}
                        onChange={(event) => setFromDate(event.target.value)}
                      />
                    </label>
                    <label>
                      Hasta
                      <input
                        type="date"
                        value={toDate}
                        onChange={(event) => setToDate(event.target.value)}
                      />
                    </label>
                  </>
                )}
                <button className="report-run" onClick={() => void loadReport()} disabled={busy}>
                  {busy ? 'Generando…' : 'Generar reporte →'}
                </button>
              </div>
              {report ? (
                <div className="report-results">
                  {report.periodo && (
                    <p className="period-label">
                      Período: {report.periodo.desde} — {report.periodo.hasta}
                    </p>
                  )}
                  {reportSections.map(([key, title]) => {
                    const value = report[key as keyof TableReport];
                    const rows = Array.isArray(value)
                      ? value
                      : value && typeof value === 'object'
                        ? [value]
                        : [];
                    return (
                      <section className="result-table" key={key}>
                        <h2>{title}</h2>
                        {rows.length ? (
                          <div className="report-table-wrap">
                            <table>
                              <thead>
                                <tr>
                                  {Object.keys(rows[0] ?? {}).map((column) => (
                                    <th key={column}>
                                      {column
                                        .replace(/[A-Z]/g, (letter) => ` ${letter}`)
                                        .toUpperCase()}
                                    </th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody>
                                {rows.map((row, index) => (
                                  <tr key={index}>
                                    {Object.entries(row).map(([column, cell]) => (
                                      <td key={column}>
                                        {column.toLowerCase().includes('total') ||
                                        column.toLowerCase().includes('ingreso') ||
                                        column.toLowerCase().includes('gasto')
                                          ? money.format(Number(cell))
                                          : String(cell ?? '—')}
                                      </td>
                                    ))}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        ) : (
                          <p className="report-empty">No hay datos para este período.</p>
                        )}
                      </section>
                    );
                  })}
                </div>
              ) : (
                <div className="report-empty report-empty-large">
                  <span>▤</span>
                  <b>Elige un período y genera un reporte</b>
                  <p>Los resultados se calculan a partir de los datos guardados en la API.</p>
                </div>
              )}
            </section>
          )}
        </div>
      </main>

      {modal === 'login' && (
        <div
          className="reports-modal-bg"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setModal(null);
          }}
        >
          <section className="reports-modal">
            <button className="reports-modal-close" onClick={() => setModal(null)}>
              ×
            </button>
            <span className="reports-modal-mark">B.</span>
            <small>BARBERS CAMILA</small>
            <h2>Conectar con tu cuenta</h2>
            <p>Inicia sesión para cargar tus datos reales y gestionar promociones.</p>
            <form onSubmit={signIn}>
              <label>
                Correo electrónico
                <input name="email" type="email" required placeholder="tu@barberscamila.com" />
              </label>
              <label>
                Contraseña
                <input name="password" type="password" required />
              </label>
              <button className="report-run" disabled={busy}>
                {busy ? 'Conectando…' : 'Iniciar sesión →'}
              </button>
            </form>
            <small className="reports-hint">La API debe estar activa en localhost:3000.</small>
          </section>
        </div>
      )}
      {modal === 'promotion' && targetClient && (
        <div
          className="reports-modal-bg"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setModal(null);
          }}
        >
          <section className="reports-modal">
            <button className="reports-modal-close" onClick={() => setModal(null)}>
              ×
            </button>
            <span className="reports-modal-mark">✦</span>
            <small>FIDELIZACIÓN</small>
            <h2>Nueva promoción</h2>
            <p>
              Promoción para {targetClient.nombres} {targetClient.apellidos}.
            </p>
            <form onSubmit={createPromotion}>
              <label>
                Nombre
                <input
                  name="nombre"
                  required
                  minLength={2}
                  maxLength={120}
                  placeholder="Beneficio especial"
                />
              </label>
              <label>
                Descripción
                <input name="descripcion" maxLength={1000} placeholder="Detalle de la promoción" />
              </label>
              <div className="promotion-form-row">
                <label>
                  Tipo
                  <select name="tipoDescuento">
                    <option value="porcentaje">Porcentaje</option>
                    <option value="monto_fijo">Monto fijo (S/)</option>
                  </select>
                </label>
                <label>
                  Descuento
                  <input
                    name="valorDescuento"
                    type="number"
                    min="0.01"
                    step="0.01"
                    max="100"
                    required
                  />
                </label>
              </div>
              <div className="promotion-form-row">
                <label>
                  Válida desde
                  <input name="validaDesde" type="date" required />
                </label>
                <label>
                  Válida hasta
                  <input name="validaHasta" type="date" required />
                </label>
              </div>
              <button className="report-run" disabled={busy}>
                {busy ? 'Guardando…' : 'Registrar promoción →'}
              </button>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
