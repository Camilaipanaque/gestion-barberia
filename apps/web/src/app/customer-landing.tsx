import { useEffect, useState } from 'react';
import './customer-landing.css';
import './customer-portal.css';
import './customer-home.css';
import { CustomerHero, CustomerHeroHeader } from './customer-hero';
import {
  FeaturedServices,
  ServiceShowcase,
  normalizeServiceName,
  type ServiceFamily,
} from './service-showcase';
import { CustomerHttpError, customerRequest, publicCatalog } from './customer-http';
import { apiUrl } from './api-url';
import './customer-registration.css';
import { CustomerStore } from './customer-store';
import { FeedbackCustomerSection } from './feedback-customer-section';
import {
  filterHumanNameInput,
  HUMAN_NAME_PATTERN_SOURCE,
  isValidHumanName,
  normalizeHumanName,
} from '../shared/ui/human-name-input';

type PublicService = {
  id: string;
  nombre: string;
  descripcion: string | null;
  precio: string;
  duracionMinutos: number;
  categoria: string;
  publico?: string | null;
  imagen?: string | null;
  imagenAlt?: string | null;
};
type PublicProfessional = {
  id: string;
  nombre: string;
  especialidad: string | null;
  descripcion: string | null;
  servicios: Array<{ id: string }>;
};
type ClientAccount = {
  id: string;
  clientId: string | null;
  fullName: string;
  email: string;
  phone: string | null;
  role: string;
};
type ClientAppointment = {
  id: string;
  fechaHora: string;
  estado: string;
  nombreServicio: string;
  nombreProfesional: string;
  precio: string;
  duracionMinutos: number;
};
const tones = ['sand', 'sage', 'lilac'];
const icons: Record<string, string> = {
  corte: '✂',
  barba: '◒',
  paquete: '✦',
  coloracion: '✧',
  tratamiento: '✺',
};
const currency = new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' });
const businessDate = (daysFromToday = 0) => {
  const date = new Date();
  date.setDate(date.getDate() + daysFromToday);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Lima',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
};

