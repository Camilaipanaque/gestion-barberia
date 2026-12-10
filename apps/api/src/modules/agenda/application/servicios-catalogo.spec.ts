import { ConfigService } from '@nestjs/config';
import { validate } from 'class-validator';
import { ServiciosService } from './servicios.service';
import { CrearServicioDto } from '../interface/http/dto/crear-servicio.dto';
import { ActualizarServicioDto } from '../interface/http/dto/actualizar-servicio.dto';
import { CategoriaServicio } from '../domain/categoria-servicio';

describe('Modelos de corte reutilizando servicios', () => {
  it('elimina solo sin historial y protege citas y ventas sin modificar sus relaciones', async () => {
    const repo = {
      findOne: jest.fn(async () => ({ id: 'id' })),
      delete: jest.fn(async () => ({ affected: 1 })),
    };
    const manager = { getRepository: () => repo, query: jest.fn().mockResolvedValue([]) };
    const service = new ServiciosService(
      { manager: { transaction: async (fn: any) => fn(manager) } } as never,
      new ConfigService(),
    );
    expect(await service.eliminar('id')).toEqual({ eliminado: true });
    repo.delete.mockClear();
    manager.query.mockResolvedValue([{ id: 'history' }]);
    await expect(service.eliminar('id')).rejects.toThrow('citas o ventas');
    expect(repo.delete).not.toHaveBeenCalled();
  });
  it('guarda modelo y modifica precio, fotografía, público y estado sin cambiar su UUID', async () => {
    const repo = {
      findOne: jest.fn().mockResolvedValue(null),
      create: jest.fn((x) => ({ ...x, id: 'existing-uuid' })),
      save: jest.fn(async (x) => x),
    };
    const service = new ServiciosService(repo as never, new ConfigService());
    const saved = await service.crear({
      nombre: 'Modelo de prueba',
      descripcion: 'Acabado',
      precio: 47.5,
      duracionMinutos: 30,
      categoria: CategoriaServicio.CORTE,
      publico: 'caballeros',
      imagen: '/services/caballeros.jpg',
      imagenAlt: 'Corte',
    });
    expect(saved).toMatchObject({
      id: 'existing-uuid',
      precio: '47.50',
      publico: 'caballeros',
      imagen: '/services/caballeros.jpg',
      activo: true,
    });
    repo.findOne.mockResolvedValue(saved);
    const updated = await service.actualizar(saved.id, {
      precio: 49.9,
      publico: 'damas',
      imagen: '/services/damas.jpg',
      activo: false,
    });
    expect(updated).toMatchObject({
      id: saved.id,
      precio: '49.90',
      publico: 'damas',
      imagen: '/services/damas.jpg',
      activo: false,
    });
    expect(
      await service.actualizar(saved.id, { publico: null, imagen: null, imagenAlt: null }),
    ).toMatchObject({ publico: null, imagen: null, imagenAlt: null });
  });
  it('rechaza categorías inventadas y rutas de fotografía externas o con traversal', async () => {
    for (const values of [
      { publico: 'inventado' },
      { imagen: 'https://external.test/a.jpg' },
      { imagen: '/services/../private.jpg' },
      { imagen: '//external.test/a.jpg' },
    ]) {
      const dto = Object.assign(new ActualizarServicioDto(), values);
      expect((await validate(dto)).length).toBeGreaterThan(0);
    }
    expect(
      await validate(Object.assign(new ActualizarServicioDto(), { publico: null, imagen: null })),
    ).toHaveLength(0);
    const dto = Object.assign(new CrearServicioDto(), {
      nombre: 'Modelo',
      precio: 12.5,
      duracionMinutos: 30,
      categoria: 'corte',
      publico: 'ninos',
      imagen: '/services/corte-ninos.webp',
    });
    expect(await validate(dto)).toHaveLength(0);
  });
});
