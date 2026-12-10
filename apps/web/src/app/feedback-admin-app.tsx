import { FormEvent, useCallback, useEffect, useState } from 'react';
import { apiUrl } from './api-url';
import './feedback.css';
import './feedback-survey.css';

type Feedback = {
  id: string;
  tipo: string;
  estado: string;
  asunto: string | null;
  mensaje: string;
  calificacion: number | null;
  respuesta: string | null;
  creadoEn: string;
  cliente: { id: string; nombre: string } | null;
};
type Summary = {
  pendientes: number;
  opinionesPendientes: number;
  reclamosPendientes: number;
  sugerenciasPendientes: number;
  encuestaSatisfaccion: {
    respuestas: number;
    promedio: number;
    distribucion: Record<1 | 2 | 3 | 4 | 5, number>;
  };
};
const statusLabels: Record<string, string> = {
  pending_approval: 'Pendiente de aprobación',
  approved: 'Aprobada',
  rejected: 'Rechazada',
  received: 'Recibido',
  in_review: 'En revisión',
  resolved: 'Resuelto',
};

export function FeedbackAdminApp() {
  const [token, setToken] = useState(() => localStorage.getItem('barbers-token') ?? '');
  const [admin, setAdmin] = useState(false);
  const [login, setLogin] = useState(!token);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [items, setItems] = useState<Feedback[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [type, setType] = useState('');
  const [status, setStatus] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const api = useCallback(
    async <T,>(path: string, init: RequestInit = {}, accessToken = token): Promise<T> => {
      const response = await fetch(apiUrl(path), {
        ...init,
        headers: {
          ...(init.headers ?? {}),
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(
          Array.isArray(body.message)
            ? body.message.join(' ')
            : (body.message ?? 'No se pudo completar la operación.'),
        );
      return body as T;
    },
    [token],
  );
  const load = useCallback(async () => {
    if (!token) return;
    setBusy(true);
    setError('');
    try {
      const profile = await api<{ role: string }>('/api/identidad/perfil');
      if (profile.role !== 'admin') {
        setAdmin(false);
        setItems([]);
        setError('Solo la cuenta administradora puede gestionar estos mensajes.');
        return;
      }
      setAdmin(true);
      const query = new URLSearchParams();
      if (type) query.set('tipo', type);
      if (status) query.set('estado', status);
      if (from) query.set('desde', from);
      if (to) query.set('hasta', to);
      const [rows, counts] = await Promise.all([
        api<Feedback[]>(`/api/feedback/admin${query.size ? `?${query}` : ''}`),
        api<Summary>('/api/feedback/admin/resumen'),
      ]);
      setItems(rows);
      setSummary(counts);
    } catch (e) {
      setItems([]);
      setSummary(null);
      setError(e instanceof Error ? e.message : 'No se pudo cargar la bandeja.');
    } finally {
      setBusy(false);
    }
  }, [api, from, status, to, token, type]);
  useEffect(() => {
    if (token) void load();
  }, [token, type, status, from, to]);

  const loginSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      const session = await api<{ accessToken: string }>(
        '/api/identidad/sesiones',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: form.get('email'), password: form.get('password') }),
        },
        '',
      );
      localStorage.setItem('barbers-token', session.accessToken);
      setToken(session.accessToken);
      setLogin(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo iniciar sesión.');
    } finally {
      setBusy(false);
    }
  };
  const action = async (url: string, body: unknown, success: string) => {
    setBusy(true);
    setError('');
    try {
      await api(url, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : success);
    } finally {
      setBusy(false);
    }
  };
  const respond = async (event: FormEvent<HTMLFormElement>, id: string) => {
    event.preventDefault();
    const value = drafts[id]?.trim();
    if (!value) return;
    setBusy(true);
    setError('');
    try {
      await api(`/api/feedback/admin/${id}/respuesta`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ respuesta: value }),
      });
      setDrafts((current) => ({ ...current, [id]: '' }));
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo enviar la respuesta.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modules-shell">
      <aside className="modules-side">
        <a className="modules-brand" href="/admin">
          <b>B.</b> BARBERS CAMILA
        </a>
        <small>GESTIÓN DEL NEGOCIO</small>
        <nav>
          <a href="/agenda">
            Agenda<span>›</span>
          </a>
          <a href="/clientes">
            Clientes<span>›</span>
          </a>
          <a href="/servicios">
            Servicios<span>›</span>
          </a>
          <a href="/profesionales">
            Profesionales<span>›</span>
          </a>
          <a className="selected" href="/opiniones">
            Opiniones y reclamos
            {summary && summary.pendientes > 0 && (
              <span className="modules-feedback-count">{summary.pendientes}</span>
            )}
          </a>
          <a href="/usuarios">
            Usuarios y seguridad<span>›</span>
          </a>
        </nav>
        <footer>
          Administración
          <button
            onClick={() => {
              localStorage.removeItem('barbers-token');
              setToken('');
              setAdmin(false);
              setLogin(true);
            }}
          >
            Cerrar sesión
          </button>
        </footer>
      </aside>
      <main className="modules-main">
        <header>
          <span>
            Barbers Camila <b>/</b> Opiniones y reclamos
          </span>
          <button onClick={() => void load()} disabled={busy || !token}>
            ↻ Actualizar
          </button>
        </header>
        <section className="modules-content">
          <div className="modules-title">
            <div>
              <small>ADMINISTRACIÓN PRIVADA</small>
              <h1>Opiniones y reclamos</h1>
              <p>Modera opiniones y da seguimiento privado a sugerencias y reclamos.</p>
            </div>
          </div>
          {!token && (
            <div className="modules-preview">
              <b>Inicia sesión como administradora para abrir esta bandeja.</b>
              <button onClick={() => setLogin(true)}>Iniciar sesión →</button>
            </div>
          )}
          {token && !admin && error && (
            <p className="feedback-admin-error" role="alert">
              {error}
            </p>
          )}
          {admin && (
            <div className="feedback-admin-content">
              {summary && (
                <>
                  <div className="feedback-admin-summary">
                    <span>{summary.pendientes} pendientes</span>
                    <span>{summary.opinionesPendientes} opiniones por aprobar</span>
                    <span>{summary.sugerenciasPendientes} sugerencias abiertas</span>
                    <span>{summary.reclamosPendientes} reclamos sin resolver</span>
                  </div>
                  <section
                    className="feedback-survey-summary"
                    aria-labelledby="feedback-survey-title"
                  >
                    <div className="feedback-survey-heading">
                      <small>ENCUESTA DE SATISFACCIÓN</small>
                      <h2 id="feedback-survey-title">Resultados de opiniones</h2>
                    </div>
                    <div className="feedback-survey-metrics">
                      <article>
                        <small>Respuestas calificadas</small>
                        <b>{summary.encuestaSatisfaccion.respuestas}</b>
                      </article>
                      <article>
                        <small>Promedio de satisfacción</small>
                        <b>{summary.encuestaSatisfaccion.promedio.toFixed(2)} / 5</b>
                      </article>
                    </div>
                    <div
                      className="feedback-survey-distribution"
                      aria-label="Distribución de calificaciones"
                    >
                      <h3>Calificaciones</h3>
                      {([1, 2, 3, 4, 5] as const).map((stars) => (
                        <div className="feedback-survey-row" key={stars}>
                          <span>
                            {stars} {stars === 1 ? 'estrella' : 'estrellas'}
                          </span>
                          <progress
                            max={Math.max(summary.encuestaSatisfaccion.respuestas, 1)}
                            value={summary.encuestaSatisfaccion.distribucion[stars]}
                            aria-label={`${summary.encuestaSatisfaccion.distribucion[stars]} respuestas con ${stars} estrellas`}
                          />
                          <b>{summary.encuestaSatisfaccion.distribucion[stars]}</b>
                        </div>
                      ))}
                    </div>
                  </section>
                </>
              )}
              <div className="feedback-admin-filters">
                <label>
                  Tipo
                  <select value={type} onChange={(e) => setType(e.target.value)}>
                    <option value="">Todos</option>
                    <option value="opinion">Opiniones</option>
                    <option value="suggestion">Sugerencias</option>
                    <option value="complaint">Reclamos</option>
                  </select>
                </label>
                <label>
                  Estado
                  <select value={status} onChange={(e) => setStatus(e.target.value)}>
                    <option value="">Todos</option>
                    {Object.entries(statusLabels).map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Desde
                  <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
                </label>
                <label>
                  Hasta
                  <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
                </label>
              </div>
              {error && (
                <p className="feedback-admin-error" role="alert">
                  {error}
                </p>
              )}
              {busy && <p role="status">Actualizando bandeja…</p>}
              <div className="feedback-admin-list">
                {items.map((item) => (
                  <details className="feedback-admin-card" key={item.id}>
                    <summary className="feedback-admin-open">
                      <div>
                        <b>
                          {item.tipo === 'opinion'
                            ? 'Opinión'
                            : item.tipo === 'complaint'
                              ? 'Reclamo'
                              : 'Sugerencia'}
                          {item.calificacion ? ` · ${'★'.repeat(item.calificacion)}` : ''}
                        </b>
                        <small>
                          {item.cliente?.nombre ?? 'Cliente'} ·{' '}
                          {new Date(item.creadoEn).toLocaleString('es-PE')}
                        </small>
                      </div>
                      <span className="feedback-admin-open-meta">
                        <time>{statusLabels[item.estado] ?? item.estado}</time>
                        <span className="feedback-admin-chevron" aria-hidden="true">
                          ⌄
                        </span>
                      </span>
                    </summary>
                    {item.asunto && <b>Asunto: {item.asunto}</b>}
                    {item.calificacion !== null && (
                      <small className="feedback-admin-rating">
                        Calificación: {item.calificacion}/5
                      </small>
                    )}
                    <p>{item.mensaje}</p>
                    {item.respuesta && (
                      <blockquote>Respuesta privada guardada: {item.respuesta}</blockquote>
                    )}
                    {item.tipo === 'opinion' && item.estado === 'pending_approval' && (
                      <div className="feedback-admin-actions">
                        <button
                          disabled={busy}
                          onClick={() =>
                            void action(
                              `/api/feedback/admin/${item.id}/moderacion`,
                              { decision: 'approved' },
                              'No se pudo aprobar.',
                            )
                          }
                        >
                          Aprobar y publicar
                        </button>
                        <button
                          className="feedback-danger"
                          disabled={busy}
                          onClick={() => {
                            if (window.confirm('¿Rechazar esta opinión? No se publicará.'))
                              void action(
                                `/api/feedback/admin/${item.id}/moderacion`,
                                { decision: 'rejected' },
                                'No se pudo rechazar.',
                              );
                          }}
                        >
                          Rechazar
                        </button>
                      </div>
                    )}
                    {item.tipo !== 'opinion' && (
                      <>
                        <label>
                          Estado de seguimiento
                          <select
                            value={item.estado}
                            onChange={(e) =>
                              void action(
                                `/api/feedback/admin/${item.id}/estado`,
                                { estado: e.target.value },
                                'No se pudo actualizar el estado.',
                              )
                            }
                            disabled={busy}
                          >
                            <option value="received">Recibido</option>
                            <option value="in_review">En revisión</option>
                            <option value="resolved">Resuelto</option>
                          </select>
                        </label>
                        <form onSubmit={(e) => void respond(e, item.id)}>
                          <label>
                            Respuesta privada
                            <textarea
                              value={drafts[item.id] ?? ''}
                              maxLength={3000}
                              minLength={2}
                              onChange={(e) =>
                                setDrafts((current) => ({ ...current, [item.id]: e.target.value }))
                              }
                              placeholder="Escribe una respuesta privada"
                            />
                          </label>
                          <div className="feedback-admin-actions">
                            <button disabled={busy || (drafts[item.id] ?? '').trim().length < 2}>
                              Guardar respuesta
                            </button>
                          </div>
                        </form>
                      </>
                    )}
                  </details>
                ))}
                {!items.length && !busy && !error && (
                  <div className="feedback-admin-empty">No hay mensajes para estos filtros.</div>
                )}
              </div>
            </div>
          )}
        </section>
      </main>
      {login && (
        <div className="modules-backdrop">
          <form className="modules-form" onSubmit={loginSubmit}>
            <small>BARBERS CAMILA</small>
            <h2>Acceso administrativo</h2>
            <p>Esta bandeja solo está disponible para la administradora.</p>
            {error && (
              <p className="feedback-admin-error" role="alert">
                {error}
              </p>
            )}
            <label>
              Correo electrónico
              <input name="email" type="email" required autoComplete="username" />
            </label>
            <label>
              Contraseña
              <input name="password" type="password" required autoComplete="current-password" />
            </label>
            <button className="modules-primary" disabled={busy}>
              {busy ? 'Conectando…' : 'Iniciar sesión'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
