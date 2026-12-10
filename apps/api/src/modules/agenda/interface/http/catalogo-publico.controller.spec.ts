import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { ServiciosService } from '../../application/servicios.service';
import { ProfesionalesService } from '../../application/profesionales.service';
import { CatalogoPublicoController } from './catalogo-publico.controller';

describe('Catálogo público de reservas (repositorio aislado)', () => {
  it('incluye modelos de páginas posteriores, sin truncar el catálogo a cien servicios', async () => {
    const listar = jest.fn(async ({ pagina }) => ({
      items: [{ id: `page-${pagina}`, categoria: 'corte' }],
      paginas: 2,
    }));
    const controller = new CatalogoPublicoController({ listar } as never, {} as never);
    expect((await controller.listarServicios()).map((row) => row.id)).toEqual(['page-1', 'page-2']);
    expect(listar).toHaveBeenLastCalledWith({ pagina: 2, limite: 100, activo: true }, false);
  });
  let app: INestApplication;
  let rows: object[];
  let filters: jest.Mock;
  beforeEach(async () => {
    rows = [
      {
        id: 'service-id',
        nombre: 'Servicio publicado',
        descripcion: null,
        precio: '25.00',
        duracionMinutos: 30,
        categoria: 'corte',
        activo: true,
      },
    ];
    filters = jest.fn(() => builder);
    const builder = {
      andWhere: (...args: unknown[]) => filters(...args),
      orderBy: () => builder,
      skip: () => builder,
      take: () => builder,
      getManyAndCount: async () => [rows, rows.length],
    };
    const service = new ServiciosService(
      { createQueryBuilder: () => builder } as never,
      new ConfigService(),
    );
    const module = await Test.createTestingModule({
      controllers: [CatalogoPublicoController],
      providers: [
        { provide: ServiciosService, useValue: service },
        { provide: ProfesionalesService, useValue: { listar: async () => [] } },
      ],
    }).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
  });
  afterEach(async () => {
    await app?.close();
  });

  it('permite consultar servicios sin iniciar sesión y filtra con BOOLEAN true', async () => {
    const response = await request(app.getHttpServer()).get('/api/publico/servicios').expect(200);
    expect(response.body).toEqual([
      {
        id: 'service-id',
        nombre: 'Servicio publicado',
        descripcion: null,
        precio: '25.00',
        duracionMinutos: 30,
        categoria: 'corte',
      },
    ]);
    expect(filters).toHaveBeenCalledWith('servicio.activo = :activoBase', { activoBase: true });
  });
  it('devuelve un catálogo vacío real sin inventar servicios', async () => {
    rows = [];
    await request(app.getHttpServer()).get('/api/publico/servicios').expect(200, []);
  });
  it('publica la fotografía y categoría del modelo sin campos administrativos', async () => {
    rows = [
      {
        id: 'model-id',
        nombre: 'Modelo',
        descripcion: 'Acabado',
        precio: '47.50',
        duracionMinutos: 30,
        categoria: 'corte',
        publico: 'ninos',
        imagen: '/services/ninos.jpg',
        imagenAlt: 'Corte infantil',
        activo: true,
        creadoEn: 'private',
      },
    ];
    const { body } = await request(app.getHttpServer()).get('/api/publico/servicios').expect(200);
    expect(body[0]).toMatchObject({
      id: 'model-id',
      publico: 'ninos',
      imagen: '/services/ninos.jpg',
      imagenAlt: 'Corte infantil',
      precio: '47.50',
    });
    expect(body[0]).not.toHaveProperty('creadoEn');
    expect(body[0]).not.toHaveProperty('activo');
  });
});
