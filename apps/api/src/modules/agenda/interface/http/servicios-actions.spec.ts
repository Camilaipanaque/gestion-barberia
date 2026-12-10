import { INestApplication, UnauthorizedException, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import { unlink } from 'node:fs/promises';
import request from 'supertest';
import { ServiciosController } from './servicios.controller';
import { CatalogoPublicoController } from './catalogo-publico.controller';
import { ServiciosService } from '../../application/servicios.service';
import { ProfesionalesService } from '../../application/profesionales.service';
import { IdentidadService } from '../../../identidad/application/identidad.service';
import { servicePhotoPath } from '../../application/service-photos';

describe('Acciones del catálogo HTTP (sin MySQL)', () => {
  let app: INestApplication;
  const uploaded: string[] = [];
  const id = randomUUID();
  const actions = {
    crear: jest.fn(async (x) => ({ ...x, id })),
    actualizar: jest.fn(async (_id, x) => ({ ...x, id: _id })),
    eliminar: jest.fn(async () => ({ eliminado: true })),
    listar: jest.fn(async () => ({ items: [] })),
  };
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=',
    'base64',
  );
  beforeAll(async () => {
    const mod = await Test.createTestingModule({
      controllers: [ServiciosController, CatalogoPublicoController],
      providers: [
        { provide: ServiciosService, useValue: actions },
        { provide: ProfesionalesService, useValue: {} },
        {
          provide: IdentidadService,
          useValue: {
            authenticate: async (token: string) => {
              if (!['admin', 'recepcion', 'cliente', 'barbero'].includes(token))
                throw new UnauthorizedException();
              return { user: { role: token }, sessionId: 'isolated' };
            },
          },
        },
      ],
    }).compile();
    app = mod.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }),
    );
    await app.init();
  });
  afterAll(async () => {
    await app?.close();
    for (const name of uploaded) await unlink(servicePhotoPath(name));
  });
  it('exige autenticación y permisos reales en altas, fotos, edición y eliminación', async () => {
    await request(app.getHttpServer()).post('/api/servicios').send({}).expect(401);
    await request(app.getHttpServer())
      .post('/api/servicios/imagen')
      .set('Authorization', 'Bearer cliente')
      .attach('imagen', png, 'photo.png')
      .expect(403);
    await request(app.getHttpServer())
      .patch(`/api/servicios/${id}`)
      .set('Authorization', 'Bearer barbero')
      .send({ precio: 13 })
      .expect(403);
    await request(app.getHttpServer())
      .delete(`/api/servicios/${id}`)
      .set('Authorization', 'Bearer recepcion')
      .expect(403);
    await request(app.getHttpServer())
      .delete(`/api/servicios/${id}`)
      .set('Authorization', 'Bearer admin')
      .expect(200, { eliminado: true });
  });
  it('sube una foto persistente, la sirve públicamente y admite su ruta en crear y editar', async () => {
    const { body } = await request(app.getHttpServer())
      .post('/api/servicios/imagen')
      .set('Authorization', 'Bearer admin')
      .attach('imagen', png, 'photo.png')
      .expect(201);
    uploaded.push(body.imagen.split('/').pop());
    expect(body.imagen).toMatch(/^\/api\/publico\/servicios\/imagenes\/[0-9a-f-]+\.png$/);
    await request(app.getHttpServer())
      .get(body.imagen)
      .expect('Content-Type', /image\/png/)
      .expect('X-Content-Type-Options', 'nosniff')
      .expect(200);
    await request(app.getHttpServer()).get(body.imagen).expect(200);
    await request(app.getHttpServer())
      .post('/api/servicios')
      .set('Authorization', 'Bearer admin')
      .send({
        nombre: 'Modelo aislado',
        descripcion: 'Descripción aislada',
        precio: 13.5,
        duracionMinutos: 30,
        categoria: 'corte',
        publico: 'damas',
        imagen: body.imagen,
      })
      .expect(201);
    await request(app.getHttpServer())
      .patch(`/api/servicios/${id}`)
      .set('Authorization', 'Bearer admin')
      .send({ precio: 15, activo: false, imagen: body.imagen })
      .expect(200);
  });
  it('rechaza archivos falsos, excesivos y rutas inexistentes sin servir archivos privados', async () => {
    await request(app.getHttpServer())
      .post('/api/servicios/imagen')
      .set('Authorization', 'Bearer admin')
      .attach('imagen', Buffer.from('<script>bad</script>'), 'photo.png')
      .expect(400);
    await request(app.getHttpServer())
      .post('/api/servicios/imagen')
      .set('Authorization', 'Bearer admin')
      .attach('imagen', Buffer.alloc(5 * 1024 * 1024 + 1), 'photo.png')
      .expect(413);
    await request(app.getHttpServer())
      .get('/api/publico/servicios/imagenes/private.env')
      .expect(404);
    await request(app.getHttpServer())
      .get(`/api/publico/servicios/imagenes/${randomUUID()}.png`)
      .expect(404);
  });
});
