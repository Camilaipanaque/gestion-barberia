import { useEffect, useState } from 'react';
import { HaircutCatalog, type HaircutCatalogModel } from './haircut-catalog';
import { publicCatalog } from './customer-http';
import './haircut-catalog-page.css';

export function HaircutCatalogPage() {
  const requestedAudience = new URLSearchParams(window.location.search).get('categoria');
  const initialAudience = ['caballeros', 'damas', 'ninos'].includes(requestedAudience ?? '')
    ? requestedAudience!
    : 'todos';
  const [cuts, setCuts] = useState<HaircutCatalogModel[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    publicCatalog<HaircutCatalogModel>('/api/publico/servicios')
      .then((services) => {
        if (active) setCuts(services);
      })
      .catch((reason) => {
        if (active)
          setError(reason instanceof Error ? reason.message : 'No se pudo cargar el catálogo.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reload]);

  return (
    <main className="haircut-page">
      <header className="haircut-page-header">
        <a className="haircut-page-brand" href="/">
          B.{' '}
          <span>
            BARBERS SHOP <b>CAMILA</b>
          </span>
        </a>
        <a className="haircut-page-booking" href="/#reservas">
          Reservar una cita <span aria-hidden="true">→</span>
        </a>
      </header>
      <HaircutCatalog
        services={cuts}
        loading={loading}
        error={error}
        initialAudience={initialAudience}
        onRetry={() => setReload((value) => value + 1)}
        onSelect={(id) => {
          window.location.assign(`/reservar?servicioId=${encodeURIComponent(id)}#reservas`);
        }}
      />
      <footer className="haircut-page-footer">
        <a href="/">Volver a Barbers Shop Camila</a>
      </footer>
    </main>
  );
}
