import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ModulesApp } from '../src/app/modules-app';

const appointment = {
  id: 'appointment-fixture',
  cliente: { id: 'client-fixture', nombres: 'Ana', apellidos: 'Prueba' },
  profesional: { id: 'professional-fixture', nombre: 'Barbero de prueba' },
  servicio: { id: 'service-fixture', nombre: 'Corte de prueba' },
  fechaHora: new Date(Date.now() + 86_400_000).toISOString(),
  estado: 'confirmada',
  precio: '35.00',
  duracionMinutos: 30,
  notas: 'Nota de prueba no persistida',
};
const json = (body: unknown) =>
  new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } });

beforeEach(() => {
  window.history.replaceState({}, '', '/agenda');
  localStorage.setItem('barbers-token', 'mock-admin-token');
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

it('carga la agenda por fecha, muestra las relaciones y consulta el detalle', async () => {
  const calls: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string) => {
      calls.push(path);
      if (path === '/api/identidad/perfil') return json({ role: 'admin' });
      if (path.includes('estado=pendiente'))
        return json({ items: [], total: 0, pagina: 1, paginas: 0 });
      if (path.includes('estado=confirmada'))
        return json({ items: [appointment], total: 1, pagina: 1, paginas: 1 });
      if (path.startsWith('/api/citas?'))
        return json({ items: [appointment], total: 1, pagina: 1, paginas: 1 });
      if (path === `/api/citas/${appointment.id}`)
        return json({ ...appointment, motivoCancelacion: null });
      if (path === '/api/clientes?limite=100') return json({ items: [] });
      if (path === '/api/profesionales') return json([]);
      if (path === '/api/servicios?limite=100') return json({ items: [] });
      return json({});
    }),
  );

  render(<ModulesApp />);
  expect((await screen.findAllByText('Ana Prueba')).length).toBe(2);
  expect(screen.getAllByText('Corte de prueba').length).toBe(2);
  expect(screen.getAllByText(/Barbero de prueba/).length).toBe(2);
  expect(screen.getByText('confirmada')).toBeTruthy();
  expect(calls.some((path) => path.startsWith('/api/citas?fecha='))).toBe(true);

  fireEvent.change(screen.getByLabelText('Fecha'), { target: { value: '2026-10-28' } });
  await waitFor(() => expect(calls).toContain('/api/citas?fecha=2026-10-28&limite=100'));

  fireEvent.click(screen.getAllByRole('button', { name: 'Ver detalles' })[0]!);
  expect(await screen.findByRole('dialog')).toBeTruthy();
  expect(await screen.findByText('Nota de prueba no persistida')).toBeTruthy();
  expect(calls).toContain(`/api/citas/${appointment.id}`);
});
