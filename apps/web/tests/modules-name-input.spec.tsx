import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ModulesApp } from '../src/app/modules-app';

const json = (body: unknown) =>
  new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });

const admin = {
  id: 'admin-test',
  fullName: 'Administradora Prueba',
  email: 'admin@example.test',
  role: 'admin',
};

function prepareAdminPage(path: '/clientes' | '/usuarios') {
  window.history.replaceState({}, '', path);
  localStorage.setItem('barbers-token', 'isolated-admin-token');
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/identidad/perfil')) return json(admin);
      if (url.includes('/api/clientes')) return json({ items: [], paginas: 1 });
      return json({ items: [], paginas: 1 });
    }),
  );
}

describe('Validación de nombres en administración', () => {
  afterEach(() => {
    cleanup();
    localStorage.clear();
    window.history.replaceState({}, '', '/');
    vi.unstubAllGlobals();
  });

  it('filtra números de nombres y apellidos al registrar un cliente', async () => {
    prepareAdminPage('/clientes');
    render(<ModulesApp />);
    fireEvent.click(await screen.findByRole('button', { name: /Nuevo registro/ }));

    const nombres = screen.getByLabelText('Nombres') as HTMLInputElement;
    const apellidos = screen.getByLabelText('Apellidos') as HTMLInputElement;
    fireEvent.change(nombres, { target: { value: 'María2 José' } });
    fireEvent.change(apellidos, { target: { value: 'Peña3 Ñahui' } });

    expect(nombres.value).toBe('María José');
    expect(apellidos.value).toBe('Peña Ñahui');
  });

  it('filtra números del nombre completo al crear una cuenta administrativa', async () => {
    prepareAdminPage('/usuarios');
    render(<ModulesApp />);
    fireEvent.click(await screen.findByRole('button', { name: /Nuevo registro/ }));

    const fullName = screen.getByLabelText('Nombre completo') as HTMLInputElement;
    fireEvent.change(fullName, { target: { value: 'María2 del Río' } });

    expect(fullName.value).toBe('María del Río');
  });
});
