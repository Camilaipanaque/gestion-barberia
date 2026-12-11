import { expect, test } from '@playwright/test';

test.describe('Flujos de interfaz de Barbers Camila', () => {
  test('permite agregar un artículo y vaciar la venta en el punto de venta', async ({ page }) => {
    await page.goto('/ventas');

    await expect(page.getByText('Tu venta está vacía')).toBeVisible();
    await page.locator('.catalog-card').first().click();
    await expect(page.getByText('1 artículo', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /Conectar para cobrar/ })).toBeEnabled();

    await page.getByRole('button', { name: 'Vaciar' }).click();
    await expect(page.getByText('Tu venta está vacía')).toBeVisible();
  });

  test('permite registrar una ficha profesional desde la pantalla de administración', async ({
    page,
  }) => {
    const saved: Array<{ url: string; body: unknown }> = [];
    await mockProfessionalApi(page, saved);
    await page.goto('/profesionales');

    await page.getByRole('button', { name: /Agregar profesional/ }).click();
    await expect(page.getByRole('heading', { name: 'Nuevo profesional' })).toBeVisible();
    await page.getByLabel('Nombre completo').fill('Camila Test');
    await page.getByLabel('Especialidad').fill('Cortes clásicos');
    await page.getByLabel('Descripción').fill('Especialista en cortes clásicos.');
    await page.getByRole('button', { name: /Guardar registro/ }).click();

    await expect(page.getByRole('heading', { name: 'Nuevo profesional' })).toBeHidden();
    await expect(page.getByText('Registro guardado correctamente.')).toBeVisible();
    expect(saved).toContainEqual({
      url: '/api/profesionales',
      body: {
        nombre: 'Camila Test',
        especialidad: 'Cortes clásicos',
        descripcion: 'Especialista en cortes clásicos.',
      },
    });
  });

  test('permite agregar un turno y guardar el horario semanal de un profesional', async ({
    page,
  }) => {
    const saved: Array<{ url: string; body: unknown }> = [];
    await mockProfessionalApi(page, saved);
    await page.goto('/profesionales');

    await page.getByRole('button', { name: 'Configurar horarios' }).click();
    await expect(page.getByRole('heading', { name: 'Horario semanal' })).toBeVisible();
    await expect(page.locator('.professional-hour-row')).toHaveCount(1);
    await page.getByRole('button', { name: /Agregar turno/ }).click();
    await expect(page.locator('.professional-hour-row')).toHaveCount(2);
    await page.getByRole('button', { name: /Revisar citas futuras/ }).click();
    await expect(
      page.getByRole('heading', { name: 'Confirma el nuevo horario semanal' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Confirmar y guardar horario' }).click();

    await expect(page.getByRole('heading', { name: 'Horario semanal', exact: true })).toBeHidden();
    await expect(
      page.getByRole('dialog', { name: 'Confirma el nuevo horario semanal' }),
    ).toBeHidden();
    await expect(
      page
        .getByRole('status')
        .filter({ hasText: 'Horario semanal actualizado. Las citas existentes se conservaron.' }),
    ).toBeVisible();
    expect(saved).toContainEqual({
      url: '/api/profesionales/professional-test-id/horarios',
      body: {
        horarios: [
          { diaSemana: 1, inicio: '09:00', fin: '17:00' },
          { diaSemana: 1, inicio: '09:00', fin: '18:00' },
        ],
        tokenConfirmacion: 'schedule-confirmation-test-token',
      },
    });
  });
});

async function mockProfessionalApi(
  page: import('@playwright/test').Page,
  saved: Array<{ url: string; body: unknown }>,
) {
  await page.addInitScript(() => localStorage.setItem('barbers-token', 'browser-test-token'));
  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const method = request.method();
    let result: unknown = {};

    if (url.pathname === '/api/identidad/perfil') {
      result = { id: 'admin-test-id', email: 'admin.test@barbers.local', role: 'admin' };
    } else if (url.pathname === '/api/profesionales' && method === 'GET') {
      result = [
        {
          id: 'professional-test-id',
          usuario: { fullName: 'Camila Test' },
          especialidad: 'Barbería',
          descripcion: '',
          activo: true,
          servicios: [],
        },
      ];
    } else if (url.pathname === '/api/servicios') {
      result = { items: [] };
    } else if (
      url.pathname === '/api/profesionales/professional-test-id/horarios/previsualizar' &&
      method === 'POST'
    ) {
      result = { citasAfectadas: [], tokenConfirmacion: 'schedule-confirmation-test-token' };
    } else if (
      url.pathname === '/api/profesionales/professional-test-id/horarios' &&
      method === 'GET'
    ) {
      result = [{ diaSemana: 1, inicio: '09:00:00', fin: '17:00:00' }];
    } else if (
      (url.pathname === '/api/profesionales' && method === 'POST') ||
      (url.pathname === '/api/profesionales/professional-test-id/horarios' && method === 'PUT')
    ) {
      saved.push({ url: url.pathname, body: request.postDataJSON() });
      result = { id: 'professional-test-id' };
    }

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(result),
    });
  });
}
