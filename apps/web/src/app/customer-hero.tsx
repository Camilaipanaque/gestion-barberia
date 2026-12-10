import type { ReactNode } from 'react';
import './customer-hero.css';

type IconName =
  | 'home'
  | 'cut'
  | 'calendar'
  | 'shop'
  | 'people'
  | 'promotion'
  | 'user'
  | 'beard'
  | 'nails'
  | 'face'
  | 'hair'
  | 'dryer'
  | 'waves'
  | 'dye'
  | 'brow';

function HeroIcon({ name }: { name: IconName }) {
  const shapes: Record<IconName, ReactNode> = {
    home: (
      <>
        <path d="m3 10 9-8 9 8M5 9v12h5v-7h4v7h5V9" />
      </>
    ),
    cut: (
      <>
        <circle cx="6" cy="18" r="3" />
        <circle cx="18" cy="18" r="3" />
        <path d="m8 16 11-13M16 16 5 3M12 11l1 1" />
      </>
    ),
    calendar: (
      <>
        <rect x="3" y="5" width="18" height="16" rx="2" />
        <path d="M7 2v6M17 2v6M3 10h18M7 14h3M14 14h3M7 17h3" />
      </>
    ),
    shop: (
      <>
        <path d="M2 3h3l3 13h11l3-10H6M9 20h.01M18 20h.01" />
        <circle cx="9" cy="20" r="1" />
        <circle cx="18" cy="20" r="1" />
      </>
    ),
    people: (
      <>
        <circle cx="9" cy="7" r="3" />
        <circle cx="18" cy="8" r="2.5" />
        <path d="M2 21v-4a7 7 0 0 1 14 0v4ZM16 13a5 5 0 0 1 6 5v3h-3" />
      </>
    ),
    promotion: (
      <>
        <path d="m3 9 17-6v17L3 14ZM6 15l2 7h4l-2-6M3 9H1v5h2M20 9h3M20 14h3" />
      </>
    ),
    user: (
      <>
        <circle cx="12" cy="6" r="4" />
        <path d="M4 22v-3a8 8 0 0 1 16 0v3" />
      </>
    ),
    beard: (
      <>
        <path d="M5 12V8a7 7 0 0 1 14 0v4M5 10l2-2 5 2 5-2 2 2M5 12v4l3 5 4 2 4-2 3-5v-4l-4 2-3-1-3 1ZM9 17l3-1 3 1M10 20h4" />
        <path d="M8 11h1M15 11h1" />
      </>
    ),
    nails: (
      <>
        <rect x="7" y="10" width="11" height="12" rx="3" />
        <path d="M9 10V6h7v4M11 6V1h3v5M4 17l-2-2M21 11l2-2M10 14h5v5h-5Z" />
      </>
    ),
    face: (
      <>
        <path d="M5 12c-2-2-2-7 1-9 3-3 9-3 12 0 3 2 3 7 1 9M5 10c0 7 3 12 7 12s7-5 7-12c-3 0-5-3-6-5-1 3-5 5-8 5Z" />
        <path d="M8 13h2M14 13h2M11 16h2M10 19h4" />
      </>
    ),
    hair: (
      <>
        <path d="M10 2c-1 6-5 10-5 15a7 7 0 0 0 14 0c0-3-1-5-1-7M13 2c-1 6-5 10-5 15a4 4 0 0 0 8 0v-3M12 14v4M2 13h2M20 5h2M3 7h2M20 18h2" />
      </>
    ),
    dryer: (
      <>
        <path d="M4 4h12l6 3v5l-6 2H4a5 5 0 0 1 0-10ZM16 4v10M6 14l-1 9h5l1-9M19 7v4M3 8h5" />
      </>
    ),
    waves: (
      <>
        <path d="M2 6c5-5 7 3 12 0s7-1 8 0M2 12c5-5 7 3 12 0s7-1 8 0M2 18c5-5 7 3 12 0s7-1 8 0" />
      </>
    ),
    dye: (
      <>
        <path d="m4 22 4-7 5 3-5 5ZM8 15l6-9 5 3-6 9M14 6l3-5 5 3-3 5M16 3l5 3M5 18l5 3" />
      </>
    ),
    brow: (
      <>
        <path d="M2 12c6-9 15-9 20 0-7-4-13-4-20 0ZM5 16c4-3 10-3 14 0M8 17h.01M16 17h.01" />
      </>
    ),
  };
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {shapes[name]}
    </svg>
  );
}

export function CustomerHeroHeader({
  accountName,
  onSignIn,
  isStorePage = false,
}: {
  accountName?: string;
  onSignIn: () => void;
  isStorePage?: boolean;
}) {
  const sectionLink = (section: string) => (isStorePage ? `/#${section}` : `#${section}`);
  return (
    <header className="customer-nav neon-header">
      <a className="neon-brand" href="/" aria-label="Barbers Shop Camila, inicio">
        <img src="/camila-brand-mark.svg" alt="" width="78" height="90" />
        <span>
          <small>Barbers Shop</small>
          <b>Camila</b>
        </span>
      </a>
      <nav aria-label="Navegación principal">
        <a
          className={!isStorePage ? 'neon-nav-active' : ''}
          href={sectionLink('inicio')}
          aria-current={!isStorePage ? 'page' : undefined}
        >
          <HeroIcon name="home" />
          Inicio
        </a>
        <a href={sectionLink('servicios')}>
          <HeroIcon name="cut" />
          Servicios
        </a>
        <a href={sectionLink('reservas')}>
          <HeroIcon name="calendar" />
          Citas
        </a>
        <a
          className={isStorePage ? 'neon-nav-active' : ''}
          href="/tienda"
          aria-current={isStorePage ? 'page' : undefined}
        >
          <HeroIcon name="shop" />
          Tienda
        </a>
        <a href={sectionLink('nosotros')}>
          <HeroIcon name="people" />
          Nosotros
        </a>
        <a href={sectionLink('promociones')}>
          <HeroIcon name="promotion" />
          Promociones
        </a>
      </nav>
      {accountName ? (
        <a className="neon-login" href={sectionLink('mi-cuenta')}>
          <HeroIcon name="user" />
          <span>Hola, {accountName.split(' ')[0]}</span>
          <span aria-hidden="true">→</span>
        </a>
      ) : (
        <button className="neon-login" onClick={onSignIn}>
          <HeroIcon name="user" />
          <span>Ingresar</span>
          <span aria-hidden="true">→</span>
        </button>
      )}
    </header>
  );
}

