import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('API URL configuration', () => {
  it('keeps API requests on the Vite /api proxy by default', async () => {
    vi.stubEnv('VITE_API_BASE_URL', '/api');
    const { apiUrl, apiAssetUrl } = await import('./api-url');

    expect(apiUrl('/api/identidad/sesiones')).toBe('/api/identidad/sesiones');
    expect(apiAssetUrl('/services/barberia.jpg')).toBe('/services/barberia.jpg');
  });

  it('resolves API requests and dynamic images against the configured backend', async () => {
    vi.stubEnv('VITE_API_BASE_URL', 'https://gestion-barberia-production.up.railway.app/api/');
    const { apiUrl, apiAssetUrl } = await import('./api-url');

    expect(apiUrl('/api/publico/servicios')).toBe(
      'https://gestion-barberia-production.up.railway.app/api/publico/servicios',
    );
    expect(apiAssetUrl('/api/publico/servicios/imagenes/photo.jpg')).toBe(
      'https://gestion-barberia-production.up.railway.app/api/publico/servicios/imagenes/photo.jpg',
    );
    expect(apiAssetUrl('/services/barberia.jpg')).toBe('/services/barberia.jpg');
  });
});
