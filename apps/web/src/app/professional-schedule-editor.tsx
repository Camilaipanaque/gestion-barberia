import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiUrl } from './api-url';

type Row = Record<string, any> & { id: string };
type Shift = { inicio: string; fin: string };
type DayDraft = {
  manana: boolean;
  mananaInicio: string;
  mananaFin: string;
  tarde: boolean;
  tardeInicio: string;
  tardeFin: string;
};
type AffectedAppointment = {
  id: string;
  fechaHora: string;
  fechaFin: string;
  servicio: string;
  estado: string;
};
type Preview = { citasAfectadas: AffectedAppointment[]; tokenConfirmacion: string };
type ActiveException = {
  id: string;
  desde: string;
  hasta: string;
  motivo: string;
  horarios: Array<{ diaSemana: number; cerrado: boolean; turnos: Shift[] }>;
};
type SchedulePayload = {
  desde: string;
  hasta: string;
  motivo: string;
  horarios: Array<{ diaSemana: number; cerrado: boolean; turnos: Shift[] }>;
};

const dayLabels = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const editableDays = [0, 1, 3, 4, 5, 6];
const limaDate = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(new Date());
const weekday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();
const defaultDay = (): DayDraft => ({
  manana: false,
  mananaInicio: '09:00',
  mananaFin: '13:00',
  tarde: false,
  tardeInicio: '15:00',
  tardeFin: '21:00',
});
const formatAppointment = (value: string) =>
  new Intl.DateTimeFormat('es-PE', {
    timeZone: 'America/Lima',
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));

function draftFromHours(
  hours: Array<{ diaSemana: number; inicio: string; fin: string }>,
): Record<number, DayDraft> {
  const result: Record<number, DayDraft> = Object.fromEntries(
    dayLabels.map((_, day) => [day, defaultDay()]),
  );
  for (const day of dayLabels.keys()) result[day] = defaultDay();
  const grouped = new Map<number, Shift[]>();
  for (const hour of hours)
    grouped.set(hour.diaSemana, [
      ...(grouped.get(hour.diaSemana) ?? []),
      { inicio: hour.inicio.slice(0, 5), fin: hour.fin.slice(0, 5) },
    ]);
  for (const [day, shifts] of grouped) {
    const sorted = shifts.sort((a, b) => a.inicio.localeCompare(b.inicio));
    const morning = sorted.filter((shift) => Number(shift.inicio.slice(0, 2)) < 12);
    const afternoon = sorted.filter((shift) => Number(shift.inicio.slice(0, 2)) >= 12);
    const morningShift =
      morning[0] ??
      (sorted.length === 1 && Number(sorted[0]!.inicio.slice(0, 2)) < 15 ? sorted[0] : undefined);
    const afternoonShift =
      afternoon[0] ?? (sorted.length === 1 && !morningShift ? sorted[0] : undefined);
    result[day] = {
      manana: !!morningShift,
      mananaInicio: morningShift?.inicio ?? '09:00',
      mananaFin: morningShift?.fin ?? '13:00',
      tarde: !!afternoonShift,
      tardeInicio: afternoonShift?.inicio ?? '15:00',
      tardeFin: afternoonShift?.fin ?? '21:00',
    };
  }
  result[2] = defaultDay();
  return result;
}

