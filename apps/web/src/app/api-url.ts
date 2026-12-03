const configuredBase = import.meta.env.VITE_API_BASE_URL?.trim();
const apiBase = (configuredBase || '/api').replace(/\/+$/, '') || '/api';

/** Resolves API routes against VITE_API_BASE_URL and keeps the `/api` proxy locally. */
export function apiUrl(path: string): string {
  if (!path.startsWith('/api/')) return path;
  return `${apiBase}${path.slice('/api'.length)}`;
}

/** API images use the backend origin; static frontend assets remain same-origin. */
export function apiAssetUrl(path: string): string {
  return path.startsWith('/api/') ? apiUrl(path) : path;
}