const shortcuts: Array<{ name: string; target: string; icon: IconName }> = [
  { name: 'Cortes de cabello', target: 'cortes', icon: 'cut' },
  { name: 'Barbería', target: 'barberia', icon: 'beard' },
  { name: 'Manicure y pedicure', target: 'manicure-pedicure', icon: 'nails' },
  { name: 'Tratamiento facial', target: 'faciales', icon: 'face' },
  { name: 'Tratamiento capilar', target: 'capilares', icon: 'hair' },
  { name: 'Peinados', target: 'peinados', icon: 'dryer' },
  { name: 'Ondulaciones', target: 'ondulaciones', icon: 'waves' },
  { name: 'Tintes', target: 'tintes', icon: 'dye' },
  { name: 'Perfilación de cejas', target: 'cejas', icon: 'brow' },
];

export function CustomerHero() {
  return (
    <section className="customer-hero neon-hero" aria-labelledby="neon-hero-title">
      <div className="customer-hero-copy">
        <p className="neon-eyebrow">
          BARBERÍA <i /> SALÓN DE BELLEZA <i /> ESTILO <i /> CUIDADO
        </p>
        <h1 id="neon-hero-title">
          Tu estilo
          <br />
          <span className="neon-title-line">
            empieza <em>aquí.</em>
          </span>
        </h1>
        <p className="neon-description">
          Cortes modernos, barbería profesional y servicios de belleza para damas, caballeros y
          niños.
        </p>
        <div className="home-hero-actions">
          <a className="customer-primary" href="#reservas">
            <HeroIcon name="calendar" />
            Reserva tu cita <span aria-hidden="true">→</span>
          </a>
          <a className="home-secondary" href="#tienda" aria-describedby="home-store-status">
            <HeroIcon name="shop" />
            Compra en la tienda
          </a>
        </div>
        <small id="home-store-status" className="home-store-status">
          Tienda en línea aún no disponible.
        </small>
      </div>
      <div className="hero-visual neon-visual">
        <figure className="home-hero-portrait">
          <img
            src="/lady-barber-neon.png"
            alt="Lady barber con moño, delantal negro, máquina de corte y peine violeta en un salón iluminado en lila"
            width="1024"
            height="1024"
            {...{ fetchpriority: 'high' }}
          />
          <figcaption>Imagen de ambientación creada con IA.</figcaption>
        </figure>
        <a
          className="hero-photo-orbit hero-photo-cut"
          href="/catalogo-cortes"
          aria-label="Explorar el catálogo de cortes"
        >
          <img
            src="/hero-detail-cut.png"
            alt="Imagen de referencia de un corte degradado masculino de perfil"
            width="160"
            height="160"
            decoding="async"
          />
        </a>
        <a
          className="hero-photo-orbit hero-photo-hair"
          href="#servicio-peinados"
          aria-label="Explorar peinados"
        >
          <img
            src="/hero-detail-hair.png"
            alt="Imagen de referencia de un recogido con trenzas y accesorio de perlas"
            width="160"
            height="160"
            decoding="async"
          />
        </a>
        <a
          className="hero-photo-orbit hero-photo-nails"
          href="#servicio-manicure-pedicure"
          aria-label="Explorar manicure y pedicure"
        >
          <img
            src="/hero-detail-nails.png"
            alt="Imagen de referencia de una manicure lila con detalle de brillo"
            width="160"
            height="160"
            decoding="async"
          />
        </a>
      </div>
      <nav
        className="hero-service-strip neon-service-strip"
        aria-label="Servicios destacados de la portada"
      >
        {shortcuts.map((item) => (
          <a
            href={item.target === 'cortes' ? '/catalogo-cortes' : `#servicio-${item.target}`}
            key={item.target}
          >
            <HeroIcon name={item.icon} />
            <span>{item.name}</span>
          </a>
        ))}
      </nav>
      <svg
        className="neon-waves"
        viewBox="0 0 1600 220"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="neon-purple-wave" x1="0" y1="0" x2="1" y2="1">
            <stop stopColor="#ce6bff" />
            <stop offset=".45" stopColor="#6f169f" />
            <stop offset="1" stopColor="#b333e7" />
          </linearGradient>
          <linearGradient id="neon-green-wave">
            <stop stopColor="#5bbd0a" />
            <stop offset="1" stopColor="#aaff2c" />
          </linearGradient>
        </defs>
        <path
          d="M0 156C420 248 650 274 1040 142S1400 18 1600 0V151C1390 125 1280 186 1030 194S390 204 0 220Z"
          fill="url(#neon-purple-wave)"
        />
        <path
          d="M0 160C400 218 720 287 1120 147S1430 70 1600 40V62C1420 86 1310 137 1100 165S460 247 0 170Z"
          fill="#c584ff"
          opacity=".8"
        />
        <path
          d="M810 220C1120 180 1380 116 1600 151V179C1390 127 1150 202 810 220Z"
          fill="url(#neon-green-wave)"
        />
      </svg>
    </section>
  );
}