export function ProfessionalScheduleEditor({
  professional,
  token,
  onClose,
  onSaved,
}: {
  professional: Row;
  token: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [from, setFrom] = useState(limaDate);
  const [to, setTo] = useState(limaDate);
  const [reason, setReason] = useState('');
  const [days, setDays] = useState<Record<number, DayDraft>>(() =>
    Object.fromEntries(dayLabels.map((_, day) => [day, defaultDay()])),
  );
  const [habitual, setHabitual] = useState<Record<number, DayDraft>>({});
  const [exceptions, setExceptions] = useState<ActiveException[]>([]);
  const [confirmation, setConfirmation] = useState<
    | { kind: 'create'; payload: SchedulePayload; preview: Preview }
    | { kind: 'restore'; exception: ActiveException; preview: Preview }
    | null
  >(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const request = useCallback(
    async <T,>(path: string, init: RequestInit = {}): Promise<T> => {
      const response = await fetch(apiUrl(path), {
        ...init,
        headers: { ...(init.headers ?? {}), Authorization: `Bearer ${token}` },
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(
          typeof result.message === 'string'
            ? result.message
            : 'No se pudo guardar el cambio de horario.',
        );
      return result as T;
    },
    [token],
  );

  const load = useCallback(async () => {
    setBusy(true);
    setError('');
    try {
      const [weekly, active] = await Promise.all([
        request<Array<{ diaSemana: number; inicio: string; fin: string }>>(
          `/api/profesionales/${professional.id}/horarios`,
        ),
        request<ActiveException[]>(`/api/profesionales/${professional.id}/excepciones-horario`),
      ]);
      const baseline = draftFromHours(weekly);
      setHabitual(baseline);
      setDays(baseline);
      setExceptions(active);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar los horarios.');
    } finally {
      setBusy(false);
    }
  }, [professional.id, request]);

  useEffect(() => {
    void load();
  }, [load]);

  const visibleDays = useMemo(() => (from === to ? [weekday(from)] : editableDays), [from, to]);
  const updateDay = (day: number, update: Partial<DayDraft>) =>
    setDays((current) => ({ ...current, [day]: { ...current[day]!, ...update } }));
  const payload = (): SchedulePayload => ({
    desde: from,
    hasta: to,
    motivo: reason.trim(),
    horarios: visibleDays.map((diaSemana) => {
      if (diaSemana === 2) return { diaSemana, cerrado: true, turnos: [] };
      const day = days[diaSemana]!;
      const turnos: Shift[] = [];
      if (day.manana) turnos.push({ inicio: day.mananaInicio, fin: day.mananaFin });
      if (day.tarde) turnos.push({ inicio: day.tardeInicio, fin: day.tardeFin });
      return { diaSemana, cerrado: turnos.length === 0, turnos };
    }),
  });

  const previewCreate = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    setConfirmation(null);
    try {
      const draft = payload();
      const preview = await request<Preview>(
        `/api/profesionales/${professional.id}/excepciones-horario/previsualizar`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(draft),
        },
      );
      setConfirmation({ kind: 'create', payload: draft, preview });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo revisar el impacto del cambio.');
    } finally {
      setBusy(false);
    }
  };

  const previewRestore = async (exception: ActiveException) => {
    setBusy(true);
    setError('');
    setMessage('');
    setConfirmation(null);
    try {
      const preview = await request<Preview>(
        `/api/profesionales/${professional.id}/excepciones-horario/${exception.id}/restaurar/previsualizar`,
        { method: 'POST' },
      );
      setConfirmation({ kind: 'restore', exception, preview });
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'No se pudo revisar el impacto de la restauración.',
      );
    } finally {
      setBusy(false);
    }
  };

  const confirmChange = async () => {
    if (!confirmation) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      if (confirmation.kind === 'create') {
        await request(`/api/profesionales/${professional.id}/excepciones-horario`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...confirmation.payload,
            tokenConfirmacion: confirmation.preview.tokenConfirmacion,
          }),
        });
        setMessage('Cambio temporal guardado. El horario habitual se conservó.');
        setReason('');
      } else {
        await request(
          `/api/profesionales/${professional.id}/excepciones-horario/${confirmation.exception.id}/restaurar`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ tokenConfirmacion: confirmation.preview.tokenConfirmacion }),
          },
        );
        setMessage('Se restauró el horario habitual. Las citas existentes se conservaron.');
      }
      setConfirmation(null);
      await load();
      onSaved();
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'No se pudo aplicar el cambio. Vuelve a revisar las citas.',
      );
      setConfirmation(null);
    } finally {
      setBusy(false);
    }
  };

  const restoreHabitualDraft = () => {
    setDays(habitual);
    setMessage(
      'Se cargó la configuración habitual como base del cambio. Aún debes elegir fecha o período y guardar.',
    );
    setError('');
  };

  return (
    <div
      className="modules-backdrop schedule-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="modules-form schedule-editor"
        role="dialog"
        aria-modal="true"
        aria-labelledby="schedule-editor-title"
        aria-busy={busy}
      >
        <button type="button" className="modules-close" aria-label="Cerrar" onClick={onClose}>
          ×
        </button>
        <small>DISPONIBILIDAD TEMPORAL · AMERICA/LIMA</small>
        <h2 id="schedule-editor-title">
          {professional.nombre ?? professional.usuario?.fullName ?? 'Profesional'}
        </h2>
        <p>
          Los cambios se aplican solo al período elegido. Fuera de él se conserva el horario
          habitual.
        </p>
        {error && (
          <p className="modules-notice modules-notice-error" role="alert">
            {error}
          </p>
        )}
        {message && (
          <p className="modules-notice modules-notice-success" role="status">
            {message}
          </p>
        )}

        <div className="schedule-active-list">
          <h3>Cambios temporales activos</h3>
          {exceptions.length === 0 ? (
            <p>No hay excepciones activas. Se utiliza el horario habitual.</p>
          ) : (
            exceptions.map((item) => (
              <article key={item.id}>
                <div>
                  <b>{item.desde === item.hasta ? item.desde : `${item.desde} – ${item.hasta}`}</b>
                  <small>{item.motivo}</small>
                </div>
                <button type="button" disabled={busy} onClick={() => void previewRestore(item)}>
                  Volver al habitual
                </button>
              </article>
            ))
          )}
        </div>

        <form onSubmit={previewCreate}>
          <h3>Nuevo cambio temporal</h3>
          <div className="modules-row schedule-date-row">
            <label>
              Desde
              <input
                type="date"
                value={from}
                onChange={(event) => setFrom(event.target.value)}
                required
              />
            </label>
            <label>
              Hasta
              <input
                type="date"
                value={to}
                min={from}
                onChange={(event) => setTo(event.target.value)}
                required
              />
            </label>
          </div>
          <label>
            Motivo
            <input
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              minLength={2}
              maxLength={250}
              placeholder="Temporada de lluvias"
              required
            />
          </label>
          <p className="schedule-hint">
            Una fecha modifica solo ese día. Un período repite esta configuración cada semana hasta
            la fecha final.
          </p>
          {from === to && weekday(from) === 2 && (
            <p className="modules-notice modules-notice-info">
              El martes permanece cerrado permanentemente y no admite cambios.
            </p>
          )}
          {visibleDays.map((dayIndex) => {
            const day = days[dayIndex] ?? defaultDay();
            if (dayIndex === 2)
              return (
                <div className="schedule-day schedule-closed" key={dayIndex}>
                  <b>Martes</b>
                  <span>Cerrado permanentemente · no se puede habilitar</span>
                </div>
              );
            return (
              <fieldset className="schedule-day" key={dayIndex}>
                <legend>{dayLabels[dayIndex]}</legend>
                <div className="schedule-shift">
                  <label className="modules-check">
                    <input
                      type="checkbox"
                      checked={day.manana}
                      onChange={(event) => updateDay(dayIndex, { manana: event.target.checked })}
                    />{' '}
                    Mañana
                  </label>
                  {day.manana && (
                    <div className="modules-row">
                      <label>
                        Desde
                        <input
                          type="time"
                          value={day.mananaInicio}
                          onChange={(event) =>
                            updateDay(dayIndex, { mananaInicio: event.target.value })
                          }
                          required
                        />
                      </label>
                      <label>
                        Hasta
                        <input
                          type="time"
                          value={day.mananaFin}
                          onChange={(event) =>
                            updateDay(dayIndex, { mananaFin: event.target.value })
                          }
                          required
                        />
                      </label>
                    </div>
                  )}
                </div>
                <div className="schedule-shift">
                  <label className="modules-check">
                    <input
                      type="checkbox"
                      checked={day.tarde}
                      onChange={(event) => updateDay(dayIndex, { tarde: event.target.checked })}
                    />{' '}
                    Tarde
                  </label>
                  {day.tarde && (
                    <div className="modules-row">
                      <label>
                        Desde
                        <input
                          type="time"
                          value={day.tardeInicio}
                          onChange={(event) =>
                            updateDay(dayIndex, { tardeInicio: event.target.value })
                          }
                          required
                        />
                      </label>
                      <label>
                        Hasta
                        <input
                          type="time"
                          value={day.tardeFin}
                          onChange={(event) =>
                            updateDay(dayIndex, { tardeFin: event.target.value })
                          }
                          required
                        />
                      </label>
                    </div>
                  )}
                </div>
                {!day.manana && !day.tarde && (
                  <span className="schedule-hint">Día cerrado durante este cambio.</span>
                )}
              </fieldset>
            );
          })}
          <div className="schedule-actions">
            <button type="button" disabled={busy} onClick={restoreHabitualDraft}>
              Cargar horario habitual
            </button>
            <button
              className="modules-primary"
              disabled={busy || (from === to && weekday(from) === 2)}
            >
              {busy ? 'Revisando…' : 'Revisar citas afectadas'}
            </button>
          </div>
        </form>

        {confirmation && (
          <section className="schedule-confirmation" aria-live="polite">
            <h3>
              {confirmation.kind === 'create' ? 'Confirma el cambio' : 'Confirma la restauración'}
            </h3>
            {confirmation.preview.citasAfectadas.length === 0 ? (
              <p>No hay citas pendientes o confirmadas que queden fuera del horario resultante.</p>
            ) : (
              <>
                <p>
                  Estas citas quedarán fuera del nuevo horario. Se conservarán y no se cancelarán ni
                  reprogramarán:
                </p>
                <ul>
                  {confirmation.preview.citasAfectadas.map((appointment) => (
                    <li key={appointment.id}>
                      {formatAppointment(appointment.fechaHora)}–
                      {formatAppointment(appointment.fechaFin)} · {appointment.servicio} ·{' '}
                      {appointment.estado}
                    </li>
                  ))}
                </ul>
              </>
            )}
            <div className="schedule-actions">
              <button type="button" disabled={busy} onClick={() => setConfirmation(null)}>
                Volver a editar
              </button>
              <button
                type="button"
                className="modules-primary"
                disabled={busy}
                onClick={() => void confirmChange()}
              >
                {busy ? 'Guardando…' : 'Confirmar sin alterar las citas'}
              </button>
            </div>
          </section>
        )}
      </section>
    </div>
  );
}
