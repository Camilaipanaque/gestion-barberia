import { apiUrl } from './api-url';

export class CustomerHttpError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export async function customerRequest<T>(
  path: string,
  init: RequestInit = {},
  token = '',
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(apiUrl(path), {
      ...init,
      signal: init.signal ?? AbortSignal.timeout(15000),
      headers: { ...(init.headers ?? {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    });
  } catch {
    throw new CustomerHttpError(
      'La solicitud tardó demasiado o no pudimos conectar con el servidor. Intenta nuevamente en unos momentos.',
      0,
    );
  }
  const result = await response.json().catch(() => null);
  if (!response.ok) {
    const message =
      response.status >= 500
        ? 'El servicio no está disponible temporalmente. Intenta nuevamente en unos momentos.'
        : Array.isArray(result?.message)
          ? result.message.filter((value: unknown) => typeof value === 'string').join(' ')
          : typeof result?.message === 'string'
            ? result.message
            : 'No se pudo completar la solicitud.';
    throw new CustomerHttpError(message, response.status);
  }
  if (result === null && response.status !== 204)
    throw new CustomerHttpError(
      'El servidor devolvió una respuesta no válida. Intenta nuevamente.',
      response.status,
    );
  return result as T;
}

export async function publicCatalog<T>(path: string): Promise<T[]> {
  const result = await customerRequest<unknown>(path);
  if (!Array.isArray(result))
    throw new CustomerHttpError(
      'No se pudo interpretar el catálogo del servidor. Intenta nuevamente.',
      200,
    );
  return result as T[];
}
