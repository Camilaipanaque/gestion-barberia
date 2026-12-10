import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getWhatsAppUrl, WhatsAppButton, WHATSAPP_MESSAGE } from '../src/shared/ui/whatsapp-button';

// Synthetic test input, never written to the frontend's environment configuration.
const testPhone = `1${'2'.repeat(10)}`;

describe('Contacto compartido de WhatsApp', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'requestAnimationFrame',
      vi.fn(() => 0),
    );
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('no crea un destino cuando falta el número o su formato no es válido', () => {
    for (const phone of [
      undefined,
      '',
      '   ',
      'pendiente',
      '0000000000',
      '123',
      '+12example3456789',
      '1'.repeat(16),
    ]) {
      expect(getWhatsAppUrl(phone)).toBeNull();
    }
  });

  it('conserva el número internacional y el mensaje exacto con codificación de URL', () => {
    const url = new URL(
      getWhatsAppUrl(`+${testPhone.slice(0, 1)} (${testPhone.slice(1, 4)}) ${testPhone.slice(4)}`)!,
    );
    expect(url.origin).toBe('https://wa.me');
    expect(url.pathname).toBe(`/${testPhone}`);
    expect(url.searchParams.get('text')).toBe(
      'Hola, quiero consultar sobre los servicios de Barbers Shop Camila',
    );
    expect(WHATSAPP_MESSAGE).toBe(url.searchParams.get('text'));
  });

  it('muestra el icono inactivo sin inventar un enlace si no está configurado', () => {
    render(<WhatsAppButton phone="" />);
    expect(
      screen.getByRole('button', { name: /WhatsApp/ }).getAttribute('disabled'),
    ).not.toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('usa el número autorizado y el mensaje solicitado si no hay variable de entorno', () => {
    render(<WhatsAppButton />);
    const url = new URL(
      screen.getByRole('link', { name: /Contactar.*WhatsApp/ }).getAttribute('href')!,
    );
    expect(url.href).toBe(
      'https://wa.me/51932397152?text=Hola%2C%20quiero%20consultar%20sobre%20los%20servicios%20de%20Barbers%20Shop%20Camila',
    );
  });

  it('abre el contacto configurado en otra pestaña con las protecciones del enlace', () => {
    render(<WhatsAppButton phone={testPhone} />);
    const link = screen.getByRole('link', { name: /Contactar.*WhatsApp/ });
    expect(link.getAttribute('href')).toBe(getWhatsAppUrl(testPhone));
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
  });
});
