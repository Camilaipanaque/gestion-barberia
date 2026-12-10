import { FormEvent, KeyboardEvent, useEffect, useRef, useState } from 'react';
import { apiUrl } from '../../app/api-url';
import './assistant-chat.css';

type Message = { role: 'user' | 'assistant'; text: string };

const welcome =
  '¡Hola! Soy el Asistente Barbers Shop Camila. Puedo orientarte sobre servicios, precios, profesionales, horarios y productos. Para un turno específico, revisa la disponibilidad en Reservar.';
const quickQuestions = ['Servicios y precios', 'Horarios de atención', 'Productos disponibles'];

export function AssistantChat() {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState<Message[]>([{ role: 'assistant', text: welcome }]);
  const logRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [messages, busy]);

  const ask = async (raw: string) => {
    const message = raw.trim();
    if (!message || busy) return;
    setDraft('');
    setMessages((current) => [...current, { role: 'user', text: message }]);
    setBusy(true);
    try {
      // Each request is stateless: previous chat text is never sent to the API.
      const response = await fetch(apiUrl('/api/asistente/chat'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mensaje: message }),
        signal: AbortSignal.timeout(20_000),
      });
      const result = (await response.json().catch(() => null)) as {
        respuesta?: string;
        message?: string | string[];
      } | null;
      if (!response.ok) {
        const error = Array.isArray(result?.message) ? result.message.join(' ') : result?.message;
        throw new Error(
          error ||
            'El asistente no está disponible ahora. Puedes reservar o escribirnos por WhatsApp.',
        );
      }
      setMessages((current) => [
        ...current,
        {
          role: 'assistant',
          text: result?.respuesta || 'No recibimos una respuesta útil. Inténtalo nuevamente.',
        },
      ]);
    } catch (error) {
      setMessages((current) => [
        ...current,
        {
          role: 'assistant',
          text:
            error instanceof Error
              ? error.message
              : 'No se pudo conectar. Puedes reservar o escribirnos por WhatsApp.',
        },
      ]);
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void ask(draft);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') setOpen(false);
  };

  return (
    <div className="assistant-widget">
      {open && (
        <section className="assistant-panel" aria-label="Asistente Barbers Shop Camila">
          <header className="assistant-header">
            <div className="assistant-avatar" aria-hidden="true">
              BC
            </div>
            <div className="assistant-heading">
              <strong>Asistente Barbers Shop Camila</strong>
              <span>
                <i aria-hidden="true" /> Consulta información del negocio
              </span>
            </div>
            <button
              className="assistant-close"
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Cerrar asistente"
            >
              ×
            </button>
          </header>
          <div className="assistant-notice">
            Tu consulta se envía a Gemini junto con información pública del negocio. No compartas
            datos personales; la cuota gratuita puede usar el contenido para mejorar los productos
            de Google.
          </div>
          <div
            className="assistant-messages"
            ref={logRef}
            role="log"
            aria-live="polite"
            aria-relevant="additions text"
          >
            {messages.map((message, index) => (
              <div className={`assistant-message ${message.role}`} key={`${index}-${message.role}`}>
                <p>{message.text}</p>
              </div>
            ))}
            {busy && (
              <div className="assistant-message assistant" aria-label="Preparando respuesta">
                <p className="assistant-typing">
                  <span />
                  <span />
                  <span />
                </p>
              </div>
            )}
          </div>
          <div className="assistant-actions" aria-label="Accesos rápidos">
            <a href="/reservar">Reservar</a>
            <a href="/tienda">Tienda</a>
          </div>
          {messages.length === 1 && (
            <div className="assistant-quick-questions">
              {quickQuestions.map((question) => (
                <button
                  key={question}
                  type="button"
                  disabled={busy}
                  onClick={() => void ask(question)}
                >
                  {question}
                </button>
              ))}
            </div>
          )}
          <form className="assistant-form" onSubmit={submit}>
            <label className="sr-only" htmlFor="assistant-message">
              Escribe tu consulta
            </label>
            <input
              id="assistant-message"
              ref={inputRef}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={onKeyDown}
              maxLength={800}
              placeholder="¿En qué podemos ayudarte?"
              autoComplete="off"
              disabled={busy}
            />
            <button type="submit" disabled={busy || !draft.trim()} aria-label="Enviar consulta">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 12 20 4l-5 16-3-7-8-1Zm8 1 8-9" />
              </svg>
            </button>
          </form>
          <footer className="assistant-footer">
            Respuestas generadas con IA a partir de información comercial pública.
          </footer>
        </section>
      )}
      <button
        className={`assistant-launcher${open ? ' is-open' : ''}`}
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-label={
          open ? 'Cerrar Asistente Barbers Shop Camila' : 'Abrir Asistente Barbers Shop Camila'
        }
        title="Asistente Barbers Shop Camila"
      >
        {open ? (
          <span aria-hidden="true">×</span>
        ) : (
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H11l-5.5 4v-4.2A2.5 2.5 0 0 1 4 13.5v-8Z" />
            <path d="M8 8h8M8 11.5h5" />
          </svg>
        )}
      </button>
    </div>
  );
}