export function CustomerLanding() {
  const [services, setServices] = useState<PublicService[]>([]);
  const [selectedFamily, setSelectedFamily] = useState<ServiceFamily | null>(null);
  const [professionals, setProfessionals] = useState<PublicProfessional[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [catalogError, setCatalogError] = useState('');
  const [professionalError, setProfessionalError] = useState('');
  const [loadingProfessionals, setLoadingProfessionals] = useState(true);
  const [catalogReload, setCatalogReload] = useState(0);
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [registrationSuccess, setRegistrationSuccess] = useState('');
  const [clientToken, setClientToken] = useState(
    () => localStorage.getItem('barbers-client-token') ?? '',
  );
  const [account, setAccount] = useState<ClientAccount | null>(null);
  const [appointments, setAppointments] = useState<ClientAppointment[]>([]);
  const [accountMessage, setAccountMessage] = useState('');
  const [accountError, setAccountError] = useState('');
  const [serviceId, setServiceId] = useState(
    () => new URLSearchParams(window.location.search).get('servicioId') ?? '',
  );
  const [professionalId, setProfessionalId] = useState('');
  const [bookingDate, setBookingDate] = useState(() => businessDate(1));
  const [slots, setSlots] = useState<Array<{ inicio: string; fin: string }>>([]);
  const [selectedSlot, setSelectedSlot] = useState('');
  const [availabilityMessage, setAvailabilityMessage] = useState('');
  const [bookingBusy, setBookingBusy] = useState(false);
  const [bookingMessage, setBookingMessage] = useState('');
  const [reservationCode, setReservationCode] = useState('');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('auth') === 'login') {
      setAuthMode('login');
      setAuthError('Inicia sesión o crea una cuenta de cliente para continuar con tu pedido.');
      setAuthOpen(true);
    }
  }, []);

  useEffect(() => {
    if (
      !loadingCatalog &&
      new URLSearchParams(window.location.search).has('servicioId') &&
      window.location.hash === '#reservas'
    ) {
      requestAnimationFrame(() =>
        document.getElementById('reservas')?.scrollIntoView({ behavior: 'smooth' }),
      );
    }
  }, [loadingCatalog, services]);

  const authenticatedRequest = <T,>(path: string, init: RequestInit = {}, token = clientToken) =>
    customerRequest<T>(path, init, token);

  const loadMyAccount = async (token: string) => {
    const profile = (await authenticatedRequest(
      '/api/identidad/perfil',
      {},
      token,
    )) as ClientAccount;
    if (profile.role !== 'cliente') throw new Error('Este acceso es para cuentas de cliente.');
    setAccount(profile);
    try {
      const myAppointments = (await authenticatedRequest('/api/citas/mias', {}, token)) as {
        items: ClientAppointment[];
      };
      setAppointments(myAppointments.items);
      setAccountError('');
    } catch {
      setAccountError(
        'Tu sesión está iniciada, pero no pudimos cargar tus citas. Intenta nuevamente más tarde.',
      );
    }
  };

  useEffect(() => {
    let active = true;
    const loadCatalog = async () => {
      setLoadingCatalog(true);
      setCatalogError('');
      setServices([]);
      try {
        const serviceData = await publicCatalog<PublicService>('/api/publico/servicios');
        if (active) {
          setServices(serviceData);
          setServiceId((current) =>
            serviceData.some((service) => service.id === current) ? current : '',
          );
        }
      } catch (error) {
        if (active)
          setCatalogError(
            error instanceof Error ? error.message : 'No se pudo cargar el catálogo.',
          );
      } finally {
        if (active) setLoadingCatalog(false);
      }
    };
    const loadProfessionals = async () => {
      setLoadingProfessionals(true);
      setProfessionalError('');
      try {
        const professionalData = await publicCatalog<PublicProfessional>(
          '/api/publico/profesionales',
        );
        if (active) setProfessionals(professionalData);
      } catch {
        if (active) {
          setProfessionals([]);
          setProfessionalError(
            'No pudimos cargar los profesionales. Puedes consultar los servicios, pero debes reintentar antes de reservar.',
          );
        }
      } finally {
        if (active) setLoadingProfessionals(false);
      }
    };
    void loadCatalog();
    void loadProfessionals();
    return () => {
      active = false;
    };
  }, [catalogReload]);

  useEffect(() => {
    if (!clientToken) return;
    void loadMyAccount(clientToken).catch((error) => {
      if (error instanceof CustomerHttpError && [401, 403].includes(error.status)) {
        localStorage.removeItem('barbers-client-token');
        setClientToken('');
        setAccount(null);
      } else setAccountError('No pudimos actualizar tu cuenta. Intenta nuevamente más tarde.');
    });
  }, [clientToken]);

  const professionalsForService = professionals.filter((professional) =>
    professional.servicios.some((service) => service.id === serviceId),
  );

  useEffect(() => {
    if (!professionalsForService.some((professional) => professional.id === professionalId)) {
      setProfessionalId(professionalsForService[0]?.id ?? '');
    }
  }, [serviceId, professionals, professionalId]);

  const submitAuthentication = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAuthBusy(true);
    setAuthError('');
    const form = new FormData(event.currentTarget);
    const email = String(form.get('email') ?? '').trim();
    const password = String(form.get('password') ?? '');
    let registered = false;
    try {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 190) {
        throw new Error('Ingresa un correo electrónico válido.');
      }
      if (!password.trim()) throw new Error('Ingresa tu contraseña.');
      if (password.length > 128)
        throw new Error('La contraseña no puede superar los 128 caracteres.');
      if (authMode === 'register') {
        const nombres = normalizeHumanName(String(form.get('nombres') ?? ''));
        const apellidos = normalizeHumanName(String(form.get('apellidos') ?? ''));
        const dni = String(form.get('dni') ?? '').trim();
        const telefono = String(form.get('telefono') ?? '').trim();
        const confirmPassword = String(form.get('confirmPassword') ?? '');
        if (nombres.length < 2 || nombres.length > 80)
          throw new Error('Los nombres deben tener entre 2 y 80 caracteres.');
        if (!isValidHumanName(nombres, 80))
          throw new Error('Ingresa nombres válidos; usa letras, espacios, tildes o ñ.');
        if (apellidos.length < 2 || apellidos.length > 100)
          throw new Error('Los apellidos deben tener entre 2 y 100 caracteres.');
        if (!isValidHumanName(apellidos, 100))
          throw new Error('Ingresa apellidos válidos; usa letras, espacios, tildes o ñ.');
        if (!/^[0-9]{8}$/.test(dni)) throw new Error('El DNI debe contener exactamente 8 dígitos.');
        if (telefono.length < 7 || telefono.length > 30)
          throw new Error('Ingresa un celular de entre 7 y 30 caracteres.');
        if (password.length < 8) throw new Error('La contraseña debe tener al menos 8 caracteres.');
        if (password !== confirmPassword) throw new Error('Las contraseñas no coinciden.');
        if (password === dni) throw new Error('Por tu seguridad, no uses tu DNI como contraseña.');
        if (`${nombres} ${apellidos}`.length > 120)
          throw new Error('El nombre completo no puede superar los 120 caracteres.');
        await authenticatedRequest(
          '/api/identidad/clientes/registro',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              nombres,
              apellidos,
              dni,
              email,
              telefono,
              password,
              confirmPassword,
            }),
          },
          '',
        );
        registered = true;
        setRegistrationSuccess('¡Registro exitoso! Tu cuenta fue creada.');
      }
      const session = (await authenticatedRequest(
        '/api/identidad/sesiones',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password }),
        },
        '',
      )) as { accessToken: string; user: ClientAccount };
      if (session.user.role !== 'cliente') {
        await authenticatedRequest(
          '/api/identidad/sesiones/cerrar',
          { method: 'POST' },
          session.accessToken,
        );
        throw new Error('Este acceso es para cuentas de cliente.');
      }
      localStorage.setItem('barbers-client-token', session.accessToken);
      setClientToken(session.accessToken);
      setAccount(session.user);
      setAuthOpen(false);
      setShowPassword(false);
      setShowConfirmation(false);
      setAccountError('');
      if (new URLSearchParams(window.location.search).get('returnTo') === '/tienda') {
        window.location.replace('/tienda');
        return;
      }
      document.getElementById('reservas')?.scrollIntoView({ behavior: 'smooth' });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'No se pudo iniciar sesión.';
      if (registered) {
        setAuthMode('login');
        setAuthError(
          `Tu cuenta se creó, pero no se pudo iniciar sesión automáticamente. Ingresa con tu correo y contraseña. ${message}`,
        );
      } else setAuthError(message);
    } finally {
      setAuthBusy(false);
    }
  };

  const signOutClient = async () => {
    try {
      await authenticatedRequest('/api/identidad/sesiones/cerrar', { method: 'POST' });
    } catch {
      /* La sesión local igual se elimina. */
    }
    localStorage.removeItem('barbers-client-token');
    setClientToken('');
    setAccount(null);
    setAppointments([]);
    setAccountMessage('');
  };

  const searchAvailability = async () => {
    if (
      !professionalId ||
      !serviceId ||
      !bookingDate ||
      catalogError ||
      !services.some((service) => service.id === serviceId)
    )
      return;
    setAvailabilityMessage('Buscando horarios…');
    setBookingMessage('');
    setSelectedSlot('');
    try {
      const query = new URLSearchParams({ fecha: bookingDate, servicioId: serviceId });
      setReservationCode('');
      const availability = await fetch(
        apiUrl(`/api/publico/profesionales/${professionalId}/disponibilidad?${query}`),
      );
      const result = await availability.json();
      if (!availability.ok)
        throw new Error(result.message ?? 'No se pudieron consultar los horarios.');
      setSlots(result.slots ?? []);
      setAvailabilityMessage(
        result.slots?.length ? '' : 'No hay horarios disponibles para esa fecha.',
      );
    } catch (error) {
      setSlots([]);
      setAvailabilityMessage(
        error instanceof Error ? error.message : 'No se pudieron consultar los horarios.',
      );
    }
  };

  const reserveSlot = async () => {
    if (!account) {
      setAuthMode('login');
      setAuthError('Inicia sesión o crea una cuenta para confirmar tu cita.');
      setAuthOpen(true);
      return;
    }
    setBookingBusy(true);
    setBookingMessage('');
    setReservationCode('');
    try {
      const fechaHora = new Date(`${bookingDate}T${selectedSlot}:00-05:00`).toISOString();
      const reservation = await authenticatedRequest<ClientAppointment>('/api/citas/mias', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profesionalId: professionalId, servicioId: serviceId, fechaHora }),
      });
      setSelectedSlot('');
      setReservationCode(reservation.id);
      setBookingMessage('La solicitud quedó registrada con estado pendiente.');
      try {
        await loadMyAccount(clientToken);
      } catch {
        setAccountError(
          'La reserva se registró, pero no pudimos actualizar tus citas. Intenta nuevamente más tarde.',
        );
      }
    } catch (error) {
      setBookingMessage(
        error instanceof Error ? error.message : 'No se pudo reservar este horario.',
      );
    } finally {
      setBookingBusy(false);
    }
  };

  const cancelAppointment = async (appointmentId: string) => {
    setAccountError('');
    try {
      await authenticatedRequest(`/api/citas/mias/${appointmentId}/cancelar`, { method: 'PATCH' });
      await loadMyAccount(clientToken);
      setAccountMessage('La cita se canceló correctamente.');
    } catch (error) {
      setAccountError(error instanceof Error ? error.message : 'No se pudo cancelar la cita.');
    }
  };

  const updateClientProfile = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      const profile = (await authenticatedRequest('/api/identidad/perfil', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fullName: form.get('fullName'), phone: form.get('phone') }),
      })) as ClientAccount;
      setAccount(profile);
      setAccountMessage('Tus datos se actualizaron.');
      setAccountError('');
    } catch (error) {
      setAccountError(
        error instanceof Error ? error.message : 'No se pudieron actualizar tus datos.',
      );
    }
  };

  return (
    <div className="customer-site customer-home" id="inicio">
      <CustomerHeroHeader
        accountName={account?.fullName}
        onSignIn={() => {
          setAuthMode('login');
          setAuthError('');
          setAuthOpen(true);
        }}
      />

      {registrationSuccess && (
        <div className="customer-registration-success" role="status">
          <span>{registrationSuccess}</span>
          <button
            type="button"
            aria-label="Cerrar confirmación de registro"
            onClick={() => setRegistrationSuccess('')}
          >
            ×
          </button>
        </div>
      )}

      <main>
        <CustomerHero />

        <FeaturedServices />

        <section id="servicios" className="customer-services">
          <div className="customer-section-heading">
            <div>
              <span className="customer-eyebrow">ENCUENTRA TU LOOK</span>
              <h2>Nuestros servicios</h2>
            </div>
            <p>
              Clásico, fresco o completamente tuyo.
              <br />
              Elige el estilo que te representa.
            </p>
          </div>
          <ServiceShowcase onSelect={setSelectedFamily} />
          <div className="home-service-highlights" aria-label="Nuestra propuesta">
            <article>
              <span aria-hidden="true">01 /</span>
              <h3>Caballeros</h3>
              <p>Cortes, barba y detalles que definen tu estilo.</p>
            </article>
            <article>
              <span aria-hidden="true">02 /</span>
              <h3>Damas</h3>
              <p>Belleza, cuidado y un look con tu personalidad.</p>
            </article>
            <article>
              <span aria-hidden="true">03 /</span>
              <h3>Niños</h3>
              <p>Un espacio para el estilo de los más pequeños.</p>
            </article>
          </div>
          <div id="catalogo-servicios" className="showcase-catalog-heading" tabIndex={-1}>
            <div>
              <p className="home-catalog-heading">SERVICIOS DEL CATÁLOGO</p>
              {selectedFamily && <h3>{selectedFamily.name}</h3>}
            </div>
            {selectedFamily && (
              <button className="customer-outline-button" onClick={() => setSelectedFamily(null)}>
                Mostrar todos los servicios
              </button>
            )}
          </div>
          <div className="customer-service-grid">
            {loadingCatalog && <p className="customer-catalog-message">Cargando servicios…</p>}
            {!loadingCatalog && catalogError && (
              <p className="customer-catalog-message" role="status">
                {catalogError}
              </p>
            )}
            {!loadingCatalog && !catalogError && services.length === 0 && (
              <p className="customer-catalog-message">Pronto publicaremos nuestros servicios.</p>
            )}
            {!loadingCatalog &&
              !catalogError &&
              services.length > 0 &&
              selectedFamily &&
              !services.some((service) =>
                selectedFamily.pattern.test(normalizeServiceName(service.nombre)),
              ) && (
                <p className="customer-catalog-message" role="status">
                  Todavía no hay opciones publicadas con el nombre de “{selectedFamily.name}”.
                  Puedes consultar todos los servicios del catálogo; no se confirma disponibilidad
                  para esta categoría.
                </p>
              )}
            {!loadingCatalog &&
              !catalogError &&
              services
                .filter(
                  (service) =>
                    !selectedFamily ||
                    selectedFamily.pattern.test(normalizeServiceName(service.nombre)),
                )
                .map((service, index) => (
                  <article
                    className={`customer-service-card ${tones[index % tones.length]}`}
                    key={service.id}
                  >
                    <div className="customer-service-top">
                      <span>{service.categoria.toUpperCase()} / SERVICIO</span>
                      <b>{icons[service.categoria] ?? '✦'}</b>
                    </div>
                    <h3>{service.nombre}</h3>
                    <p>
                      {service.descripcion ||
                        `${service.duracionMinutos} minutos de atención personalizada.`}
                    </p>
                    <div className="customer-service-price">
                      <strong>{currency.format(Number(service.precio))}</strong>
                      <span>{service.duracionMinutos} min</span>
                    </div>
                    <button
                      className="customer-service-book"
                      onClick={() => {
                        setServiceId(service.id);
                        document.getElementById('reservas')?.scrollIntoView({ behavior: 'smooth' });
                      }}
                    >
                      Elegir servicio <span>→</span>
                    </button>
                  </article>
                ))}
          </div>
          {catalogError && (
            <button
              className="customer-retry"
              onClick={() => setCatalogReload((value) => value + 1)}
            >
              Reintentar
            </button>
          )}
          <p className="customer-service-note">
            Precios, duración y servicios se actualizan desde el catálogo de Barbers Camila.
          </p>
        </section>

        <section className="customer-team">
          <div className="customer-team-heading">
            <span className="customer-eyebrow">EL EQUIPO</span>
            <h2>
              Manos expertas,
              <br />
              buenas conversaciones.
            </h2>
          </div>
          <div className="customer-team-list">
            {professionals.map((professional) => (
              <article key={professional.id}>
                <span className="customer-team-avatar">
                  {professional.nombre.trim().charAt(0).toUpperCase()}
                </span>
                <div>
                  <b>{professional.nombre}</b>
                  <small>{professional.especialidad || 'Barbero profesional'}</small>
                </div>
                <span className="customer-team-arrow">↗</span>
              </article>
            ))}
            {!loadingCatalog && professionals.length === 0 && (
              <p className="customer-service-note">
                El equipo se actualizará cuando haya profesionales activos.
              </p>
            )}
          </div>
        </section>

        <section id="reservas" className="customer-booking">
          <div className="customer-section-heading">
            <div>
              <span className="customer-eyebrow">RESERVA EN LÍNEA</span>
              <h2>Encuentra tu horario.</h2>
            </div>
            <p>
              Elige servicio, profesional y fecha.
              <br />
              Los horarios se consultan en tiempo real.
            </p>
          </div>
          <div className="customer-booking-card">
            <div className="customer-booking-fields">
              <label>
                Servicio
                <select
                  required
                  value={serviceId}
                  onChange={(event) => {
                    setServiceId(event.target.value);
                    setSlots([]);
                    setSelectedSlot('');
                    setAvailabilityMessage('');
                  }}
                  disabled={loadingCatalog || !services.length}
                >
                  <option value="">
                    {loadingCatalog
                      ? 'Cargando servicios…'
                      : catalogError
                        ? 'No se pudieron cargar los servicios'
                        : !services.length
                          ? 'No hay servicios activos publicados'
                          : 'Selecciona un servicio'}
                  </option>
                  {services.map((service) => (
                    <option key={service.id} value={service.id}>
                      {service.nombre} · {currency.format(Number(service.precio))}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Profesional
                <select
                  required
                  value={professionalId}
                  onChange={(event) => {
                    setProfessionalId(event.target.value);
                    setSlots([]);
                    setSelectedSlot('');
                    setAvailabilityMessage('');
                  }}
                  disabled={loadingProfessionals || !professionalsForService.length}
                >
                  <option value="">
                    {loadingProfessionals
                      ? 'Cargando profesionales…'
                      : !serviceId
                        ? 'Primero elige un servicio'
                        : !professionalsForService.length
                          ? 'Sin profesionales disponibles'
                          : 'Selecciona profesional'}
                  </option>
                  {professionalsForService.map((professional) => (
                    <option key={professional.id} value={professional.id}>
                      {professional.nombre}
                      {professional.especialidad ? ` · ${professional.especialidad}` : ''}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Fecha
                <input
                  type="date"
                  required
                  min={businessDate()}
                  value={bookingDate}
                  onChange={(event) => {
                    setBookingDate(event.target.value);
                    setSlots([]);
                    setSelectedSlot('');
                    setAvailabilityMessage('');
                  }}
                />
              </label>
              <button
                className="customer-primary"
                onClick={() => void searchAvailability()}
                disabled={
                  !serviceId ||
                  !services.some((service) => service.id === serviceId) ||
                  !professionalId ||
                  !bookingDate ||
                  loadingCatalog ||
                  loadingProfessionals ||
                  !!catalogError ||
                  !!professionalError
                }
              >
                Ver horarios <span>→</span>
              </button>
            </div>
            {catalogError && (
              <p className="customer-booking-message" role="alert">
                No se pudieron cargar los servicios. {catalogError}
              </p>
            )}
            {!loadingCatalog && !catalogError && !services.length && (
              <p className="customer-booking-message" role="status">
                No hay servicios activos publicados para reservar. El equipo debe registrar o
                activar los servicios reales.
              </p>
            )}
            {professionalError && (
              <p className="customer-booking-message" role="alert">
                {professionalError}
              </p>
            )}
            {serviceId &&
              !loadingProfessionals &&
              !professionalError &&
              !professionalsForService.length && (
                <p className="customer-booking-message" role="status">
                  Este corte todavía no está asignado a un profesional activo. El equipo debe
                  asignarlo desde Profesionales y configurar su horario.
                </p>
              )}
            {(catalogError || professionalError) && (
              <button
                className="customer-retry"
                onClick={() => setCatalogReload((value) => value + 1)}
              >
                Reintentar carga de reservas
              </button>
            )}
            {availabilityMessage && (
              <p className="customer-booking-message" role="status">
                {availabilityMessage}
              </p>
            )}
            {slots.length > 0 && (
              <div className="customer-slot-picker">
                <b>Horarios disponibles</b>
                <div>
                  {slots.map((slot) => (
                    <button
                      key={slot.inicio}
                      className={selectedSlot === slot.inicio ? 'selected' : ''}
                      onClick={() => setSelectedSlot(slot.inicio)}
                    >
                      {slot.inicio}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {slots.length > 0 && (
              <div className="customer-confirm-row">
                <span>
                  {account
                    ? `Reservando como ${account.fullName}`
                    : 'Inicia sesión para confirmar tu horario.'}
                </span>
                <button
                  className="customer-primary"
                  onClick={() => void reserveSlot()}
                  disabled={!selectedSlot || bookingBusy}
                >
                  {bookingBusy ? 'Reservando…' : 'Confirmar cita'} <span>→</span>
                </button>
              </div>
            )}
            {bookingMessage && (
              <p className="customer-booking-message" role="status">
                {reservationCode ? (
                  <>
                    <strong>RESERVA EXITOSA</strong>
                    <br />
                    {bookingMessage} Código: <strong>{reservationCode}</strong>.
                  </>
                ) : (
                  bookingMessage
                )}
              </p>
            )}
            {reservationCode && (
              <a className="customer-primary" href="#mi-cuenta">
                Ir directamente a Mis citas <span aria-hidden="true">→</span>
              </a>
            )}
            {!account && (
              <button
                className="customer-text-button"
                onClick={() => {
                  setAuthMode('login');
                  setAuthError('');
                  setAuthOpen(true);
                }}
              >
                ¿Ya tienes cuenta? Inicia sesión para ver tus citas.
              </button>
            )}
          </div>
        </section>

        {account && (
          <section id="mi-cuenta" className="customer-account-section">
            <div className="customer-account-heading">
              <div>
                <span className="customer-eyebrow">TU ESPACIO PERSONAL</span>
                <h2>Hola, {account.fullName.split(' ')[0]}.</h2>
                <p>Solo tú puedes consultar y actualizar los datos de esta cuenta.</p>
              </div>
              <button className="customer-outline-button" onClick={() => void signOutClient()}>
                Cerrar sesión
              </button>
            </div>
            <div className="customer-account-grid">
              <form className="customer-profile-card" onSubmit={updateClientProfile}>
                <h3>Mis datos</h3>
                <label>
                  Nombre completo
                  <input
                    name="fullName"
                    required
                    minLength={2}
                    maxLength={120}
                    pattern={HUMAN_NAME_PATTERN_SOURCE}
                    title="Usa letras, espacios, tildes y ñ."
                    onChange={filterHumanNameInput}
                    defaultValue={account.fullName}
                  />
                </label>
                <label>
                  Correo
                  <input value={account.email} disabled />
                </label>
                <label>
                  Teléfono
                  <input name="phone" defaultValue={account.phone ?? ''} />
                </label>
                <button className="customer-primary">
                  Guardar mis datos <span>→</span>
                </button>
              </form>
              <div className="customer-appointments-card">
                <h3>
                  Mis citas <span>{appointments.length}</span>
                </h3>
                {accountMessage && (
                  <p className="customer-account-message" role="status">
                    {accountMessage}
                  </p>
                )}
                {accountError && (
                  <p className="customer-account-error" role="alert">
                    {accountError}
                  </p>
                )}
                {appointments.length === 0 ? (
                  <p className="customer-empty-appointments">
                    Aún no tienes citas. Elige un servicio y consulta los horarios disponibles.
                  </p>
                ) : (
                  appointments.map((appointment) => (
                    <article className="customer-appointment" key={appointment.id}>
                      <div>
                        <b>{appointment.nombreServicio}</b>
                        <small>
                          {appointment.nombreProfesional} ·{' '}
                          {new Date(appointment.fechaHora).toLocaleString('es-PE', {
                            dateStyle: 'medium',
                            timeStyle: 'short',
                          })}
                        </small>
                        <span>
                          {appointment.estado} · {currency.format(Number(appointment.precio))}
                        </span>
                      </div>
                      {['pendiente', 'confirmada'].includes(appointment.estado) && (
                        <button onClick={() => void cancelAppointment(appointment.id)}>
                          Cancelar
                        </button>
                      )}
                    </article>
                  ))
                )}
              </div>
            </div>
          </section>
        )}

        <section id="nosotros" className="customer-about">
          <div className="customer-about-mark">
            <span>B.</span>
            <i>✦</i>
          </div>
          <div>
            <span className="customer-eyebrow">BARBERS SHOP CAMILA</span>
            <h2>
              Un espacio para
              <br />
              <em>sentirte tú.</em>
            </h2>
          </div>
          <p>
            Cuidamos cada detalle para que disfrutes el momento, te sientas cómodo y salgas con un
            estilo que habla de ti.
          </p>
        </section>

        <div className="home-discovery">
          <CustomerStore
            token={clientToken}
            onSignIn={() => {
              setAuthMode('login');
              setAuthError('Inicia sesión o crea una cuenta de cliente para confirmar el pedido.');
              setAuthOpen(true);
            }}
          />
          <section
            id="promociones"
            className="home-discovery-card"
            aria-labelledby="home-promotions-title"
          >
            <span className="customer-eyebrow">UN DETALLE PARA TI</span>
            <h2 id="home-promotions-title">Promociones</h2>
            <p>
              Las promociones todavía no tienen una consulta pública en esta web. Aquí no se
              muestran ofertas ni descuentos sin confirmar.
            </p>
            <a className="home-inline-link" href="#servicios">
              Consulta los servicios y precios actuales <span aria-hidden="true">→</span>
            </a>
          </section>
        </div>

        <section id="contacto" className="customer-contact">
          <div>
            <span className="customer-eyebrow">TU MOMENTO, TU ESTILO</span>
            <h2>
              ¿Listo para tu
              <br />
              próximo cambio?
            </h2>
            <p>Explora los servicios y consulta disponibilidad con el equipo de Barbers Camila.</p>
          </div>
          <a href="#servicios">
            Ver servicios <span>↓</span>
          </a>
        </section>
      </main>

      <FeedbackCustomerSection
        token={clientToken}
        account={account}
        onSignIn={() => {
          setAuthMode('login');
          setAuthError('');
          setAuthOpen(true);
        }}
      />
      <footer className="customer-footer">
        <a className="customer-brand" href="/">
          <span className="customer-brand-mark">B.</span>
          <span>
            BARBERS SHOP <b>CAMILA</b>
          </span>
        </a>
        <span>Hecho con cuidado, para ti.</span>
        <a href="#reservas">Reservas para clientes</a>
        <a href="#opiniones">Opiniones y reclamos</a>
      </footer>

      {authOpen && (
        <div
          className="customer-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !authBusy) setAuthOpen(false);
          }}
        >
          <section
            className="customer-auth-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="customer-auth-title"
          >
            <button
              className="customer-modal-close"
              disabled={authBusy}
              onClick={() => setAuthOpen(false)}
              aria-label="Cerrar"
            >
              ×
            </button>
            <span className="customer-brand-mark">B.</span>
            <span className="customer-eyebrow">MI CUENTA BARBERS CAMILA</span>
            <h2 id="customer-auth-title">
              {authMode === 'login' ? 'Qué bueno verte.' : 'Crea tu cuenta.'}
            </h2>
            <p>
              {authMode === 'login'
                ? 'Ingresa para reservar y administrar tus propias citas.'
                : 'Tu cuenta será personal; solo tú podrás ver tus datos y citas.'}
            </p>
            <form onSubmit={(event) => void submitAuthentication(event)}>
              {authMode === 'register' && (
                <>
                  <label>
                    Nombres
                    <input
                      name="nombres"
                      required
                      minLength={2}
                      maxLength={80}
                      pattern={HUMAN_NAME_PATTERN_SOURCE}
                      title="Usa letras, espacios, tildes y ñ."
                      onChange={filterHumanNameInput}
                      autoComplete="given-name"
                    />
                  </label>
                  <label>
                    Apellidos
                    <input
                      name="apellidos"
                      required
                      minLength={2}
                      maxLength={100}
                      pattern={HUMAN_NAME_PATTERN_SOURCE}
                      title="Usa letras, espacios, tildes y ñ."
                      onChange={filterHumanNameInput}
                      autoComplete="family-name"
                    />
                  </label>
                  <label>
                    DNI
                    <input
                      name="dni"
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]{8}"
                      required
                      minLength={8}
                      maxLength={8}
                      autoComplete="off"
                      aria-describedby="registration-dni-note"
                    />
                  </label>
                  <small id="registration-dni-note">
                    8 dígitos. Se guarda como texto y no se muestra públicamente.
                  </small>
                  <label>
                    Celular
                    <input
                      name="telefono"
                      type="tel"
                      required
                      minLength={7}
                      maxLength={30}
                      autoComplete="tel"
                    />
                  </label>
                </>
              )}
              <label>
                Correo electrónico
                <input name="email" type="email" required maxLength={190} autoComplete="email" />
              </label>
              <div className="customer-password-field">
                <label htmlFor="customer-password">Contraseña</label>
                <div>
                  <input
                    id="customer-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={authMode === 'register' ? 8 : 1}
                    maxLength={128}
                    autoComplete={authMode === 'login' ? 'current-password' : 'new-password'}
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    aria-pressed={showPassword}
                    onClick={() => setShowPassword((value) => !value)}
                  >
                    {showPassword ? 'Ocultar' : 'Mostrar'}
                  </button>
                </div>
                {authMode === 'register' && <small>Mínimo 8 caracteres. No uses tu DNI.</small>}
              </div>
              {authMode === 'register' && (
                <div className="customer-password-field">
                  <label htmlFor="customer-confirm-password">Confirmar contraseña</label>
                  <div>
                    <input
                      id="customer-confirm-password"
                      name="confirmPassword"
                      type={showConfirmation ? 'text' : 'password'}
                      required
                      minLength={8}
                      maxLength={128}
                      autoComplete="new-password"
                    />
                    <button
                      type="button"
                      aria-label={
                        showConfirmation
                          ? 'Ocultar confirmación de contraseña'
                          : 'Mostrar confirmación de contraseña'
                      }
                      aria-pressed={showConfirmation}
                      onClick={() => setShowConfirmation((value) => !value)}
                    >
                      {showConfirmation ? 'Ocultar' : 'Mostrar'}
                    </button>
                  </div>
                </div>
              )}
              {authError && (
                <p className="customer-auth-error" role="alert">
                  {authError}
                </p>
              )}
              <button className="customer-primary" disabled={authBusy}>
                {authBusy
                  ? 'Un momento…'
                  : authMode === 'login'
                    ? 'Iniciar sesión'
                    : 'Crear cuenta'}{' '}
                <span>→</span>
              </button>
            </form>
            <button
              className="customer-auth-switch"
              disabled={authBusy}
              onClick={() => {
                setAuthMode(authMode === 'login' ? 'register' : 'login');
                setAuthError('');
                setShowPassword(false);
                setShowConfirmation(false);
              }}
            >
              {authMode === 'login'
                ? '¿Primera vez? Crea tu cuenta'
                : '¿Ya tienes cuenta? Inicia sesión'}
            </button>
          </section>
        </div>
      )}
    </div>
  );
}
