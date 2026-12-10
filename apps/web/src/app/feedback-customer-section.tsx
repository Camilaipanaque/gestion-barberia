import { FormEvent, useCallback, useEffect, useState } from 'react';
import { apiUrl } from './api-url';
import './feedback.css';

type Account = { role: string };
type FeedbackItem = {
  id: string;
  tipo: string;
  calificacion: number | null;
  asunto: string | null;
  mensaje: string;
  estado: string;
  respuesta: string | null;
  creadoEn: string;
};
type PublicOpinion = {
  id: string;
  nombrePublico: string;
  calificacion: number | null;
  mensaje: string;
  creadoEn: string;
};
const labels: Record<string, string> = {
  pending_approval: 'Pendiente de aprobación',
  approved: 'Publicada',
  rejected: 'No publicada',
  received: 'Recibida',
  in_review: 'En revisión',
  resolved: 'Resuelta',
};

export function FeedbackCustomerSection({
  token,
  account,
  onSignIn,
}: {
  token: string;
  account: Account | null;
  onSignIn: () => void;
}) {
  const [items, setItems] = useState<FeedbackItem[]>([]);
  const [opinions, setOpinions] = useState<PublicOpinion[]>([]);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [type, setType] = useState('opinion');
  const [reload, setReload] = useState(0);
  const request = useCallback(
    async <T,>(url: string, init: RequestInit = {}) => {
      const response = await fetch(apiUrl(url), {
        ...init,
        headers: {
          ...(init.headers ?? {}),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(
          Array.isArray(body.message)
            ? body.message.join(' ')
            : (body.message ?? 'No se pudo completar la solicitud.'),
        );
      return body as T;
    },
    [token],
  );

  useEffect(() => {
    void fetch(apiUrl('/api/feedback/publicadas'))
      .then((response) => (response.ok ? response.json() : []))
      .then((result: PublicOpinion[]) => {
        if (result.length) setOpinions(result);
      })
      .catch(() => undefined);
  }, []);
  useEffect(() => {
    if (!token || account?.role !== 'cliente') {
      setItems([]);
      return;
    }
    let active = true;
    void request<FeedbackItem[]>('/api/feedback/mias')
      .then((result) => {
        if (active) setItems(result);
      })
      .catch((e) => {
        if (active) setError(e instanceof Error ? e.message : 'No se pudo cargar el seguimiento.');
      });
    return () => {
      active = false;
    };
  }, [token, account?.role, reload, request]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token || account?.role !== 'cliente') {
      onSignIn();
      return;
    }
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const payload = {
      tipo: String(form.get('tipo')),
      mensaje: String(form.get('mensaje')).trim(),
      ...(type === 'opinion'
        ? { calificacion: Number(form.get('calificacion')) }
        : { asunto: String(form.get('asunto')).trim() }),
    };
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await request('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      setMessage(
        type === 'opinion'
          ? 'Opinión guardada. Se publicará solo después de la aprobación administrativa.'
          : 'Mensaje guardado. Solo la administración puede consultarlo y responderlo.',
      );
      formElement.reset();
      setType('opinion');
      setReload((value) => value + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar el mensaje.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section id="opiniones" className="feedback-customer-section">
      <div className="feedback-customer-heading">
        <small>TE ESCUCHAMOS</small>
        <h2>Opiniones, sugerencias y reclamos</h2>
        <p>Comparte tu experiencia. Tus mensajes privados solo los revisa la administración.</p>
      </div>
      {opinions.length > 0 && (
        <div className="feedback-public-list" aria-label="Opiniones aprobadas">
          {opinions.slice(0, 3).map((opinion) => (
            <article key={opinion.id}>
              <span aria-label={`${opinion.calificacion} de 5 estrellas`}>
                {'★'.repeat(opinion.calificacion ?? 0)}
                {'☆'.repeat(5 - (opinion.calificacion ?? 0))}
              </span>
              <p>{opinion.mensaje}</p>
              <small>{opinion.nombrePublico}</small>
            </article>
          ))}
        </div>
      )}
      {account?.role === 'cliente' && token ? (
        <div className="feedback-customer-grid">
          <form className="feedback-customer-form" onSubmit={submit}>
            <label>
              Tipo de mensaje
              <select name="tipo" value={type} onChange={(event) => setType(event.target.value)}>
                <option value="opinion">Opinión</option>
                <option value="suggestion">Sugerencia</option>
                <option value="complaint">Reclamo</option>
              </select>
            </label>
            {type === 'opinion' ? (
              <label>
                Calificación
                <select name="calificacion" required defaultValue="5">
                  <option value="5">★★★★★ — Excelente</option>
                  <option value="4">★★★★☆ — Muy bueno</option>
                  <option value="3">★★★☆☆ — Bueno</option>
                  <option value="2">★★☆☆☆ — Puede mejorar</option>
                  <option value="1">★☆☆☆☆ — Necesita mejorar</option>
                </select>
              </label>
            ) : (
              <label>
                Asunto
                <input name="asunto" minLength={2} maxLength={160} required />
              </label>
            )}
            <label>
              Mensaje
              <textarea
                name="mensaje"
                minLength={10}
                maxLength={3000}
                required
                placeholder="Escribe tu mensaje (10 a 3000 caracteres)"
              />
            </label>
            {error && (
              <p className="feedback-form-error" role="alert">
                {error}
              </p>
            )}
            {message && (
              <p className="feedback-form-success" role="status">
                {message}
              </p>
            )}
            <button className="customer-primary" disabled={busy}>
              {busy ? 'Guardando…' : 'Enviar mensaje'} <span>→</span>
            </button>
          </form>
          <div className="feedback-own-items">
            <h3>Mis mensajes</h3>
            {items.length ? (
              items.map((item) => (
                <article key={item.id}>
                  <details>
                    <summary>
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
                          {labels[item.estado] ?? item.estado} ·{' '}
                          {new Date(item.creadoEn).toLocaleDateString('es-PE')}
                        </small>
                      </div>
                      <span aria-hidden="true">Ver seguimiento⌄</span>
                    </summary>
                    <div className="feedback-own-detail">
                      {item.asunto && <b>Asunto: {item.asunto}</b>}
                      {item.calificacion !== null && (
                        <small>Calificación: {item.calificacion}/5</small>
                      )}
                      <p>{item.mensaje}</p>
                      {item.respuesta && (
                        <p>
                          <b>Respuesta privada de la administración:</b>
                          <br />
                          {item.respuesta}
                        </p>
                      )}
                    </div>
                  </details>
                </article>
              ))
            ) : (
              <p>Tus mensajes enviados y su seguimiento aparecerán aquí.</p>
            )}
          </div>
        </div>
      ) : (
        <div className="feedback-signin-prompt">
          <p>
            Para enviar un mensaje y consultar su seguimiento, ingresa o crea una cuenta de cliente.
          </p>
          <button className="customer-primary" onClick={onSignIn}>
            Acceder para enviar mensaje <span>→</span>
          </button>
        </div>
      )}
    </section>
  );
}
