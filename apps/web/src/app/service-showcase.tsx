import { useState } from 'react';
import './service-showcase.css';

export const serviceFamilies = [
  {
    key: 'caballeros',
    name: 'Cortes modernos de caballeros',
    image: 'caballeros.jpg',
    alt: 'Barbero realizando un corte masculino con máquina en un salón',
    description: 'Líneas definidas y un look con personalidad.',
    pattern: /corte.*(caballero|hombre|masculino|moderno)|fade|degradado/,
  },
  {
    key: 'damas',
    name: 'Cortes para damas',
    image: 'damas.jpg',
    alt: 'Estilista cortando con tijeras el cabello de una mujer',
    description: 'Forma, movimiento y un estilo que te representa.',
    pattern: /corte.*(dama|mujer|femenino)|bob|pixie/,
  },
  {
    key: 'ninos',
    name: 'Cortes para niños',
    image: 'ninos.jpg',
    alt: 'Barbero cortando el cabello de un niño en una barbería',
    description: 'Pequeños cambios, mucha personalidad.',
    pattern: /corte.*(nino|infantil)|corte infantil/,
  },
  {
    key: 'barberia',
    name: 'Barbería',
    image: 'barberia.jpg',
    alt: 'Detalle de un afeitado de barba con navaja profesional',
    description: 'El detalle que define tu barba y tu estilo.',
    pattern: /barba|afeitado|barberia/,
  },
  {
    key: 'peinados',
    name: 'Peinados',
    image: 'peinados.jpg',
    alt: 'Profesional peinando el cabello de una clienta con una tenaza',
    description: 'Tu toque especial para cada ocasión.',
    pattern: /peinado|recogido|trenza|brushing/,
  },
  {
    key: 'manicure-pedicure',
    name: 'Manicure y pedicure',
    image: 'manicure-pedicure.jpg',
    alt: 'Aplicación de esmalte transparente durante una manicure',
    description: 'Detalles cuidados para manos y pies.',
    pattern: /manicur|pedicur|unas|esmalta/,
  },
  {
    key: 'faciales',
    name: 'Tratamientos faciales',
    image: 'faciales.jpg',
    alt: 'Profesional aplicando un tratamiento facial a una clienta',
    description: 'Un momento dedicado al cuidado de tu rostro.',
    pattern: /facial|limpieza.*(rostro|cutis)|cutis/,
  },
  {
    key: 'capilares',
    name: 'Tratamientos capilares',
    image: 'capilares.jpg',
    alt: 'Lavado y cuidado del cabello en el lavacabezas de un salón',
    description: 'Cuidado para el cabello, de raíz a puntas.',
    pattern: /capilar|hidratacion|keratina|nutricion|reconstruccion/,
  },
  {
    key: 'tintes',
    name: 'Tintes',
    image: 'tintes.jpg',
    alt: 'Aplicación de tinte con brocha sobre cabello rizado',
    description: 'Color que acompaña tu personalidad.',
    pattern: /tinte|coloracion|balayage|mechas|decoloracion/,
  },
  {
    key: 'ondulaciones',
    name: 'Ondulaciones',
    image: 'ondulaciones.jpg',
    alt: 'Estilista creando ondas en el cabello con una tenaza',
    description: 'Textura y movimiento para renovar tu look.',
    pattern: /ondula|permanente|rizado|ondas/,
  },
  {
    key: 'cejas',
    name: 'Perfilación de cejas',
    image: 'cejas.jpg',
    alt: 'Perfilación de cejas con hilo en un salón de belleza',
    description: 'Un detalle que enmarca tu mirada.',
    pattern: /ceja/,
  },
] as const;

export type ServiceFamily = (typeof serviceFamilies)[number];
export const normalizeServiceName = (name: string) =>
  name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
const haircutCategory = (key: string) =>
  ['caballeros', 'damas', 'ninos'].includes(key) ? key : null;

function ServicePhoto({ family }: { family: ServiceFamily }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className={`showcase-photo showcase-photo-${family.key}`}>
      {failed ? (
        <div
          className="showcase-photo-missing"
          role="img"
          aria-label={`Fotografía no disponible: ${family.name}`}
        >
          <span aria-hidden="true">✦</span>
          <small>Fotografía no disponible</small>
        </div>
      ) : (
        <img
          src={`/services/${family.image}`}
          alt={family.alt}
          width="900"
          height="600"
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
        />
      )}
    </div>
  );
}

export function FeaturedServices() {
  return (
    <section className="home-featured-services" aria-labelledby="featured-services-title">
      <div className="showcase-heading">
        <div>
          <span className="customer-eyebrow">INSPÍRATE PARA TU PRÓXIMA VISITA</span>
          <h2 id="featured-services-title">Pequeños detalles. Grandes cambios.</h2>
        </div>
        <a href="#servicios">
          Explora los servicios <span aria-hidden="true">↗</span>
        </a>
      </div>
      <div className="showcase-featured-grid">
        {['peinados', 'manicure-pedicure', 'caballeros'].map((key) => {
          const family = serviceFamilies.find((item) => item.key === key)!;
          return (
            <article className="showcase-featured-card" key={key}>
              <ServicePhoto family={family} />
              <div className="showcase-featured-copy">
                <small>ESTILO & CUIDADO</small>
                <h3>{family.name}</h3>
                <a
                  href={
                    family.key === 'caballeros'
                      ? '/catalogo-cortes?categoria=caballeros'
                      : `#servicio-${family.key}`
                  }
                  aria-label={`Explorar ${family.name}`}
                >
                  Descubre más <span aria-hidden="true">↗</span>
                </a>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

export function ServiceShowcase({ onSelect }: { onSelect: (family: ServiceFamily) => void }) {
  return (
    <>
      <div className="showcase-services-grid">
        {serviceFamilies.map((family) => (
          <article className="showcase-service-card" id={`servicio-${family.key}`} key={family.key}>
            <ServicePhoto family={family} />
            <div className="showcase-service-copy">
              <h3>{family.name}</h3>
              <p>{family.description}</p>
              <a
                className="showcase-service-link"
                href={
                  haircutCategory(family.key)
                    ? `/catalogo-cortes?categoria=${haircutCategory(family.key)}`
                    : '#catalogo-servicios'
                }
                onClick={() => {
                  if (!haircutCategory(family.key)) onSelect(family);
                }}
                aria-label={`Ver servicio: ${family.name}`}
              >
                Ver servicio <span aria-hidden="true">↗</span>
              </a>
            </div>
          </article>
        ))}
      </div>
      <p className="showcase-photo-note">
        Fotografías de referencia; no representan resultados del salón. La disponibilidad y los
        precios se consultan en el catálogo publicado.{' '}
        <a href="/services/credits.json" target="_blank" rel="noreferrer">
          Créditos y licencia de las fotografías
        </a>
        .
      </p>
    </>
  );
}
