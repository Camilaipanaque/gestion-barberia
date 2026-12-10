import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, DataSource, Repository } from 'typeorm';
import { AuditoriaEntity } from '../../auditoria/auditoria.entity';
import { ClienteEntity } from '../../clientes/infrastructure/persistence/cliente.entity';
import { UserRole } from '../../identidad/domain/user-role';
import { UserEntity } from '../../identidad/infrastructure/persistence/user.entity';
import { CreateFeedbackDto } from '../interface/http/dto/create-feedback.dto';
import {
  CustomerFeedbackEntity,
  FeedbackStatus,
  FeedbackType,
} from '../infrastructure/persistence/customer-feedback.entity';

@Injectable()
export class CustomerFeedbackService {
  constructor(
    @InjectRepository(CustomerFeedbackEntity)
    private readonly feedback: Repository<CustomerFeedbackEntity>,
    @InjectRepository(ClienteEntity) private readonly clientes: Repository<ClienteEntity>,
    @InjectRepository(UserEntity) private readonly usuarios: Repository<UserEntity>,
    @InjectRepository(AuditoriaEntity) private readonly auditoria: Repository<AuditoriaEntity>,
    private readonly dataSource: DataSource,
  ) {}

  async crear(userId: string, clientId: string | null, input: CreateFeedbackDto) {
    if (!clientId)
      throw new ForbiddenException('La cuenta no tiene un perfil de cliente asociado.');
    const account = await this.usuarios.findOne({
      where: { id: userId, clientId, role: UserRole.CLIENT, active: true },
    });
    if (!account) throw new ForbiddenException('La cuenta no está vinculada a un cliente activo.');
    const client = await this.clientes.findOne({ where: { id: clientId, activo: true } });
    if (!client) throw new ForbiddenException('El perfil de cliente no está activo.');

    const message = input.mensaje.trim();
    const subject = input.asunto?.trim() || null;
    if (message.length < 10 || message.length > 3000)
      throw new BadRequestException('El mensaje debe tener entre 10 y 3000 caracteres.');
    if (input.tipo === 'opinion') {
      if (
        !Number.isInteger(input.calificacion) ||
        Number(input.calificacion) < 1 ||
        Number(input.calificacion) > 5
      ) {
        throw new BadRequestException('La opinión necesita una calificación de 1 a 5 estrellas.');
      }
    } else {
      if (input.calificacion !== undefined)
        throw new BadRequestException('Las sugerencias y reclamos no admiten calificación.');
      if (!subject)
        throw new BadRequestException('Escribe un asunto para la sugerencia o el reclamo.');
    }
    const cutoff = new Date(Date.now() - 15 * 60_000);
    const recentCount = await this.feedback.count({
      where: { cliente: { id: clientId }, creadoEn: Between(cutoff, new Date()) },
    });
    if (recentCount >= 5)
      throw new ConflictException(
        'Alcanzaste el límite temporal de mensajes. Intenta nuevamente más tarde.',
      );

    const saved = await this.feedback.save(
      this.feedback.create({
        cliente: client,
        enviadoPor: account,
        tipo: input.tipo,
        calificacion: input.tipo === 'opinion' ? Number(input.calificacion) : null,
        asunto: subject,
        mensaje: message,
        estado: input.tipo === 'opinion' ? 'pending_approval' : 'received',
        respuesta: null,
        revisadoEn: null,
        revisadoPor: null,
        respondidoEn: null,
        respondidoPor: null,
      }),
    );
    return this.proyeccion(saved);
  }

  async listarMios(clientId: string | null) {
    if (!clientId)
      throw new ForbiddenException('La cuenta no tiene un perfil de cliente asociado.');
    const items = await this.feedback.find({
      where: { cliente: { id: clientId } },
      order: { creadoEn: 'DESC' },
    });
    return items.map((item) => this.proyeccion(item));
  }

  async listarPublicadas() {
    const items = await this.feedback.find({
      where: { tipo: 'opinion', estado: 'approved' },
      order: { creadoEn: 'DESC' },
      take: 50,
    });
    return items.map(({ id, calificacion, mensaje, creadoEn }) => ({
      id,
      nombrePublico: 'Cliente verificado',
      calificacion,
      mensaje,
      creadoEn,
    }));
  }

