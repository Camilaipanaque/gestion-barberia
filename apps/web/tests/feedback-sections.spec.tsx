import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { FeedbackCustomerSection } from '../src/app/feedback-customer-section';
import { FeedbackAdminApp } from '../src/app/feedback-admin-app';

const json = (body: unknown) =>
  new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } });
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

it('invites visitors to sign in and confirms only after an authenticated save response', async () => {
  const onSignIn = vi.fn();
  const visitorFetch = vi.fn(async (input: RequestInfo | URL) =>
    String(input).includes('publicadas') ? json([]) : json([]),
  );
  vi.stubGlobal('fetch', visitorFetch);
  const visitor = render(<FeedbackCustomerSection token="" account={null} onSignIn={onSignIn} />);
  fireEvent.click(screen.getByRole('button', { name: /Acceder para enviar mensaje/ }));
  expect(onSignIn).toHaveBeenCalledOnce();
  await waitFor(() => expect(visitorFetch).toHaveBeenCalledWith('/api/feedback/publicadas'));
  visitor.unmount();

  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    if (String(input).endsWith('/mias')) return json([]);
    if (String(input).endsWith('/publicadas')) return json([]);
    if (String(input) === '/api/feedback' && init?.method === 'POST')
      return json({ id: 'stored-feedback', estado: 'pending_approval' });
    return json({});
  });
  vi.stubGlobal('fetch', fetchMock);
  render(
    <FeedbackCustomerSection
      token="client-token"
      account={{ role: 'cliente' }}
      onSignIn={onSignIn}
    />,
  );
  fireEvent.change(screen.getByLabelText('Mensaje'), {
    target: { value: 'Muy buena atención en mi visita.' },
  });
  fireEvent.click(screen.getByRole('button', { name: /Enviar mensaje/ }));
  expect(await screen.findByText(/Se publicará solo después de la aprobación/)).toBeTruthy();
  await waitFor(() =>
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/feedback',
      expect.objectContaining({ method: 'POST' }),
    ),
  );
  const submitted = JSON.parse(
    String(fetchMock.mock.calls.find(([url]) => String(url) === '/api/feedback')?.[1]?.body),
  );
  expect(submitted).toMatchObject({
    tipo: 'opinion',
    calificacion: 5,
    mensaje: 'Muy buena atención en mi visita.',
  });
  expect(submitted).not.toHaveProperty('clientId');
  expect(submitted).not.toHaveProperty('estado');
});

it('shows the private admin inbox, moderation queue, and pending badge from API data', async () => {
  localStorage.setItem('barbers-token', 'admin-token');
  const calls: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const path = String(input);
      calls.push(path);
      if (path.endsWith('/identidad/perfil')) return json({ role: 'admin' });
      if (path.endsWith('/feedback/admin/resumen'))
        return json({
          pendientes: 2,
          opinionesPendientes: 1,
          reclamosPendientes: 1,
          sugerenciasPendientes: 0,
          encuestaSatisfaccion: {
            respuestas: 3,
            promedio: 4.33,
            distribucion: { 1: 0, 2: 0, 3: 1, 4: 0, 5: 2 },
          },
        });
      if (path.endsWith('/feedback/admin'))
        return json([
          {
            id: 'private-1',
            tipo: 'complaint',
            estado: 'received',
            asunto: 'Atención',
            mensaje: 'Mensaje privado del cliente.',
            creadoEn: new Date().toISOString(),
            cliente: { id: 'client-1', nombre: 'Cliente Prueba' },
            respuesta: null,
          },
        ]);
      return json({});
    }),
  );
  window.history.replaceState({}, '', '/opiniones');
  render(<FeedbackAdminApp />);
  fireEvent.click(await screen.findByText(/Reclamo/));
  expect(await screen.findByText('Mensaje privado del cliente.')).toBeTruthy();
  expect(screen.getByText('1 opiniones por aprobar')).toBeTruthy();
  expect(screen.getByText('3')).toBeTruthy();
  expect(screen.getByText('4.33 / 5')).toBeTruthy();
  expect(screen.getByLabelText('Distribución de calificaciones')).toBeTruthy();
  expect(calls.some((path) => path.includes('/feedback/admin'))).toBe(true);
});

