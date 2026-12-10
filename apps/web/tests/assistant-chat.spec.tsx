import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AssistantChat } from '../src/shared/ui/assistant-chat';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Asistente Barbers Shop Camila', () => {
  it('presenta el aviso de privacidad y conserva los accesos a reserva y tienda', () => {
    render(<AssistantChat />);
    fireEvent.click(screen.getByRole('button', { name: /Abrir Asistente/ }));

    expect(screen.getByText('Asistente Barbers Shop Camila')).toBeTruthy();
    expect(screen.getByText(/Tu consulta se envía a Gemini/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Reservar' }).getAttribute('href')).toBe('/reservar');
    expect(screen.getByRole('link', { name: 'Tienda' }).getAttribute('href')).toBe('/tienda');
  });

  it('envía la consulta sin credenciales y muestra la respuesta del backend', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ respuesta: 'El catálogo muestra los precios actuales.' }), {
        status: 200,
      }),
    );
    vi.stubGlobal('fetch', fetchMock);
    render(<AssistantChat />);
    fireEvent.click(screen.getByRole('button', { name: /Abrir Asistente/ }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Escribe tu consulta' }), {
      target: { value: '¿Qué servicios ofrecen?' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar consulta' }));

    await waitFor(() =>
      expect(screen.getByText('El catálogo muestra los precios actuales.')).toBeTruthy(),
    );
    const [, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(options.credentials).toBeUndefined();
    expect(options.headers).toEqual({ 'Content-Type': 'application/json' });
    expect(JSON.parse(String(options.body))).toEqual({ mensaje: '¿Qué servicios ofrecen?' });
  });

  it('comunica los límites gratuitos usando el mensaje del backend', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ message: 'Se alcanzó el límite gratuito temporal.' }), {
          status: 429,
        }),
      ),
    );
    render(<AssistantChat />);
    fireEvent.click(screen.getByRole('button', { name: /Abrir Asistente/ }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Escribe tu consulta' }), {
      target: { value: '¿Tienen cera?' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar consulta' }));
    await waitFor(() =>
      expect(screen.getByText('Se alcanzó el límite gratuito temporal.')).toBeTruthy(),
    );
  });
});
