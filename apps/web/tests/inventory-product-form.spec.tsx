import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { InventoryApp } from '../src/app/inventory-app';

const productId = '00000000-0000-4000-8000-000000000001';
const savedProduct = {
  id: productId,
  sku: 'CAM-REAL-001',
  nombre: 'Crema hidratante',
  marca: 'Ésika',
  descripcion: null,
  categoria: 'Cuidado facial',
  precio: '27.50',
  stock: 0,
  stockMinimo: 0,
  activo: true,
  imagen: '/api/publico/productos/00000000-0000-4000-8000-000000000001/imagen',
};

const response = (body: unknown, ok = true) => ({ ok, json: async () => body });
let fetchMock: ReturnType<typeof vi.fn>;
let products: (typeof savedProduct)[];

function fillProductForm(sku = 'CAM-REAL-001') {
  fireEvent.change(screen.getByPlaceholderText('SKU interno del producto'), {
    target: { value: sku },
  });
  fireEvent.change(screen.getByPlaceholderText('Nombre del producto'), {
    target: { value: 'Crema hidratante' },
  });
  fireEvent.change(screen.getByLabelText('Precio (S/)'), { target: { value: '27.50' } });
  fireEvent.change(screen.getByLabelText('Marca'), { target: { value: 'Ésika' } });
  fireEvent.change(screen.getByLabelText('Categoría'), { target: { value: 'Champú' } });
}