it('does not show zero counters or an empty inbox when the admin query fails', async () => {
  localStorage.setItem('barbers-token', 'admin-token');
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    if (String(input).endsWith('/identidad/perfil')) return json({ role: 'admin' });
    return new Response(JSON.stringify({ message: 'Internal server error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  });
  vi.stubGlobal('fetch', fetchMock);
  window.history.replaceState({}, '', '/opiniones');
  render(<FeedbackAdminApp />);

  expect(await screen.findByText('Internal server error')).toBeTruthy();
  expect(screen.queryByText('0 pendientes')).toBeNull();
  expect(screen.queryByText('0 opiniones por aprobar')).toBeNull();
  expect(screen.queryByText('No hay mensajes para estos filtros.')).toBeNull();
});

it('opens a complaint, saves its status, and sends a private reply', async () => {
  localStorage.setItem('barbers-token', 'admin-token');
  const item = {
    id: 'complaint-1',
    tipo: 'complaint',
    estado: 'received',
    asunto: 'Seguimiento',
    mensaje: 'Necesito ayuda con mi última visita.',
    calificacion: null,
    respuesta: null,
    creadoEn: '2026-12-07T10:00:00.000Z',
    cliente: { id: 'client-1', nombre: 'Cliente' },
  };
  const calls: Array<{ path: string; method: string; body: string }> = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = String(input);
      const method = init?.method ?? 'GET';
      const body = String(init?.body ?? '');
      calls.push({ path, method, body });
      if (path.endsWith('/identidad/perfil')) return json({ role: 'admin' });
      if (path.endsWith('/feedback/admin/resumen'))
        return json({
          pendientes: 1,
          opinionesPendientes: 0,
          reclamosPendientes: 1,
          sugerenciasPendientes: 0,
          encuestaSatisfaccion: {
            respuestas: 0,
            promedio: 0,
            distribucion: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
          },
        });
      if (path.endsWith('/feedback/admin')) return json([item]);
      return json({});
    }),
  );
  window.history.replaceState({}, '', '/opiniones');
  render(<FeedbackAdminApp />);

  fireEvent.click(await screen.findByText(/Reclamo/));
  expect(await screen.findByText('Necesito ayuda con mi última visita.')).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Estado de seguimiento'), {
    target: { value: 'in_review' },
  });
  await waitFor(() =>
    expect(
      calls.some(
        (call) =>
          call.path.endsWith('/feedback/admin/complaint-1/estado') &&
          call.method === 'PATCH' &&
          JSON.parse(call.body).estado === 'in_review',
      ),
    ).toBe(true),
  );
  fireEvent.change(screen.getByLabelText('Estado de seguimiento'), {
    target: { value: 'resolved' },
  });
  await waitFor(() =>
    expect(
      calls.some(
        (call) =>
          call.path.endsWith('/feedback/admin/complaint-1/estado') &&
          call.method === 'PATCH' &&
          JSON.parse(call.body).estado === 'resolved',
      ),
    ).toBe(true),
  );
  fireEvent.change(screen.getByPlaceholderText('Escribe una respuesta privada'), {
    target: { value: 'Gracias por avisarnos, revisaremos tu caso.' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Guardar respuesta' }));
  await waitFor(() =>
    expect(
      calls.some(
        (call) =>
          call.path.endsWith('/feedback/admin/complaint-1/respuesta') &&
          call.method === 'POST' &&
          JSON.parse(call.body).respuesta === 'Gracias por avisarnos, revisaremos tu caso.',
      ),
    ).toBe(true),
  );
});

it('approves a pending opinion from its opened detail', async () => {
  localStorage.setItem('barbers-token', 'admin-token');
  const opinion = {
    id: 'opinion-1',
    tipo: 'opinion',
    estado: 'pending_approval',
    asunto: null,
    mensaje: 'La atención fue excelente y volveré pronto.',
    calificacion: 5,
    respuesta: null,
    creadoEn: '2026-12-07T10:00:00.000Z',
    cliente: { id: 'client-1', nombre: 'Cliente' },
  };
  const calls: Array<{ path: string; method: string; body: string }> = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = String(input);
      const method = init?.method ?? 'GET';
      const body = String(init?.body ?? '');
      calls.push({ path, method, body });
      if (path.endsWith('/identidad/perfil')) return json({ role: 'admin' });
      if (path.endsWith('/feedback/admin/resumen'))
        return json({
          pendientes: 1,
          opinionesPendientes: 1,
          reclamosPendientes: 0,
          sugerenciasPendientes: 0,
          encuestaSatisfaccion: {
            respuestas: 1,
            promedio: 5,
            distribucion: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 1 },
          },
        });
      if (path.endsWith('/feedback/admin')) return json([opinion]);
      return json({});
    }),
  );
  window.history.replaceState({}, '', '/opiniones');
  render(<FeedbackAdminApp />);

  fireEvent.click(await screen.findByText(/Opinión · ★★★★★/));
  expect(await screen.findByText('Calificación: 5/5')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Aprobar y publicar' }));
  await waitFor(() =>
    expect(
      calls.some(
        (call) =>
          call.path.endsWith('/feedback/admin/opinion-1/moderacion') &&
          call.method === 'PATCH' &&
          JSON.parse(call.body).decision === 'approved',
      ),
    ).toBe(true),
  );
});

it('lets a customer expand Mis mensajes to read their message and response', async () => {
  const own = {
    id: 'own-1',
    tipo: 'suggestion',
    estado: 'in_review',
    asunto: 'Atención',
    mensaje: 'Este es el mensaje que envié como cliente.',
    calificacion: null,
    respuesta: 'Gracias, ya estamos revisando tu sugerencia.',
    creadoEn: '2026-12-07T10:00:00.000Z',
  };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) =>
      String(input).endsWith('/mias') ? json([own]) : json([]),
    ),
  );
  render(
    <FeedbackCustomerSection
      token="client-token"
      account={{ role: 'cliente' }}
      onSignIn={vi.fn()}
    />,
  );

  await screen.findByText('Mis mensajes');
  fireEvent.click(document.querySelector('.feedback-own-items details summary')!);
  expect(await screen.findByText('Este es el mensaje que envié como cliente.')).toBeTruthy();
  expect(screen.queryByText(/Calificación:/)).toBeNull();
  expect(screen.getByText('Respuesta privada de la administración:')).toBeTruthy();
  expect(screen.getByText('Gracias, ya estamos revisando tu sugerencia.')).toBeTruthy();
});
