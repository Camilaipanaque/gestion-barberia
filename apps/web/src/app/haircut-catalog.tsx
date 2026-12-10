import { useState } from 'react';
import { CatalogDialog } from './catalog-dialog';
import { apiAssetUrl } from './api-url';
import './haircut-catalog.css';

export type HaircutCatalogModel = {
  id: string;
  nombre: string;
  descripcion: string | null;
  precio: string;
  categoria: string;
  duracionMinutos?: number;
  publico?: string | null;
  imagen?: string | null;
  imagenAlt?: string | null;
  activo?: boolean;
};
const audiences = [
  ['caballeros', 'Caballeros'],
  ['damas', 'Damas'],
  ['ninos', 'Niños'],
] as const;
const soles = new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' });

function ModelPhoto({ model }: { model: HaircutCatalogModel }) {
  const [failed, setFailed] = useState(false);
  const valid =
    model.imagen &&
    /^(?:\/services\/[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp|avif)|\/api\/publico\/servicios\/imagenes\/[0-9a-f-]{36}\.(jpg|png|webp))$/.test(
      model.imagen,
    );
  return valid && !failed ? (
    <img
      src={apiAssetUrl(model.imagen!)}
      alt={model.imagenAlt || model.nombre}
      loading="lazy"
      width={600}
      height={700}
      onError={() => setFailed(true)}
    />
  ) : (
    <img
      src="/services/corte-predeterminado.svg"
      alt={`Fotografía pendiente: ${model.nombre}`}
      loading="lazy"
      width={600}
      height={700}
    />
  );
}

export function HaircutCatalog({
  services,
  loading,
  error,
  onSelect,
  onRetry,
  initialAudience = 'todos',
}: {
  services: HaircutCatalogModel[];
  loading: boolean;
  error: string;
  onSelect: (id: string) => void;
  onRetry: () => void;
  initialAudience?: string;
}) {
  const [audience, setAudience] = useState(initialAudience);
  const [detailId, setDetailId] = useState<string | null>(null);
  const cuts = services.filter(
    (service) =>
      service.categoria === 'corte' &&
      service.activo !== false &&
      audiences.some(([key]) => key === service.publico),
  );
  const models = cuts.filter((service) => audience === 'todos' || service.publico === audience);
  const detail = cuts.find((model) => model.id === detailId);
  const audienceName = (model: HaircutCatalogModel) =>
    audiences.find(([key]) => key === model.publico)?.[1] ?? 'Sin clasificar';
  const reserve = (id: string) => {
    setDetailId(null);
    onSelect(id);
  };
  return (
    <section id="catalogo-cortes" className="haircut-catalog" aria-labelledby="haircut-heading">
      <span className="customer-eyebrow">ELIGE TU PRÓXIMO LOOK</span>
      <h2 id="haircut-heading">Catálogo de cortes</h2>
      <p>Encuentra tu modelo y continúa con la reserva de tu cita.</p>
      <div className="haircut-filters" aria-label="Categorías de cortes">
        {[['todos', 'Todos'], ...audiences].map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-pressed={audience === key}
            onClick={() => setAudience(key)}
          >
            {label}
          </button>
        ))}
      </div>
      {loading ? (
        <p role="status">Cargando modelos…</p>
      ) : error ? (
        <div role="alert">
          <p>{error}</p>
          <button onClick={onRetry}>Reintentar</button>
        </div>
      ) : models.length === 0 ? (
        <p className="haircut-empty" role="status">
          {cuts.length === 0
            ? 'Todavía no hay modelos de corte publicados. Consulta con el salón mientras prepara su catálogo.'
            : 'Todavía no hay modelos publicados en esta categoría. Consulta Todos para ver los cortes disponibles.'}
        </p>
      ) : (
        <div className="haircut-grid">
          {models.map((model) => (
            <article className="haircut-card" key={model.id}>
              <button
                type="button"
                className="haircut-photo haircut-photo-button"
                aria-label={`Ver fotografía y detalles de ${model.nombre}`}
                onClick={() => setDetailId(model.id)}
              >
                <ModelPhoto key={model.imagen} model={model} />
              </button>
              <div className="haircut-card-body">
                <span className="haircut-audience">{audienceName(model)}</span>
                <h3>{model.nombre}</h3>
                <p>{model.descripcion || 'Descripción pendiente de completar por el salón.'}</p>
                <strong>{soles.format(Number(model.precio))}</strong>
                <button
                  type="button"
                  className="haircut-details-button"
                  onClick={() => setDetailId(model.id)}
                >
                  Ver detalles
                </button>
                <button type="button" onClick={() => reserve(model.id)}>
                  Reservar este corte <span aria-hidden="true">→</span>
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
      {detail && (
        <CatalogDialog titleId="cut-detail-title" onClose={() => setDetailId(null)}>
          <div className="haircut-photo">
            <ModelPhoto key={detail.imagen} model={detail} />
          </div>
          <span className="haircut-audience">{audienceName(detail)}</span>
          <h2 id="cut-detail-title">{detail.nombre}</h2>
          <p>{detail.descripcion || 'Descripción pendiente de completar por el salón.'}</p>
          <p>{detail.duracionMinutos ? `Duración: ${detail.duracionMinutos} minutos` : ''}</p>
          <strong>{soles.format(Number(detail.precio))}</strong>
          <button type="button" onClick={() => reserve(detail.id)}>
            Reservar
          </button>
        </CatalogDialog>
      )}
    </section>
  );
}
