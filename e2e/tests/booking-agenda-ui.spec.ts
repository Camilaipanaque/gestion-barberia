import { expect, test, type Page, type Route } from '@playwright/test';

const viewports = [
  { name: 'escritorio', width: 1440, height: 900 },
  { name: 'movil', width: 390, height: 844 },
];

const service = {
  id: 'service-fixture',
  nombre: 'Corte de prueba',
  descripcion: null,
  precio: '25.00',
  duracionMinutos: 30,
  categoria: 'corte',
  publico: 'caballeros',
};
const haircutModels = [
  {
    ...service,
    id: 'cut-men',
    nombre: 'Corte caballeros prueba',
    descripcion: 'Descripción caballeros',
    precio: '25.00',
    publico: 'caballeros',
    imagen: '/services/caballeros.jpg',
    imagenAlt: 'Foto caballeros',
  },
  {
    ...service,
    id: 'cut-women',
    nombre: 'Corte damas prueba',
    descripcion: 'Descripción damas',
    precio: '35.00',
    publico: 'damas',
    imagen: '/services/damas.jpg',
    imagenAlt: 'Foto damas',
  },
  {
    ...service,
    id: 'cut-kids',
    nombre: 'Corte niños prueba',
    descripcion: 'Descripción niños',
    precio: '20.00',
    publico: 'ninos',
    imagen: '/services/ninos.jpg',
    imagenAlt: 'Foto niños',
  },
];
const professional = {
  id: 'professional-fixture',
  nombre: 'Profesional de prueba',
  especialidad: null,
  descripcion: null,
  servicios: [{ id: service.id }],
};
const client = {
  id: 'account-fixture',
  clientId: 'client-fixture',
  fullName: 'Cliente de prueba',
  email: 'client@example.test',
  phone: '+51 900 000 000',
  role: 'cliente',
};

async function json(route: Route, body: unknown, status = 200) {
  await route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
}

async function mockCustomerApi(page: Page) {
  const appointments: Array<Record<string, unknown>> = [];
  const registrationCalls: Record<string, unknown>[] = [];
  const bookingCalls: Record<string, unknown>[] = [];
  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname === '/api/publico/productos') return json(route, []);
    if (url.pathname === '/api/publico/servicios') return json(route, [service]);
    if (url.pathname === '/api/publico/profesionales') return json(route, [professional]);
    if (url.pathname === '/api/identidad/clientes/registro') {
      registrationCalls.push(JSON.parse(request.postData() ?? '{}'));
      return json(route, client, 201);
    }
    if (url.pathname === '/api/identidad/sesiones')
      return json(route, { accessToken: 'mock-client-token', user: client });
    if (url.pathname === '/api/identidad/perfil') return json(route, client);
    if (url.pathname === '/api/citas/mias' && request.method() === 'POST') {
      bookingCalls.push(JSON.parse(request.postData() ?? '{}'));
      appointments.push({
        id: 'appointment-fixture',
        fechaHora: bookingCalls.at(-1)?.fechaHora,
        estado: 'pendiente',
        nombreServicio: service.nombre,
        nombreProfesional: professional.nombre,
        precio: service.precio,
        duracionMinutos: service.duracionMinutos,
      });
      return json(route, { id: 'appointment-fixture', estado: 'pendiente' }, 201);
    }
    if (url.pathname === '/api/citas/mias') return json(route, { items: appointments });
    if (url.pathname.endsWith('/disponibilidad')) {
      return json(route, {
        profesionalId: professional.id,
        servicioId: service.id,
        fecha: url.searchParams.get('fecha'),
        slots: [{ inicio: '09:00', fin: '09:30' }],
      });
    }
    return json(route, { items: [] });
  });
  return { registrationCalls, bookingCalls };
}