  async resumenAdmin() {
    const [counts, survey] = await Promise.all([
      this.feedback
        .createQueryBuilder('f')
        .select('f.type', 'tipo')
        .addSelect('f.status', 'estado')
        .addSelect('COUNT(*)', 'cantidad')
        .groupBy('f.type')
        .addGroupBy('f.status')
        .getRawMany<{ tipo: FeedbackType; estado: FeedbackStatus; cantidad: string }>(),
      this.feedback
        .createQueryBuilder('f')
        .select('COUNT(f.id)', 'respuestas')
        .addSelect('COALESCE(AVG(f.calificacion), 0)', 'promedio')
        .addSelect('SUM(CASE WHEN f.calificacion = 1 THEN 1 ELSE 0 END)', 'unaEstrella')
        .addSelect('SUM(CASE WHEN f.calificacion = 2 THEN 1 ELSE 0 END)', 'dosEstrellas')
        .addSelect('SUM(CASE WHEN f.calificacion = 3 THEN 1 ELSE 0 END)', 'tresEstrellas')
        .addSelect('SUM(CASE WHEN f.calificacion = 4 THEN 1 ELSE 0 END)', 'cuatroEstrellas')
        .addSelect('SUM(CASE WHEN f.calificacion = 5 THEN 1 ELSE 0 END)', 'cincoEstrellas')
        .where('f.tipo = :tipo', { tipo: 'opinion' })
        .andWhere('f.calificacion IS NOT NULL')
        .getRawOne<{
          respuestas: string | number;
          promedio: string | number;
          unaEstrella: string | number | null;
          dosEstrellas: string | number | null;
          tresEstrellas: string | number | null;
          cuatroEstrellas: string | number | null;
          cincoEstrellas: string | number | null;
        }>(),
    ]);
    const summary = counts.reduce(
      (total, item) => {
        total.pendientes +=
          item.estado === 'pending_approval' || item.estado === 'received'
            ? Number(item.cantidad)
            : 0;
        total.opinionesPendientes +=
          item.tipo === 'opinion' && item.estado === 'pending_approval' ? Number(item.cantidad) : 0;
        total.reclamosPendientes +=
          item.tipo === 'complaint' && item.estado !== 'resolved' ? Number(item.cantidad) : 0;
        total.sugerenciasPendientes +=
          item.tipo === 'suggestion' && item.estado !== 'resolved' ? Number(item.cantidad) : 0;
        return total;
      },
      { pendientes: 0, opinionesPendientes: 0, reclamosPendientes: 0, sugerenciasPendientes: 0 },
    );
    const promedio = Number(survey?.promedio ?? 0);
    return {
      ...summary,
      encuestaSatisfaccion: {
        respuestas: Number(survey?.respuestas ?? 0),
        promedio: Math.round(promedio * 100) / 100,
        distribucion: {
          1: Number(survey?.unaEstrella ?? 0),
          2: Number(survey?.dosEstrellas ?? 0),
          3: Number(survey?.tresEstrellas ?? 0),
          4: Number(survey?.cuatroEstrellas ?? 0),
          5: Number(survey?.cincoEstrellas ?? 0),
        },
      },
    };
  }