describe('Formulario de producto del inventario', () => {
  beforeEach(() => {
    products = [];
    localStorage.clear();
    localStorage.setItem('barbers-token', 'token-simulado-de-prueba');
    fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.startsWith('/api/inventario/productos?')) return response({ items: products });
      if (url === '/api/inventario/productos' && init?.method === 'POST') {
        const payload = JSON.parse(String(init.body)) as Partial<typeof savedProduct>;
        products = [
          { ...savedProduct, ...payload, precio: String(payload.precio ?? savedProduct.precio) },
        ];
        return response({ id: productId });
      }
      if (url === `/api/inventario/productos/${productId}` && init?.method === 'PATCH') {
        const payload = JSON.parse(String(init.body)) as Partial<typeof savedProduct>;
        products = products.map((product) =>
          product.id === productId ? { ...product, ...payload } : product,
        );
        return response({ id: productId });
      }
      if (
        url.endsWith(`/api/inventario/productos/${productId}/imagen`) &&
        init?.method === 'POST'
      ) {
        products = products.map((product) =>
          product.id === productId ? { ...product, imagen: savedProduct.imagen } : product,
        );
        return response({ imagen: savedProduct.imagen });
      }
      throw new Error(`Solicitud inesperada en prueba aislada: ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.unstubAllGlobals();
  });

  it('mantiene Guardar producto en el pie visible del formulario largo', async () => {
    render(<InventoryApp />);
    await waitFor(() => expect(screen.getByText('API conectada')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /Nuevo producto/ }));

    const saveButton = screen.getByRole('button', { name: /Guardar producto/ });
    const fields = screen
      .getByPlaceholderText('SKU interno del producto')
      .closest('.inventory-product-fields');
    expect(saveButton.closest('.inventory-product-form-actions')).toBeTruthy();
    expect(fields?.parentElement).toBe(saveButton.closest('form'));
  });

  it('rechaza SKU de prueba antes de llamar a la API', async () => {
    render(<InventoryApp />);
    await waitFor(() => expect(screen.getByText('API conectada')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /Nuevo producto/ }));
    fillProductForm('DEMO-001');

    fireEvent.submit(screen.getByRole('button', { name: /Guardar producto/ }).closest('form')!);

    expect(await screen.findByRole('alert')).toHaveTextContent('reservados para pruebas');
    expect(
      fetchMock.mock.calls.some(
        ([url, init]) => String(url) === '/api/inventario/productos' && init?.method === 'POST',
      ),
    ).toBe(false);
  });

  it('permite actualizar la fotografía de un producto existente conservando su SKU DEMO-', async () => {
    products = [{ ...savedProduct, sku: 'DEMO-REAL-001', imagen: '' }];
    render(<InventoryApp />);
    await waitFor(() => expect(screen.getByText('API conectada')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Editar Crema hidratante' }));

    const photo = new window.File(
      [Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10])],
      'producto.png',
      { type: 'image/png' },
    );
    fireEvent.change(document.querySelector<HTMLInputElement>('input[name="fotografia"]')!, {
      target: { files: [photo] },
    });
    fireEvent.submit(screen.getByRole('button', { name: /Guardar cambios/ }).closest('form')!);

    await waitFor(() => expect(screen.getByText('Producto actualizado.')).toBeTruthy());
    const updateCall = fetchMock.mock.calls.find(
      ([url, init]) =>
        String(url) === `/api/inventario/productos/${productId}` && init?.method === 'PATCH',
    );
    expect(JSON.parse(String(updateCall?.[1]?.body)).sku).toBe('DEMO-REAL-001');
    expect(fetchMock.mock.calls.map(([url]) => String(url))).toContain(
      `/api/inventario/productos/${productId}/imagen`,
    );
  });

  it('rechaza cambiar un producto existente a un SKU DEMO-', async () => {
    products = [{ ...savedProduct }];
    render(<InventoryApp />);
    await waitFor(() => expect(screen.getByText('API conectada')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Editar Crema hidratante' }));
    fireEvent.change(screen.getByPlaceholderText('SKU interno del producto'), {
      target: { value: 'DEMO-002' },
    });
    fireEvent.submit(screen.getByRole('button', { name: /Guardar cambios/ }).closest('form')!);

    expect(await screen.findByRole('alert')).toHaveTextContent('reservados para pruebas');
    expect(
      fetchMock.mock.calls.some(
        ([url, init]) =>
          String(url) === `/api/inventario/productos/${productId}` && init?.method === 'PATCH',
      ),
    ).toBe(false);
  });

  it('valida el precio antes de enviar el formulario', async () => {
    render(<InventoryApp />);
    await waitFor(() => expect(screen.getByText('API conectada')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /Nuevo producto/ }));
    fillProductForm();
    fireEvent.change(screen.getByLabelText('Precio (S/)'), { target: { value: '0' } });

    fireEvent.submit(screen.getByRole('button', { name: /Guardar producto/ }).closest('form')!);

    expect(await screen.findByRole('alert')).toHaveTextContent('precio positivo');
    expect(
      fetchMock.mock.calls.some(
        ([url, init]) => String(url) === '/api/inventario/productos' && init?.method === 'POST',
      ),
    ).toBe(false);
  });

  it('muestra en el formulario el error devuelto por la API', async () => {
    fetchMock.mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.startsWith('/api/inventario/productos?')) return response({ items: [] });
      if (url === '/api/inventario/productos' && init?.method === 'POST')
        return response({ message: 'Ya existe un producto con ese SKU.' }, false);
      throw new Error(`Solicitud inesperada en prueba aislada: ${url}`);
    });
    render(<InventoryApp />);
    await waitFor(() => expect(screen.getByText('API conectada')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /Nuevo producto/ }));
    fillProductForm();

    fireEvent.submit(screen.getByRole('button', { name: /Guardar producto/ }).closest('form')!);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Ya existe un producto con ese SKU.',
    );
    expect(screen.getByRole('heading', { name: 'Nuevo producto' })).toBeTruthy();
  });

  it('guarda la categoría escrita al elegir OTROS y la ofrece para reutilizarla', async () => {
    render(<InventoryApp />);
    await waitFor(() => expect(screen.getByText('API conectada')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /Nuevo producto/ }));
    fillProductForm();
    fireEvent.change(screen.getByLabelText('Categoría'), {
      target: { value: '__other_category__' },
    });
    const newCategoryInput = screen.getByLabelText(
      'Escribe la nueva categoría',
    ) as HTMLInputElement;
    expect(newCategoryInput.required).toBe(true);
    fireEvent.submit(screen.getByRole('button', { name: /Guardar producto/ }).closest('form')!);
    expect(await screen.findByRole('alert')).toHaveTextContent('Escribe la nueva categoría');
    fireEvent.change(newCategoryInput, { target: { value: 'Cosmética natural' } });

    fireEvent.submit(screen.getByRole('button', { name: /Guardar producto/ }).closest('form')!);

    await waitFor(() => expect(screen.getByText('Producto registrado.')).toBeTruthy());
    const createCall = fetchMock.mock.calls.find(
      ([url, init]) => String(url) === '/api/inventario/productos' && init?.method === 'POST',
    );
    const payload = JSON.parse(String(createCall?.[1]?.body)) as { categoria: string };
    expect(payload.categoria).toBe('Cosmética natural');
    expect(payload.categoria).not.toBe('OTROS');

    fireEvent.click(screen.getByRole('button', { name: /Nuevo producto/ }));
    expect(screen.getByRole('option', { name: 'Cosmética natural' })).toBeTruthy();
  });

  it('envía el producto y la fotografía con peticiones simuladas y confirma el resultado', async () => {
    render(<InventoryApp />);
    await waitFor(() => expect(screen.getByText('API conectada')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /Nuevo producto/ }));
    fillProductForm();
    const photo = new window.File(
      [Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10])],
      'producto.png',
      { type: 'image/png' },
    );
    const photoInput = document.querySelector<HTMLInputElement>('input[name="fotografia"]')!;
    fireEvent.change(photoInput, { target: { files: [photo] } });
    expect(photoInput.files?.[0]?.name).toBe('producto.png');

    fireEvent.submit(screen.getByRole('button', { name: /Guardar producto/ }).closest('form')!);

    await waitFor(() => expect(screen.getByText('Producto registrado.')).toBeTruthy());
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/inventario/productos',
      expect.objectContaining({ method: 'POST' }),
    );
    expect(fetchMock.mock.calls.map(([url]) => String(url))).toContain(
      `/api/inventario/productos/${productId}/imagen`,
    );
  });

  it('no crea el producto si la fotografía supera el límite', async () => {
    render(<InventoryApp />);
    await waitFor(() => expect(screen.getByText('API conectada')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /Nuevo producto/ }));
    fillProductForm();
    const photo = new window.File([new Uint8Array(5 * 1024 * 1024 + 1)], 'pesada.png', {
      type: 'image/png',
    });
    const photoInput = document.querySelector<HTMLInputElement>('input[name="fotografia"]')!;
    fireEvent.change(photoInput, { target: { files: [photo] } });
    expect(photoInput.files?.[0]?.name).toBe('pesada.png');

    fireEvent.submit(screen.getByRole('button', { name: /Guardar producto/ }).closest('form')!);

    expect(await screen.findByRole('alert')).toHaveTextContent('no puede superar los 5 MB');
    expect(
      fetchMock.mock.calls.some(
        ([url, init]) => String(url) === '/api/inventario/productos' && init?.method === 'POST',
      ),
    ).toBe(false);
  });
});
