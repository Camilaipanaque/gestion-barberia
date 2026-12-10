import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ModulesApp } from '../src/app/modules-app';

const professional = {
  id: 'professional-fixture',
  nombre: 'Camila Prueba',
  activo: true,
  servicios: [],
};
const affected = {
  id: 'appointment-fixture',
  fechaHora: '2099-01-07T18:00:00.000Z',
  fechaFin: '2099-01-07T18:30:00.000Z',
  servicio: 'Corte de prueba',
  estado: 'confirmada',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

beforeEach(() => {
  window.history.replaceState({}, '', '/profesionales');
  localStorage.setItem('barbers-token', 'mock-admin-token');
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

async function openWeeklyEditor() {
  fireEvent.click(await screen.findByRole('button', { name: 'Configurar horarios' }));
  await screen.findByRole('heading', { name: 'Horario semanal' });
  await waitFor(() =>
    expect(screen.getByRole('button', { name: /Revisar citas futuras/ })).toBeTruthy(),
  );
}

it('previews impacted appointments and requires explicit confirmation before saving', async () => {
  const calls: Array<{ path: string; method: string; body?: any }> = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string, init: RequestInit = {}) => {
      const body = typeof init.body === 'string' ? JSON.parse(init.body) : undefined;
      calls.push({ path, method: init.method ?? 'GET', body });
      if (path === '/api/identidad/perfil') return json({ role: 'admin' });
      if (path === '/api/profesionales?incluirInactivos=true') return json([professional]);
      if (path === '/api/servicios?limite=100') return json({ items: [] });
      if (path === `/api/profesionales/${professional.id}/horarios`) return json([]);
      if (path === `/api/profesionales/${professional.id}/horarios/previsualizar`) {
        return json({ citasAfectadas: [affected], tokenConfirmacion: 'a'.repeat(64) });
      }
      if (path === `/api/profesionales/${professional.id}/horarios` && init.method === 'PUT')
        return json([]);
      return json({ pendientes: 0, items: [], total: 0, pagina: 1, paginas: 0 });
    }),
  );

  render(<ModulesApp />);
  await openWeeklyEditor();
  fireEvent.click(screen.getByRole('button', { name: /Agregar turno/ }));
  fireEvent.click(screen.getByRole('button', { name: /Revisar citas futuras/ }));

  expect(
    await screen.findByRole('heading', { name: 'Confirma el nuevo horario semanal' }),
  ).toBeTruthy();
  expect(screen.getByText(/Corte de prueba/)).toBeTruthy();
  expect(screen.getByText(/no se cancelarán ni reprogramarán/)).toBeTruthy();
  expect(calls.some(({ method }) => method === 'PUT')).toBe(false);

  fireEvent.click(screen.getByRole('button', { name: 'Confirmar y guardar horario' }));
  await waitFor(() => expect(calls.some(({ method }) => method === 'PUT')).toBe(true));
  const save = calls.find(({ method }) => method === 'PUT')!;
  expect(save.body).toMatchObject({ tokenConfirmacion: 'a'.repeat(64) });
  expect(screen.queryByRole('heading', { name: 'Confirma el nuevo horario semanal' })).toBeNull();
});

it('does not claim a stale preview saved when the API rejects confirmation', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string, init: RequestInit = {}) => {
      if (path === '/api/identidad/perfil') return json({ role: 'admin' });
      if (path === '/api/profesionales?incluirInactivos=true') return json([professional]);
      if (path === '/api/servicios?limite=100') return json({ items: [] });
      if (path === `/api/profesionales/${professional.id}/horarios`) {
        return init.method === 'PUT'
          ? json({ message: 'La agenda cambió desde la vista previa.' }, 409)
          : json([]);
      }
      if (path === `/api/profesionales/${professional.id}/horarios/previsualizar`) {
        return json({ citasAfectadas: [affected], tokenConfirmacion: 'b'.repeat(64) });
      }
      return json({ pendientes: 0, items: [], total: 0, pagina: 1, paginas: 0 });
    }),
  );

  render(<ModulesApp />);
  await openWeeklyEditor();
  fireEvent.click(screen.getByRole('button', { name: /Revisar citas futuras/ }));
  fireEvent.click(await screen.findByRole('button', { name: 'Confirmar y guardar horario' }));

  expect(await screen.findByRole('alertdialog')).toBeTruthy();
  expect(screen.getByText(/La agenda cambió desde la vista previa/)).toBeTruthy();
  expect(screen.getByRole('heading', { name: 'No se guardó el horario' })).toBeTruthy();
});