  async listarAdmin(tipo?: string, estado?: string, desde?: string, hasta?: string) {
    const query = this.feedback
      .createQueryBuilder('f')
      .leftJoinAndSelect('f.cliente', 'cliente')
      .select([
        'f.id',
        'f.tipo',
        'f.calificacion',
        'f.asunto',
        'f.mensaje',
        'f.estado',
        'f.respuesta',
        'f.creadoEn',
        'f.revisadoEn',
        'f.respondidoEn',
        'cliente.id',
        'cliente.nombres',
        'cliente.apellidos',
      ])
      .orderBy('f.creadoEn', 'DESC');
    if (tipo && ['opinion', 'suggestion', 'complaint'].includes(tipo))
      query.andWhere('f.type = :tipo', { tipo });
    else if (tipo) throw new BadRequestException('Tipo de mensaje no válido.');
    if (
      estado &&
      ['pending_approval', 'approved', 'rejected', 'received', 'in_review', 'resolved'].includes(
        estado,
      )
    )
      query.andWhere('f.status = :estado', { estado });
    else if (estado) throw new BadRequestException('Estado de seguimiento no válido.');
    if (desde && !validDateOnly(desde)) throw new BadRequestException('Fecha inicial no válida.');
    if (hasta && !validDateOnly(hasta)) throw new BadRequestException('Fecha final no válida.');
    if (desde) query.andWhere('f.creadoEn >= :desde', { desde: `${desde} 00:00:00` });
    if (hasta)
      query.andWhere('f.creadoEn < DATE_ADD(:hasta, INTERVAL 1 DAY)', {
        hasta: `${hasta} 00:00:00`,
      });
    const items = await query.take(200).getMany();
    return items.map((item) => ({
      ...this.proyeccion(item),
      cliente: item.cliente
        ? {
            id: item.cliente.id,
            nombre: `${item.cliente.nombres} ${item.cliente.apellidos}`.trim(),
          }
        : null,
    }));
  }

  async moderar(id: string, decision: 'approved' | 'rejected', adminId: string) {
    const item = await this.feedback.findOne({ where: { id } });
    if (!item) throw new NotFoundException('No se encontró el mensaje.');
    if (item.tipo !== 'opinion' || item.estado !== 'pending_approval')
      throw new ConflictException('Solo se pueden moderar opiniones pendientes.');
    item.estado = decision;
    item.revisadoEn = new Date();
    item.revisadoPor = { id: adminId } as UserEntity;
    const saved = await this.feedback.save(item);
    await this.registrarAuditoria(adminId, `feedback.${decision}`, id);
    return this.proyeccion(saved);
  }

  async actualizarEstado(id: string, estado: 'in_review' | 'resolved', adminId: string) {
    const item = await this.feedback.findOne({ where: { id } });
    if (!item) throw new NotFoundException('No se encontró el mensaje.');
    if (item.tipo === 'opinion')
      throw new ConflictException(
        'El estado de publicación de una opinión se gestiona con moderación.',
      );
    item.estado = estado;
    const saved = await this.feedback.save(item);
    await this.registrarAuditoria(adminId, `feedback.${estado}`, id);
    return this.proyeccion(saved);
  }

  async responder(id: string, respuesta: string, adminId: string) {
    const item = await this.feedback.findOne({ where: { id } });
    if (!item) throw new NotFoundException('No se encontró el mensaje.');
    if (item.tipo === 'opinion')
      throw new ConflictException(
        'Las opiniones públicas no admiten respuesta privada desde este módulo.',
      );
    const trimmed = respuesta.trim();
    if (trimmed.length < 2 || trimmed.length > 3000)
      throw new BadRequestException('La respuesta debe tener entre 2 y 3000 caracteres.');
    item.respuesta = trimmed;
    item.respondidoEn = new Date();
    item.respondidoPor = { id: adminId } as UserEntity;
    const saved = await this.feedback.save(item);
    await this.registrarAuditoria(adminId, 'feedback.responded', id);
    return this.proyeccion(saved);
  }

  private proyeccion(item: CustomerFeedbackEntity) {
    return {
      id: item.id,
      tipo: item.tipo,
      calificacion: item.calificacion,
      asunto: item.asunto,
      mensaje: item.mensaje,
      estado: item.estado,
      respuesta: item.respuesta,
      creadoEn: item.creadoEn,
      revisadoEn: item.revisadoEn,
      respondidoEn: item.respondidoEn,
    };
  }

  private registrarAuditoria(adminId: string, action: string, id: string) {
    return this.auditoria.save(
      this.auditoria.create({
        usuario: { id: adminId } as UserEntity,
        accion: action,
        entidad: 'customer_feedback',
        entidadId: id,
      }),
    );
  }
}

function validDateOnly(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
