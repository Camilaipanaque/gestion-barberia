import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CustomerLanding } from '../src/app/customer-landing';

const service = {
  id: 'service-id',
  nombre: 'Servicio real del catálogo',
  descripcion: null,
  precio: '25.00',
  duracionMinutos: 30,
  categoria: 'corte',
  publico: 'caballeros',
};
const account = {
  id: 'client-account',
  clientId: 'client-id',
  fullName: 'Cliente Prueba',
  email: 'client@example.test',
  phone: '+51 900 000 000',
  role: 'cliente',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

describe('Reservas y registro público', () => {
  beforeEach(() => {
    localStorage.clear();
    Element.prototype.scrollIntoView = vi.fn();
  });
  afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.unstubAllGlobals();
  });

  it('muestra los servicios aunque falle la petición de profesionales', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (path: string) =>
        path === '/api/publico/servicios'
          ? json([service])
          : json({ message: 'Internal server error' }, 500),
      ),
    );
    render(<CustomerLanding />);
    const option = await screen.findByRole('option', { name: /Servicio real del catálogo/ });
    expect(option.getAttribute('value')).toBe(service.id);
    expect((screen.getByLabelText('Servicio') as HTMLSelectElement).disabled).toBe(false);
    expect(await screen.findByText(/No pudimos cargar los profesionales/)).toBeTruthy();
  });

  it('impide números en nombres y apellidos del registro y conserva tildes, ñ y espacios', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json([])));
    render(<CustomerLanding />);
    fireEvent.click(await screen.findByRole('button', { name: /Ingresar/ }));
    fireEvent.click(screen.getByRole('button', { name: /Primera vez/ }));

    const nombres = screen.getByLabelText('Nombres') as HTMLInputElement;
    const apellidos = screen.getByLabelText('Apellidos') as HTMLInputElement;
    fireEvent.change(nombres, { target: { value: '  Ana2   María ' } });
    fireEvent.change(apellidos, { target: { value: 'Peña3 Ñahui' } });

    expect(nombres.value).toBe('  Ana   María ');
    expect(apellidos.value).toBe('Peña Ñahui');
    expect(nombres.getAttribute('pattern')).toContain('\\p{L}');
    expect(apellidos.getAttribute('pattern')).toContain('\\p{L}');
  });

  it('confirma una reserva y ofrece acceso directo a Mis citas', async () => {
    const professional = {
      id: 'professional-id',
      nombre: 'Profesional',
      especialidad: null,
      descripcion: null,
      servicios: [{ id: service.id }],
    };
    window.history.replaceState({}, '', '/?servicioId=service-id#reservas');
    localStorage.setItem('barbers-client-token', 'memory-test-token');
    vi.stubGlobal(
      'fetch',
      vi.fn(async (path: string, init?: RequestInit) => {
        if (path === '/api/publico/servicios') return json([service]);
        if (path === '/api/publico/profesionales') return json([professional]);
        if (path === '/api/identidad/perfil') return json(account);
        if (path.includes('/disponibilidad?'))
          return json({ slots: [{ inicio: '10:00', fin: '10:30' }] });
        if (path === '/api/citas/mias' && init?.method === 'POST')
          return json({ id: 'reservation-123' }, 201);
        if (path === '/api/citas/mias') return json({ items: [] });
        return json([]);
      }),
    );
    render(<CustomerLanding />);

    await screen.findByRole('option', { name: /Servicio real del catálogo/ });
    await waitFor(() =>
      expect((screen.getByLabelText('Profesional') as HTMLSelectElement).value).toBe(
        professional.id,
      ),
    );
    fireEvent.click(screen.getByRole('button', { name: /Ver horarios/ }));
    fireEvent.click(await screen.findByRole('button', { name: '10:00' }));
    fireEvent.click(screen.getByRole('button', { name: /Confirmar cita/ }));

    expect(await screen.findByText('RESERVA EXITOSA')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Mis citas/ }).getAttribute('href')).toBe('#mi-cuenta');
  });

  it('rechaza correo inválido en Ingresar antes de llamar a la API', async () => {
    const fetchMock = vi.fn(async (path: string) => {
      void path;
      return json([]);
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<CustomerLanding />);
    await screen.findByText('Todavía no hay productos activos publicados en el inventario.');
    fireEvent.click(screen.getByRole('button', { name: /Ingresar/ }));
    fireEvent.change(screen.getByLabelText('Correo electrónico'), {
      target: { value: 'correo-invalido' },
    });
    fireEvent.change(screen.getByLabelText('Contraseña', { exact: true }), {
      target: { value: 'clave-segura' },
    });
    fireEvent.submit(screen.getByRole('dialog').querySelector('form')!);

    expect((await screen.findByRole('alert')).textContent).toMatch(/correo electrónico válido/i);
    expect(
      fetchMock.mock.calls.some((call) => String(call[0]).includes('/identidad/sesiones')),
    ).toBe(false);
  });

  it('conserva el corte de la revista seleccionado durante registro e inicio de sesión', async () => {
    const professional = {
      id: 'professional-id',
      nombre: 'Profesional',
      especialidad: null,
      descripcion: null,
      servicios: [{ id: service.id }],
    };
    vi.stubGlobal(
      'fetch',
      vi.fn(async (path: string) => {
        if (path === '/api/publico/servicios') return json([service]);
        if (path === '/api/publico/profesionales') return json([professional]);
        if (path === '/api/identidad/clientes/registro') return json(account, 201);
        if (path === '/api/identidad/sesiones')
          return json({ accessToken: 'memory-test-token', user: account });
        if (path === '/api/identidad/perfil') return json(account);
        if (path === '/api/citas/mias') return json({ items: [] });
        return json([]);
      }),
    );
    render(<CustomerLanding />);
    fireEvent.click(await screen.findByRole('button', { name: /Elegir servicio/ }));
    expect((screen.getByLabelText('Servicio') as HTMLSelectElement).value).toBe(service.id);
    await fillRegistration();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect((screen.getByLabelText('Servicio') as HTMLSelectElement).value).toBe(service.id);
    expect((screen.getByLabelText('Profesional') as HTMLSelectElement).value).toBe(professional.id);
    expect(screen.getByRole('button', { name: /Ver horarios/ }).hasAttribute('disabled')).toBe(
      false,
    );
  });

  it('conserva el corte seleccionado al ingresar con una cuenta existente', async () => {
    const professional = {
      id: 'professional-id',
      nombre: 'Profesional',
      especialidad: null,
      descripcion: null,
      servicios: [{ id: service.id }],
    };
    vi.stubGlobal(
      'fetch',
      vi.fn(async (path: string) => {
        if (path === '/api/publico/servicios') return json([service]);
        if (path === '/api/publico/profesionales') return json([professional]);
        if (path === '/api/identidad/sesiones')
          return json({ accessToken: 'memory-test-token', user: account });
        if (path === '/api/identidad/perfil') return json(account);
        if (path === '/api/citas/mias') return json({ items: [] });
        return json([]);
      }),
    );
    render(<CustomerLanding />);
    fireEvent.click(await screen.findByRole('button', { name: /Elegir servicio/ }));
    fireEvent.click(screen.getByRole('button', { name: /Ingresar/ }));
    fireEvent.change(screen.getByLabelText('Correo electrónico'), {
      target: { value: account.email },
    });
    fireEvent.change(screen.getByLabelText('Contraseña', { exact: true }), {
      target: { value: 'mock-password' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Iniciar sesión/ }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect((screen.getByLabelText('Servicio') as HTMLSelectElement).value).toBe(service.id);
    expect((screen.getByLabelText('Profesional') as HTMLSelectElement).value).toBe(professional.id);
    expect(screen.getByRole('button', { name: /Ver horarios/ }).hasAttribute('disabled')).toBe(
      false,
    );
  });

  it('explica que el equipo debe asignar el corte antes de buscar horarios', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (path: string) => json(path === '/api/publico/servicios' ? [service] : [])),
    );
    render(<CustomerLanding />);
    fireEvent.click(await screen.findByRole('button', { name: /Elegir servicio/ }));
    expect(
      await screen.findByText(/todavía no está asignado a un profesional activo/),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: /Ver horarios/ }).hasAttribute('disabled')).toBe(
      true,
    );
  });

  it('explica cuando el catálogo no tiene servicios, sin insertar opciones de demostración', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json([])),
    );
    render(<CustomerLanding />);
    expect(
      await screen.findByText(/No hay servicios activos publicados para reservar/),
    ).toBeTruthy();
    expect((screen.getByLabelText('Servicio') as HTMLSelectElement).disabled).toBe(true);
  });

  it('permite reintentar la carga después de un fallo de red', async () => {
    let fail = true;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (path: string) => {
        if (path === '/api/publico/profesionales') return json([]);
        if (fail) throw new TypeError('network');
        return json([service]);
      }),
    );
    render(<CustomerLanding />);
    await screen.findByRole('button', { name: 'Reintentar carga de reservas' });
    fail = false;
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar carga de reservas' }));
    expect(await screen.findByRole('option', { name: /Servicio real del catálogo/ })).toBeTruthy();
  });

  async function fillRegistration(
    overrides: {
      dni?: string;
      confirmation?: string;
      password?: string;
      nombres?: string;
      submit?: boolean;
    } = {},
  ) {
    fireEvent.click(screen.getByRole('button', { name: /Ingresar/ }));
    fireEvent.click(screen.getByRole('button', { name: /Primera vez/ }));
    fireEvent.change(screen.getByLabelText('Nombres'), {
      target: { value: overrides.nombres ?? 'Cliente' },
    });
    fireEvent.change(screen.getByLabelText('Apellidos'), { target: { value: 'Prueba' } });
    fireEvent.change(screen.getByLabelText('DNI'), {
      target: { value: overrides.dni ?? '01234567' },
    });
    fireEvent.change(screen.getByLabelText('Celular'), { target: { value: '+51 900 000 000' } });
    fireEvent.change(screen.getByLabelText('Correo electrónico'), {
      target: { value: account.email },
    });
    fireEvent.change(screen.getByLabelText('Contraseña', { exact: true }), {
      target: { value: overrides.password ?? 'Test123!' },
    });
    fireEvent.change(screen.getByLabelText('Confirmar contraseña'), {
      target: { value: overrides.confirmation ?? overrides.password ?? 'Test123!' },
    });
    if (overrides.submit !== false)
      fireEvent.click(screen.getByRole('button', { name: /^Crear cuenta/ }));
  }

  it('rechaza un DNI incompleto sin enviar el registro', async () => {
    const fetchMock = vi.fn(async (path: string) => {
      void path;
      return json([]);
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<CustomerLanding />);
    await screen.findByText('Todavía no hay productos activos publicados en el inventario.');
    await fillRegistration({ dni: '1234567' });
    expect((screen.getByLabelText('DNI') as HTMLInputElement).checkValidity()).toBe(false);
    expect(
      fetchMock.mock.calls.some((call) => String(call[0]).includes('/clientes/registro')),
    ).toBe(false);
  });

  it('rechaza una confirmación distinta sin enviar el registro', async () => {
    const fetchMock = vi.fn(async (path: string) => {
      void path;
      return json([]);
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<CustomerLanding />);
    await fillRegistration({ confirmation: 'Different!' });
    expect((await screen.findByRole('alert')).textContent).toMatch(/contraseñas no coinciden/);
    expect(
      fetchMock.mock.calls.some((call) => String(call[0]).includes('/clientes/registro')),
    ).toBe(false);
  });

  it('rechaza contraseñas de registro menores a ocho caracteres sin enviar el registro', async () => {
    const fetchMock = vi.fn(async (path: string) => {
      void path;
      return json([]);
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<CustomerLanding />);
    await fillRegistration({ password: 'short' });
    expect((await screen.findByRole('alert')).textContent).toMatch(/al menos 8 caracteres/i);
    expect(
      fetchMock.mock.calls.some((call) => String(call[0]).includes('/clientes/registro')),
    ).toBe(false);
  });

  it('rechaza nombres compuestos sólo por espacios antes de enviar el registro', async () => {
    const fetchMock = vi.fn(async (path: string) => {
      void path;
      return json([]);
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<CustomerLanding />);
    await fillRegistration({ nombres: '  ', submit: false });
    fireEvent.submit(screen.getByRole('dialog').querySelector('form')!);
    expect((await screen.findByRole('alert')).textContent).toMatch(
      /nombres deben tener entre 2 y 80 caracteres/,
    );
    expect(
      fetchMock.mock.calls.some((call) => String(call[0]).includes('/clientes/registro')),
    ).toBe(false);
  });

  it('muestra y oculta las dos contraseñas independientemente, sin enviar formularios', () => {
    const fetchMock = vi.fn(async (path: string) => {
      void path;
      return json([]);
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<CustomerLanding />);
    fireEvent.click(screen.getByRole('button', { name: /Ingresar/ }));
    fireEvent.click(screen.getByRole('button', { name: /Primera vez/ }));
    const password = screen.getByLabelText('Contraseña', { exact: true });
    const confirmation = screen.getByLabelText('Confirmar contraseña');
    expect(password.getAttribute('type')).toBe('password');
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar contraseña' }));
    expect(password.getAttribute('type')).toBe('text');
    expect(confirmation.getAttribute('type')).toBe('password');
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar confirmación de contraseña' }));
    expect(confirmation.getAttribute('type')).toBe('text');
    fireEvent.click(screen.getByRole('button', { name: 'Ocultar contraseña' }));
    expect(password.getAttribute('type')).toBe('password');
    expect(
      fetchMock.mock.calls.some((call) => String(call[0]).includes('/clientes/registro')),
    ).toBe(false);
  });

  it('registra e inicia sesión sin presentar un fallo de Mis citas como fallo de acceso', async () => {
    const calls: Array<{ path: string; body?: string }> = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (path: string, init?: RequestInit) => {
        calls.push({ path, body: init?.body as string });
        if (path === '/api/identidad/clientes/registro') return json(account, 201);
        if (path === '/api/identidad/sesiones')
          return json({ accessToken: 'memory-test-token', user: account });
        if (path === '/api/identidad/perfil') return json(account);
        if (path === '/api/citas/mias') return json({ message: 'Internal server error' }, 500);
        return json(path === '/api/publico/servicios' ? [service] : []);
      }),
    );
    render(<CustomerLanding />);
    await fillRegistration();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(
      await screen.findByText(/Tu sesión está iniciada, pero no pudimos cargar tus citas/),
    ).toBeTruthy();
    expect(localStorage.getItem('barbers-client-token')).toBe('memory-test-token');
    expect(calls.filter((call) => call.path === '/api/identidad/clientes/registro')).toHaveLength(
      1,
    );
    expect(
      JSON.parse(calls.find((call) => call.path === '/api/identidad/clientes/registro')!.body!),
    ).toMatchObject({
      nombres: 'Cliente',
      apellidos: 'Prueba',
      dni: '01234567',
      email: account.email,
      confirmPassword: 'Test123!',
    });
    expect(screen.getByText('¡Registro exitoso! Tu cuenta fue creada.')).toBeTruthy();
    expect(
      Object.values(localStorage).some(
        (value) => value.includes('01234567') || value.includes('Test123!'),
      ),
    ).toBe(false);
  });

  it('informa si la cuenta se creó y el ingreso posterior falló, evitando repetir el registro', async () => {
    const fetchMock = vi.fn(async (path: string) => {
      if (path === '/api/identidad/clientes/registro') return json(account, 201);
      if (path === '/api/identidad/sesiones')
        return json({ message: 'Internal server error' }, 503);
      return json(path === '/api/publico/servicios' ? [service] : []);
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<CustomerLanding />);
    await fillRegistration();
    expect((await screen.findByRole('alert')).textContent).toMatch(/Tu cuenta se creó/);
    expect(screen.getByRole('heading', { name: 'Qué bueno verte.' })).toBeTruthy();
    expect(
      fetchMock.mock.calls.filter((call) => call[0] === '/api/identidad/clientes/registro'),
    ).toHaveLength(1);
  });
});
