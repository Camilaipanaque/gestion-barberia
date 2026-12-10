import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { HaircutCatalog } from '../src/app/haircut-catalog';

afterEach(cleanup);
const model = {
  id: 'real-id',
  nombre: 'Modelo del salón',
  descripcion: 'Descripción del salón',
  precio: '47.50',
  categoria: 'corte',
  publico: 'caballeros',
  imagen: '/services/caballeros.jpg',
  imagenAlt: 'Acabado del corte',
};
it('filtra por público, excluye inactivos y reserva el identificador real con su precio', () => {
  const onSelect = vi.fn();
  render(
    <HaircutCatalog
      services={[
        model,
        { ...model, id: 'hidden', nombre: 'Inactivo', activo: false },
        { ...model, id: 'woman', nombre: 'Modelo dama', publico: 'damas' },
      ]}
      loading={false}
      error=""
      onSelect={onSelect}
      onRetry={vi.fn()}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Caballeros' }));
  expect(screen.queryByText('Inactivo')).toBeNull();
  expect(screen.queryByText('Modelo dama')).toBeNull();
  expect(screen.getByText(/47[.,]50/)).toBeTruthy();
  expect(screen.getByAltText('Acabado del corte').getAttribute('src')).toBe(model.imagen);
  fireEvent.click(screen.getByRole('button', { name: /Reservar este corte/ }));
  expect(onSelect).toHaveBeenCalledWith(model.id);
  fireEvent.click(screen.getByRole('button', { name: 'Damas' }));
  expect(screen.getByText('Modelo dama')).toBeTruthy();
  expect(screen.queryByText(model.nombre)).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Niños' }));
  expect(screen.getByRole('status').textContent).toContain('Todavía no hay modelos');
});
it('abre detalles desde foto y botón y reserva desde el diálogo', () => {
  const onSelect = vi.fn();
  render(
    <HaircutCatalog
      services={[model]}
      loading={false}
      error=""
      onSelect={onSelect}
      onRetry={vi.fn()}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: /Ver fotografía y detalles/ }));
  expect(screen.getByRole('dialog').textContent).toContain(model.descripcion);
  fireEvent.click(screen.getByRole('button', { name: 'Cerrar detalles' }));
  expect(screen.queryByRole('dialog')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Ver detalles' }));
  fireEvent.click(screen.getByRole('button', { name: 'Reservar' }));
  expect(onSelect).toHaveBeenCalledWith(model.id);
  expect(screen.queryByRole('dialog')).toBeNull();
});
it('conserva cortes clasificados sin foto y excluye los que no tienen público', () => {
  render(
    <HaircutCatalog
      services={[
        { ...model, publico: null },
        { ...model, id: 'missing-photo', imagen: null },
      ]}
      loading={false}
      error=""
      onSelect={vi.fn()}
      onRetry={vi.fn()}
    />,
  );
  expect(screen.getByText(model.nombre)).toBeTruthy();
  expect(screen.getAllByRole('img')).toHaveLength(1);
  expect(screen.getByRole('img').getAttribute('src')).toBe('/services/corte-predeterminado.svg');
});
it('sustituye una fotografía fallida y rechaza direcciones externas', () => {
  const props = { loading: false, error: '', onSelect: vi.fn(), onRetry: vi.fn() };
  const { rerender } = render(<HaircutCatalog {...props} services={[model]} />);
  fireEvent.error(screen.getByAltText('Acabado del corte'));
  expect(screen.getByRole('img').getAttribute('alt')).toContain('Fotografía pendiente');
  rerender(
    <HaircutCatalog
      {...props}
      services={[{ ...model, imagen: 'https://external.test/image.jpg' }]}
    />,
  );
  expect(screen.getByRole('img').getAttribute('src')).toBe('/services/corte-predeterminado.svg');
});
it('recupera las fotos persistidas al montar de nuevo y permite reservar en las tres categorías', () => {
  const onSelect = vi.fn();
  const services = ['caballeros', 'damas', 'ninos'].map((publico) => ({
    ...model,
    id: publico,
    publico,
    imagen: `/api/publico/servicios/imagenes/12345678-1234-1234-1234-123456789abc.png`,
  }));
  const props = { services, loading: false, error: '', onSelect, onRetry: vi.fn() };
  const first = render(<HaircutCatalog {...props} />);
  first.unmount();
  render(<HaircutCatalog {...props} />);
  for (const [label, id] of [
    ['Caballeros', 'caballeros'],
    ['Damas', 'damas'],
    ['Niños', 'ninos'],
  ]) {
    fireEvent.click(screen.getByRole('button', { name: label }));
    expect(screen.getByRole('img').getAttribute('src')).toBe(services[0]!.imagen);
    fireEvent.click(screen.getByRole('button', { name: /Ver fotografía y detalles/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Reservar' }));
    expect(onSelect).toHaveBeenLastCalledWith(id);
  }
});
