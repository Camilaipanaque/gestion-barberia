import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { FeedbackCustomerSection } from '../src/app/feedback-customer-section';
import { FeedbackAdminApp } from '../src/app/feedback-admin-app';

const json = (body: unknown) => new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } });
afterEach(() => { cleanup(); localStorage.clear(); vi.unstubAllGlobals(); });

it('invites visitors to sign in and confirms only after an authenticated save response', async () => {
  const onSignIn = vi.fn();
  const visitorFetch = vi.fn(async (input: RequestInfo | URL) => String(input).includes('publicadas') ? json([]) : json([]));
  vi.stubGlobal('fetch', visitorFetch);
  const visitor = render(<FeedbackCustomerSection token="" account={null} onSignIn={onSignIn}/>);
  fireEvent.click(screen.getByRole('button', { name: /Acceder para enviar mensaje/ }));
  expect(onSignIn).toHaveBeenCalledOnce();
  await waitFor(() => expect(visitorFetch).toHaveBeenCalledWith('/api/feedback/publicadas'));
  visitor.unmount();

  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    if (String(input).endsWith('/mias')) return json([]);
    if (String(input).endsWith('/publicadas')) return json([]);
    if (String(input) === '/api/feedback' && init?.method === 'POST') return json({ id: 'stored-feedback', estado: 'pending_approval' });
    return json({});
  });
  vi.stubGlobal('fetch', fetchMock);
  render(<FeedbackCustomerSection token="client-token" account={{ role: 'cliente' }} onSignIn={onSignIn}/>);
  fireEvent.change(screen.getByLabelText('Mensaje'), { target: { value: 'Muy buena atención en mi visita.' } });
  fireEvent.click(screen.getByRole('button', { name: /Enviar mensaje/ }));
  expect(await screen.findByText(/Se publicará solo después de la aprobación/)).toBeTruthy();
  await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/feedback', expect.objectContaining({ method: 'POST' })));
  const submitted = JSON.parse(String(fetchMock.mock.calls.find(([url]) => String(url) === '/api/feedback')?.[1]?.body));
  expect(submitted).toMatchObject({ tipo: 'opinion', calificacion: 5, mensaje: 'Muy buena atención en mi visita.' });
  expect(submitted).not.toHaveProperty('clientId');
  expect(submitted).not.toHaveProperty('estado');
});

it('shows the private admin inbox, moderation queue, and pending badge from API data', async () => {
  localStorage.setItem('barbers-token', 'admin-token');
  const calls: string[] = [];
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const path = String(input); calls.push(path);
    if (path.endsWith('/identidad/perfil')) return json({ role: 'admin' });
    if (path.endsWith('/feedback/admin/resumen')) return json({ pendientes: 2, opinionesPendientes: 1, reclamosPendientes: 1, sugerenciasPendientes: 0 });
    if (path.endsWith('/feedback/admin')) return json([{ id: 'private-1', tipo: 'complaint', estado: 'received', asunto: 'Atención', mensaje: 'Mensaje privado del cliente.', creadoEn: new Date().toISOString(), cliente: { id: 'client-1', nombre: 'Cliente Prueba' }, respuesta: null }]);
    return json({});
  }));
  window.history.replaceState({}, '', '/opiniones');
  render(<FeedbackAdminApp/>);
  expect(await screen.findByText('Mensaje privado del cliente.')).toBeTruthy();
  expect(screen.getByText('1 opiniones por aprobar')).toBeTruthy();
  expect(calls.some((path) => path.includes('/feedback/admin'))).toBe(true);
});

it('does not show zero counters or an empty inbox when the admin query fails', async () => {
  localStorage.setItem('barbers-token', 'admin-token');
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    if (String(input).endsWith('/identidad/perfil')) return json({ role: 'admin' });
    return new Response(JSON.stringify({ message: 'Internal server error' }), { status: 500, headers: { 'Content-Type': 'application/json' } });
  });
  vi.stubGlobal('fetch', fetchMock);
  window.history.replaceState({}, '', '/opiniones');
  render(<FeedbackAdminApp/>);

  expect(await screen.findByText('Internal server error')).toBeTruthy();
  expect(screen.queryByText('0 pendientes')).toBeNull();
  expect(screen.queryByText('0 opiniones por aprobar')).toBeNull();
  expect(screen.queryByText('No hay mensajes para estos filtros.')).toBeNull();
});
