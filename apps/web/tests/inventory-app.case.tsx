import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { InventoryApp } from '../src/app/inventory-app';

const inventoryFixture = [
  {
    id: 'test-oil',
    sku: 'REAL-OIL-01',
    nombre: 'Aceite para barba',
    precio: '28.00',
    stock: 2,
    stockMinimo: 5,
    activo: true,
  },
  {
    id: 'test-powder',
    sku: 'REAL-POWDER-01',
    nombre: 'Polvo texturizador',
    precio: '32.00',
    stock: 3,
    stockMinimo: 5,
    activo: true,
  },
  {
    id: 'test-wax',
    sku: 'REAL-WAX-01',
    nombre: 'Cera modeladora',
    precio: '35.00',
    stock: 20,
    stockMinimo: 5,
    activo: true,
  },
];

describe('[Component:Inventario] InventoryApp', () => {
  beforeEach(() => {
    localStorage.setItem('barbers-token', 'unit-test-token');
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ items: inventoryFixture, paginas: 1 }),
      }),
    );
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.unstubAllGlobals();
  });

  it('[Minor][Fast] filtra el catálogo y deja visibles solo los productos con stock bajo', async () => {
    render(<InventoryApp />);
    await screen.findByText('Aceite para barba');

    fireEvent.click(screen.getByRole('button', { name: /Stock bajo/ }));

    expect(screen.getByText('Aceite para barba')).toBeTruthy();
    expect(screen.getByText('Polvo texturizador')).toBeTruthy();
    expect(screen.queryByText('Cera modeladora')).toBeNull();
  });

  it('[Minor][Fast] busca productos por nombre en el catálogo', async () => {
    render(<InventoryApp />);
    await screen.findByText('Cera modeladora');

    fireEvent.change(screen.getByPlaceholderText('Buscar producto o SKU...'), {
      target: { value: 'Cera' },
    });

    expect(screen.getByText('Cera modeladora')).toBeTruthy();
    expect(screen.queryByText('Aceite para barba')).toBeNull();
  });

  it('[Core][Fast] pide iniciar sesión antes de crear un producto real', () => {
    localStorage.removeItem('barbers-token');
    render(<InventoryApp />);

    fireEvent.click(screen.getByRole('button', { name: /Nuevo producto/ }));

    expect(screen.getByRole('heading', { name: 'Inicia sesión' })).toBeTruthy();
    expect(screen.getByText(/vista previa es solo demostrativa/i)).toBeTruthy();
  });
});
