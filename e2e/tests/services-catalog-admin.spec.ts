import { expect, test, type Route } from '@playwright/test';

const services = [
  ['d1000000-0000-4000-8000-000000000002', 'Barbería', 20, 25, 'barba', true],
  ['b401bc3e-d3a9-11f1-9ed6-acf466282c47', 'Cortes modernos de caballeros', 20, 20, 'corte', true],
  ['b401e1a1-d3a9-11f1-9ed6-acf466282c47', 'Cortes para damas', 15, 20, 'corte', true],
  ['6c8cd13a-aa47-4563-9354-5d4c6e365105', 'Cortes para niños', 15, 30, 'corte', true],
  ['b4022513-d3a9-11f1-9ed6-acf466282c47', 'Peinados', 50, 50, 'otro', true],
  ['b4023eec-d3a9-11f1-9ed6-acf466282c47', 'Manicure y pedicure', 30, 40, 'tratamiento', true],
  ['b40250f2-d3a9-11f1-9ed6-acf466282c47', 'Tratamientos faciales', 35, 60, 'tratamiento', true],
  ['b4026596-d3a9-11f1-9ed6-acf466282c47', 'Tratamientos capilares', 30, 60, 'tratamiento', true],
  ['b4028171-d3a9-11f1-9ed6-acf466282c47', 'Tintes', 50, 60, 'coloracion', true],
  ['b4029744-d3a9-11f1-9ed6-acf466282c47', 'Ondulaciones', 35, 60, 'tratamiento', true],
  ['b402ab39-d3a9-11f1-9ed6-acf466282c47', 'Perfilación de cejas', 10, 10, 'tratamiento', true],
  ['d1000000-0000-4000-8000-000000000001', 'Corte demo clásico', 25, 30, 'corte', false],
  ['d1000000-0000-4000-8000-000000000003', 'Corte y barba demo', 38, 50, 'paquete', false],
  ['9a2ebd25-4fe5-424d-bf46-4ff327db80d4', 'hhhh', 5, 30, 'corte', false],
].map(([id, nombre, precio, duracionMinutos, categoria, activo]) => ({
  id,
  nombre,
  precio: String(precio),
  duracionMinutos,
  categoria,
  activo,
  descripcion: 'Registro simulado para verificar la lista administrativa.',
  publico: null,
  imagen: null,
  imagenAlt: null,
}));

async function json(route: Route, body: unknown) {
  await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
}

for (const viewport of [
  { name: 'escritorio', width: 1440, height: 900 },
  { name: 'móvil', width: 390, height: 844 },
]) {
  test(`Administración muestra los 11 servicios y conserva el historial en ${viewport.name}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await page.addInitScript(() => localStorage.setItem('barbers-token', 'admin-test-token'));
    await page.route('**/api/**', async (route) => {
      const url = new URL(route.request().url());
      if (url.pathname === '/api/identidad/perfil') return json(route, { role: 'admin' });
      if (url.pathname === '/api/servicios')
        return json(route, { items: services, pagina: 1, paginas: 1, total: services.length });
      return json(route, { items: [] });
    });

    const pageErrors: string[] = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    await page.goto('/servicios');
    await expect(page.getByRole('heading', { name: 'Catálogo de servicios' })).toBeVisible();
    await expect(page.locator('.modules-table-wrap tbody tr')).toHaveCount(14);
    for (const name of services.slice(0, 11).map((service) => service.nombre)) {
      await expect(page.getByText(name, { exact: true })).toBeVisible();
    }
    await expect(page.getByText('Corte demo clásico', { exact: true })).toBeVisible();
    await expect(page.getByText('Corte y barba demo', { exact: true })).toBeVisible();
    await expect(page.getByText('hhhh', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Editar servicio' })).toHaveCount(14);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
    expect(pageErrors).toEqual([]);
  });
}

test('La portada usa el catálogo sembrado por la API y bloquea horarios sin profesional asignado', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const serviceResponsePromise = page.waitForResponse(
    (response) => response.url().includes('/api/publico/servicios') && response.ok(),
  );
  await page.goto('/');
  const serviceResponse = await serviceResponsePromise;
  const publicServices = (await serviceResponse.json()) as Array<{ id: string; nombre: string }>;
  expect(publicServices.map((service) => service.nombre)).toEqual([
    'Corte clásico',
    'Corte y barba',
    'Perfilado de barba',
  ]);

  const serviceSelect = page.locator('#reservas select').nth(0);
  await expect(serviceSelect.locator('option')).toHaveCount(4);
  for (const name of publicServices.map((service) => service.nombre)) {
    await expect(serviceSelect.locator('option').filter({ hasText: name })).toHaveCount(1);
  }

  const womenCut = publicServices.find((service) => service.nombre === 'Corte clásico');
  expect(womenCut).toBeTruthy();
  await serviceSelect.selectOption(womenCut!.id);
  const professionalSelect = page.locator('#reservas select').nth(1);
  await expect(professionalSelect).toBeDisabled();
  await expect(professionalSelect).toContainText('Sin profesionales disponibles');
  await expect(page.getByRole('button', { name: /Ver horarios/ })).toBeDisabled();
});