for (const viewport of viewports) {
  test(`El catálogo independiente conserva categoría y servicio al reservar en ${viewport.name}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    const bookingCalls: Record<string, unknown>[] = [];
    await page.route('**/api/**', async (route) => {
      const url = new URL(route.request().url());
      if (url.pathname === '/api/publico/servicios') return json(route, haircutModels);
      if (url.pathname === '/api/publico/profesionales') return json(route, []);
      if (url.pathname === '/api/publico/productos') return json(route, []);
      if (url.pathname === '/api/citas/mias' && route.request().method() === 'POST') {
        bookingCalls.push(JSON.parse(route.request().postData() ?? '{}'));
        return json(route, { id: 'should-not-be-created', estado: 'pendiente' }, 201);
      }
      return json(route, { items: [] });
    });
    const consoleErrors: string[] = [];
    page.on('pageerror', (error) => consoleErrors.push(error.message));
    await page.goto('/');
    await expect(page.getByRole('link', { name: 'Cortes de cabello' })).toHaveAttribute(
      'href',
      '/catalogo-cortes',
    );
    await expect(
      page.getByRole('link', { name: 'Ver servicio: Cortes para damas' }),
    ).toHaveAttribute('href', '/catalogo-cortes?categoria=damas');
    await expect(
      page.getByRole('link', { name: 'Ver servicio: Cortes para niños' }),
    ).toHaveAttribute('href', '/catalogo-cortes?categoria=ninos');

    await page.goto('/catalogo-cortes?categoria=damas');
    await expect(page.getByRole('heading', { name: 'Catálogo de cortes' })).toBeVisible();
    await expect(page.locator('.haircut-page-brand')).toHaveAttribute('href', '/');
    await expect(page.getByRole('link', { name: 'Volver a Barbers Shop Camila' })).toHaveAttribute(
      'href',
      '/',
    );
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
    await expect(page.getByRole('button', { name: 'Damas', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page.getByText('Corte damas prueba')).toBeVisible();
    await expect(page.getByText('Descripción damas')).toBeVisible();
    await expect(page.getByText(/S\/\s*35\.00/)).toBeVisible();
    await expect(page.getByRole('img', { name: 'Foto damas' })).toHaveAttribute(
      'src',
      '/services/damas.jpg',
    );
    await page.getByRole('button', { name: 'Reservar este corte' }).click();
    await expect(page).toHaveURL(/\/reservar\?servicioId=cut-women#reservas$/);
    await expect(page.locator('#reservas select').first()).toHaveValue('cut-women');
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
    await expect(
      page.getByRole('link', { name: /Volver al inicio|Inicio|Barbers Shop Camila/ }).first(),
    ).toHaveAttribute('href', '/');
    expect(bookingCalls).toHaveLength(0);
    expect(consoleErrors).toEqual([]);
  });

  test(`Registro, selección de horario y solicitud de cita funcionan en ${viewport.name}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    const { registrationCalls, bookingCalls } = await mockCustomerApi(page);
    const consoleErrors: string[] = [];
    page.on('pageerror', (error) => consoleErrors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') consoleErrors.push(message.text());
    });
    await page.goto('/');
    await page.locator('.neon-login').click();
    await page.getByRole('button', { name: /Primera vez/ }).click();
    await page.getByLabel('Nombres').fill('Cliente');
    await page.getByLabel('Apellidos').fill('Prueba');
    await page.getByLabel('DNI').fill('01234567');
    await page.getByLabel('Celular').fill('+51 900 000 000');
    await page.getByLabel('Correo electrónico').fill(client.email);
    await page.getByLabel('Contraseña', { exact: true }).fill('Test123!');
    await page.getByLabel('Confirmar contraseña').fill('Test123!');
    await page.getByRole('button', { name: /^Crear cuenta/ }).click();
    await expect(page.getByText('¡Registro exitoso! Tu cuenta fue creada.')).toBeVisible();
    await expect.poll(() => registrationCalls.length).toBe(1);

    const booking = page.locator('#reservas');
    await expect(booking).toBeVisible();
    await booking.locator('select').nth(0).selectOption(service.id);
    await booking.locator('select').nth(1).selectOption(professional.id);
    const date = booking.locator('input[type="date"]');
    await expect(date).toHaveAttribute('required', '');
    await expect(date).not.toHaveAttribute('min', '');
    await page.getByRole('button', { name: /Ver horarios/ }).click();
    await page.getByRole('button', { name: '09:00' }).click();
    await page.getByRole('button', { name: /Confirmar cita/ }).click();
    await expect(page.getByRole('status').filter({ hasText: 'RESERVA EXITOSA' })).toBeVisible();
    await expect(page.getByRole('link', { name: /Ir directamente a Mis citas/ })).toHaveAttribute(
      'href',
      '#mi-cuenta',
    );
    await expect.poll(() => bookingCalls.length).toBe(1);
    expect(bookingCalls[0]).toMatchObject({
      profesionalId: professional.id,
      servicioId: service.id,
    });
    expect(String(bookingCalls[0]?.fechaHora)).toMatch(/T14:00:00\.000Z$/);
    await expect(
      page.locator('.customer-appointments-card article').getByText(/^pendiente/),
    ).toBeVisible();
    expect(consoleErrors).toEqual([]);
  });

  test(`Administración puede ver, confirmar y consultar una solicitud en ${viewport.name}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    const future = new Date(Date.now() + 86_400_000).toISOString();
    const appointment: Record<string, any> = {
      id: 'appointment-fixture',
      cliente: { id: 'client-fixture', nombres: 'Cliente', apellidos: 'Prueba' },
      profesional: { id: professional.id, nombre: professional.nombre },
      servicio: { id: service.id, nombre: service.nombre },
      fechaHora: future,
      estado: 'pendiente',
      precio: '25.00',
      duracionMinutos: 30,
      notas: 'Nota simulada',
    };
    const rejectedAppointment = {
      ...appointment,
      id: 'rejected-fixture',
      cliente: { id: 'client-2', nombres: 'Otra', apellidos: 'Prueba' },
    };
    const appointments = [appointment, rejectedAppointment];
    const status: Record<string, string> = {
      [appointment.id]: 'pendiente',
      [rejectedAppointment.id]: 'pendiente',
    };
    await page.addInitScript(() => localStorage.setItem('barbers-token', 'mock-admin-token'));
    await page.route('**/api/**', async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.pathname === '/api/identidad/perfil') return json(route, { role: 'admin' });
      if (url.pathname === '/api/clientes') return json(route, { items: [], paginas: 0 });
      if (url.pathname === '/api/profesionales') return json(route, []);
      if (url.pathname === '/api/servicios') return json(route, { items: [], paginas: 0 });
      const action = url.pathname.match(/^\/api\/citas\/([^/]+)\/(confirmar|cancelar)$/);
      if (action && request.method() === 'PATCH') {
        status[action[1]!] = action[2] === 'confirmar' ? 'confirmada' : 'cancelada';
        const row = appointments.find((item) => item.id === action[1]);
        return json(route, { ...row, estado: status[action[1]!] });
      }
      const detail = url.pathname.match(/^\/api\/citas\/([^/]+)$/);
      if (detail) {
        const row = appointments.find((item) => item.id === detail[1]);
        return json(route, { ...row, estado: status[detail[1]!] });
      }
      if (url.pathname === '/api/citas' && url.searchParams.get('estado') === 'pendiente') {
        const items = appointments
          .filter((row) => status[row.id] === 'pendiente')
          .map((row) => ({ ...row, estado: status[row.id] }));
        return json(route, { items, paginas: items.length ? 1 : 0, total: items.length });
      }
      if (url.pathname === '/api/citas' && url.searchParams.get('estado') === 'confirmada') {
        const items = appointments
          .filter((row) => status[row.id] === 'confirmada')
          .map((row) => ({ ...row, estado: status[row.id] }));
        return json(route, { items, paginas: items.length ? 1 : 0, total: items.length });
      }
      if (url.pathname === '/api/citas') return json(route, { items: [], paginas: 0, total: 0 });
      return json(route, {});
    });
    const consoleErrors: string[] = [];
    page.on('pageerror', (error) => consoleErrors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') consoleErrors.push(message.text());
    });
    await page.goto('/agenda');
    await expect(page.getByText('Cliente Prueba')).toBeVisible();
    await page.getByRole('button', { name: 'Ver detalles' }).first().click();
    await expect(page.getByRole('dialog')).toContainText('Nota simulada');
    await page.getByRole('dialog').getByRole('button', { name: 'Cerrar detalles' }).last().click();
    await page.getByRole('button', { name: 'Confirmar cita' }).first().click();
    await expect(page.getByText('Cita confirmada.')).toBeVisible();
    await expect(page.getByText('CONFIRMADA', { exact: true })).toBeVisible();
    page.on('dialog', (dialog) => void dialog.accept());
    await page.getByRole('button', { name: 'Rechazar solicitud' }).click();
    await expect(page.getByText('Solicitud rechazada y cita cancelada.')).toBeVisible();
    await expect(page.getByText('No hay solicitudes pendientes vigentes.')).toBeVisible();
    expect(consoleErrors).toEqual([]);
  });
}
