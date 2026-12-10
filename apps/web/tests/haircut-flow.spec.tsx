import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ModulesApp } from '../src/app/modules-app';
import { CustomerLanding } from '../src/app/customer-landing';
import { HaircutCatalogPage } from '../src/app/haircut-catalog-page';

const model = {
  id: 'model-id',
  nombre: 'Modelo de prueba aislada',
  descripcion: 'Descripción de prueba',
  precio: '47.50',
  duracionMinutos: 30,
  categoria: 'corte',
  publico: 'caballeros',
  imagen: '/services/caballeros.jpg',
  imagenAlt: 'Corte de prueba',
  activo: true,
};
const json = (body: unknown) =>
  new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } });
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  window.history.replaceState({}, '', '/');
});
it('edita un servicio existente con PATCH y mantiene sus campos al cambiar el precio', async () => {
  window.history.replaceState({}, '', '/servicios');
  localStorage.setItem('barbers-token', 'isolated-token');
  const request = vi.fn(async (path: string, init?: RequestInit) =>
    path.includes('/perfil')
      ? json({ role: 'admin' })
      : init?.method === 'PATCH'
        ? json(model)
        : json({ items: [model] }),
  );
  vi.stubGlobal('fetch', request);
  render(<ModulesApp />);
  fireEvent.click(await screen.findByRole('button', { name: 'Editar servicio' }));
  expect((screen.getByLabelText('Nombre') as HTMLInputElement).value).toBe(model.nombre);
  expect((screen.getByLabelText('Público del modelo') as HTMLSelectElement).value).toBe(
    'caballeros',
  );
  fireEvent.change(screen.getByLabelText('Precio (S/)'), { target: { value: '49.90' } });
  fireEvent.click(screen.getByRole('button', { name: /Guardar registro/ }));
  await waitFor(() =>
    expect(
      request.mock.calls.some(
        ([path, init]) => path === '/api/servicios/model-id' && init?.method === 'PATCH',
      ),
    ).toBe(true),
  );
  const body = JSON.parse(
    String(request.mock.calls.find(([, init]) => init?.method === 'PATCH')![1]!.body),
  );
  expect(body).toMatchObject({
    nombre: model.nombre,
    precio: 49.9,
    publico: 'caballeros',
    imagen: model.imagen,
    categoria: 'corte',
  });
});
it('conserva el servicio seleccionado en la URL al abrir el formulario de reserva', async () => {
  Element.prototype.scrollIntoView = vi.fn();
  window.history.replaceState({}, '', `/reservar?servicioId=${model.id}#reservas`);
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string) => json(path.includes('servicios') ? [model] : [])),
  );
  render(<CustomerLanding />);
  await screen.findByLabelText('Servicio');
  await waitFor(() => expect(Element.prototype.scrollIntoView).toHaveBeenCalled());
  expect((screen.getByLabelText('Servicio') as HTMLSelectElement).value).toBe(model.id);
  expect(screen.getByRole('button', { name: /Ver horarios/ }).hasAttribute('disabled')).toBe(true);
});
it('carga el catálogo existente en una página independiente con sus tres categorías y fotos', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => json([model])),
  );
  render(<HaircutCatalogPage />);
  expect(await screen.findByRole('heading', { name: 'Catálogo de cortes' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Caballeros' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Damas' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Niños' })).toBeTruthy();
  expect(
    (screen.getByRole('img', { name: model.imagenAlt }) as HTMLImageElement).getAttribute('src'),
  ).toBe(model.imagen);
  expect(screen.getByRole('button', { name: /Reservar este corte/ })).toBeTruthy();
});
it('muestra pendientes sin filtro de fecha, con detalles y acción, sin confirmar ninguna', async () => {
  window.history.replaceState({}, '', '/agenda');
  localStorage.setItem('barbers-token', 'isolated-token');
  const appointment = {
    id: 'appointment-isolated',
    estado: 'pendiente',
    fechaHora: new Date(Date.now() + 86400000).toISOString(),
    nombreServicio: 'Corte aislado',
    nombreProfesional: 'Profesional aislado',
    cliente: { nombres: 'Cliente', apellidos: 'Aislado' },
    servicio: { nombre: 'Corte aislado' },
    profesional: { nombre: 'Profesional aislado' },
  };
  const request = vi.fn(async (path: string, init?: RequestInit) => {
    if (path.includes('/perfil')) return json({ role: 'admin' });
    if (path.includes('estado=pendiente')) return json({ items: [appointment] });
    if (path === '/api/citas/appointment-isolated') return json(appointment);
    if (path.startsWith('/api/citas?')) return json({ items: [] });
    if (init?.method && init.method !== 'GET')
      throw new Error('La prueba no debe modificar citas.');
    return path === '/api/profesionales' ? json([]) : json({ items: [] });
  });
  vi.stubGlobal('fetch', request);
  render(<ModulesApp />);
  expect(await screen.findByText('Citas pendientes')).toBeTruthy();
  expect(await screen.findByText('Cliente Aislado')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Confirmar cita' })).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Fecha'), { target: { value: '2026-10-29' } });
  expect(await screen.findByText('Cliente Aislado')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Ver detalles' }));
  expect(await screen.findByRole('dialog')).toBeTruthy();
  expect(request.mock.calls.some(([, init]) => init?.method && init.method !== 'GET')).toBe(false);
});
it('confirma una solicitud, la retira de pendientes y la muestra como confirmada', async () => {
  window.history.replaceState({}, '', '/agenda');
  localStorage.setItem('barbers-token', 'isolated-token');
  let estado = 'pendiente';
  const appointment = {
    id: 'appointment-confirm-flow',
    estado,
    fechaHora: new Date(Date.now() + 86400000).toISOString(),
    nombreServicio: 'Corte aislado',
    nombreProfesional: 'Profesional aislado',
    cliente: { nombres: 'Cliente', apellidos: 'Aislado' },
    servicio: { nombre: 'Corte aislado' },
    profesional: { nombre: 'Profesional aislado' },
  };
  const request = vi.fn(async (path: string, init?: RequestInit) => {
    void init;
    if (path.includes('/perfil')) return json({ role: 'admin' });
    if (path.includes('estado=pendiente'))
      return json({
        items: estado === 'pendiente' ? [{ ...appointment, estado }] : [],
        pagina: 1,
        paginas: 1,
      });
    if (path.includes('estado=confirmada'))
      return json({
        items: estado === 'confirmada' ? [{ ...appointment, estado }] : [],
        pagina: 1,
        paginas: 1,
      });
    if (path.endsWith('/confirmar')) {
      estado = 'confirmada';
      return json({ ...appointment, estado });
    }
    if (path.startsWith('/api/citas?')) return json({ items: [] });
    return path === '/api/profesionales' ? json([]) : json({ items: [] });
  });
  vi.stubGlobal('fetch', request);
  render(<ModulesApp />);
  expect(await screen.findByRole('button', { name: 'Confirmar cita' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar cita' }));
  expect(await screen.findByText('Cita confirmada.')).toBeTruthy();
  expect(await screen.findByText('Citas confirmadas')).toBeTruthy();
  expect(await screen.findByText('CONFIRMADA')).toBeTruthy();
  expect(screen.getByText('Cliente Aislado')).toBeTruthy();
  expect(
    request.mock.calls.some(
      ([path, init]) => path.endsWith('/confirmar') && init?.method === 'PATCH',
    ),
  ).toBe(true);
  expect(
    request.mock.calls.some(([path]) => path.includes('estado=pendiente&soloFuturas=true')),
  ).toBe(true);
});
it('conserva una solicitud vencida en la agenda sin mostrarla como actual ni permitir cambios', async () => {
  window.history.replaceState({}, '', '/agenda');
  localStorage.setItem('barbers-token', 'isolated-token');
  const expired = {
    id: 'appointment-expired-history',
    estado: 'pendiente',
    fechaHora: new Date(Date.now() - 86400000).toISOString(),
    cliente: { nombres: 'Cliente', apellidos: 'Histórico' },
    servicio: { nombre: 'Corte histórico' },
    profesional: { nombre: 'Profesional histórico' },
  };
  const request = vi.fn(async (path: string, init?: RequestInit) => {
    if (path.includes('/perfil')) return json({ role: 'admin' });
    if (path.includes('soloFuturas=true')) return json({ items: [], pagina: 1, paginas: 0 });
    if (path.startsWith('/api/citas?fecha='))
      return json({ items: [expired], pagina: 1, paginas: 1 });
    if (path.startsWith('/api/citas?')) return json({ items: [] });
    if (init?.method && init.method !== 'GET')
      throw new Error('Las citas históricas no deben modificarse.');
    return path === '/api/profesionales' ? json([]) : json({ items: [] });
  });
  vi.stubGlobal('fetch', request);
  render(<ModulesApp />);
  expect(await screen.findByText('Solicitud vencida · historial')).toBeTruthy();
  expect(screen.getByText('pendiente')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Confirmar' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Rechazar' })).toBeNull();
  expect(request.mock.calls.some(([, init]) => init?.method && init.method !== 'GET')).toBe(false);
});
it('requiere aceptación y cancela una solicitud pendiente con el endpoint protegido de citas', async () => {
  window.history.replaceState({}, '', '/agenda');
  localStorage.setItem('barbers-token', 'isolated-token');
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
  const request = vi.fn(async (path: string, init?: RequestInit) => {
    if (path.includes('/perfil')) return json({ role: 'recepcion' });
    if (path.includes('estado=pendiente'))
      return json({
        items: [
          {
            id: 'appointment-reject-flow',
            estado: 'pendiente',
            fechaHora: new Date(Date.now() + 86400000).toISOString(),
            cliente: { nombres: 'Cliente', apellidos: 'Aislado' },
            servicio: { nombre: 'Corte aislado' },
            profesional: { nombre: 'Profesional aislado' },
          },
        ],
        pagina: 1,
        paginas: 1,
      });
    if (path.startsWith('/api/citas?')) return json({ items: [] });
    if (path.endsWith('/cancelar') && init?.method === 'PATCH')
      return json({ estado: 'cancelada' });
    return path === '/api/profesionales' ? json([]) : json({ items: [] });
  });
  vi.stubGlobal('fetch', request);
  render(<ModulesApp />);
  fireEvent.click(await screen.findByRole('button', { name: 'Rechazar solicitud' }));
  expect(confirm).toHaveBeenCalled();
  expect(await screen.findByText('Solicitud rechazada y cita cancelada.')).toBeTruthy();
  expect(
    request.mock.calls.some(
      ([path, init]) => path.endsWith('/cancelar') && init?.method === 'PATCH',
    ),
  ).toBe(true);
});
it('pide confirmación antes de eliminar y no llama a la API si se cancela', async () => {
  window.history.replaceState({}, '', '/servicios');
  localStorage.setItem('barbers-token', 'isolated-token');
  const request = vi.fn(async (path: string, init?: RequestInit) =>
    path.includes('/perfil')
      ? json({ role: 'admin' })
      : init?.method === 'DELETE'
        ? json({ eliminado: true })
        : json({ items: [model] }),
  );
  vi.stubGlobal('fetch', request);
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
  render(<ModulesApp />);
  fireEvent.click(await screen.findByRole('button', { name: 'Eliminar' }));
  expect(confirm).toHaveBeenCalled();
  expect(request.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(false);
  confirm.mockReturnValue(true);
  fireEvent.click(screen.getByRole('button', { name: 'Eliminar' }));
  await waitFor(() =>
    expect(
      request.mock.calls.some(
        ([path, init]) => path === '/api/servicios/model-id' && init?.method === 'DELETE',
      ),
    ).toBe(true),
  );
});
it('recepción no ve eliminar y un barbero no ve acciones de gestión', async () => {
  window.history.replaceState({}, '', '/servicios');
  localStorage.setItem('barbers-token', 'isolated-token');
  let role = 'recepcion';
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string) =>
      path.includes('/perfil') ? json({ role }) : json({ items: [model] }),
    ),
  );
  const { unmount } = render(<ModulesApp />);
  expect(await screen.findByRole('button', { name: 'Editar servicio' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Eliminar' })).toBeNull();
  unmount();
  role = 'barbero';
  render(<ModulesApp />);
  await screen.findByText(model.nombre);
  expect(screen.queryByRole('button', { name: 'Editar servicio' })).toBeNull();
  expect(screen.queryByRole('button', { name: /Agregar corte/ })).toBeNull();
});
it('muestra un error de guardado dentro del formulario y conserva los campos', async () => {
  window.history.replaceState({}, '', '/servicios');
  localStorage.setItem('barbers-token', 'isolated-token');
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string, init?: RequestInit) =>
      path.includes('/perfil')
        ? json({ role: 'admin' })
        : init?.method === 'PATCH'
          ? new Response(JSON.stringify({ message: 'No se pudo guardar el servicio.' }), {
              status: 500,
            })
          : json({ items: [model] }),
    ),
  );
  render(<ModulesApp />);
  fireEvent.click(await screen.findByRole('button', { name: 'Editar servicio' }));
  fireEvent.click(screen.getByRole('button', { name: /Guardar registro/ }));
  expect(
    (await screen.findAllByRole('alert')).some((alert) =>
      alert.textContent?.includes('No se pudo guardar'),
    ),
  ).toBe(true);
  expect((screen.getByLabelText('Nombre') as HTMLInputElement).value).toBe(model.nombre);
});
it('activa y desactiva usando BOOLEAN y recarga el listado', async () => {
  window.history.replaceState({}, '', '/servicios');
  localStorage.setItem('barbers-token', 'isolated-token');
  let active = true;
  const request = vi.fn(async (path: string, init?: RequestInit) => {
    if (path.includes('/perfil')) return json({ role: 'admin' });
    if (init?.method === 'PATCH') {
      active = JSON.parse(String(init.body)).activo;
      return json({ ...model, activo: active });
    }
    return json({ items: [{ ...model, activo: active }] });
  });
  vi.stubGlobal('fetch', request);
  render(<ModulesApp />);
  fireEvent.click(await screen.findByRole('button', { name: 'Desactivar' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Activar' }));
  await screen.findByRole('button', { name: 'Desactivar' });
  const changes = request.mock.calls
    .filter(([, init]) => init?.method === 'PATCH')
    .map(([, init]) => JSON.parse(String(init?.body)).activo);
  expect(changes).toEqual([false, true]);
});
