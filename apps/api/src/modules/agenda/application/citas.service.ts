import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, LessThan, MoreThan, Repository } from 'typeorm';
import { ClienteEntity } from '../../clientes/infrastructure/persistence/cliente.entity';
import { UserRole } from '../../identidad/domain/user-role';
import { AuthenticatedRequest } from '../../identidad/interface/http/auth.guard';
import { EstadoCita } from '../domain/estado-cita';
import { BloqueoProfesionalEntity } from '../infrastructure/persistence/bloqueo-profesional.entity';
import { CitaEntity } from '../infrastructure/persistence/cita.entity';
import { ProfesionalEntity } from '../infrastructure/persistence/profesional.entity';
import { ServicioEntity } from '../infrastructure/persistence/servicio.entity';
import { CancelarCitaDto } from '../interface/http/dto/cancelar-cita.dto';
import { ConsultaCitasDto } from '../interface/http/dto/consulta-citas.dto';
import { CrearCitaDto } from '../interface/http/dto/crear-cita.dto';
import { ReprogramarCitaDto } from '../interface/http/dto/reprogramar-cita.dto';
import { ProfesionalesService } from './profesionales.service';
import { limaDate, limaMinute, limaWeekday } from './business-time';

@Injectable()
export class CitasService {
  constructor(
    @InjectRepository(CitaEntity) private readonly citas: Repository<CitaEntity>,
    private readonly dataSource: DataSource,
    private readonly profesionales: ProfesionalesService,
  ) {}

  async crear(input: CrearCitaDto) {
    return this.dataSource.transaction(async (manager) => {
      const profesionales = manager.getRepository(ProfesionalEntity);
      const profesional = await profesionales.findOne({
        where: { id: input.profesionalId, activo: true },
        lock: { mode: 'pessimistic_write' },
      });
      if (!profesional) throw new NotFoundException('No se encontró el profesional activo.');

      const cliente = await manager.getRepository(ClienteEntity).findOne({
        where: { id: input.clienteId, activo: true },
      });
      if (!cliente) throw new NotFoundException('No se encontró el cliente activo.');
      const servicio = await manager.getRepository(ServicioEntity).findOne({
        where: { id: input.servicioId, activo: true },
      });
      if (!servicio) throw new NotFoundException('No se encontró el servicio activo.');

      await this.validarServicioAsignado(manager, profesional.id, servicio.id);
      const inicio = new Date(input.fechaHora);
      const fin = new Date(inicio.getTime() + servicio.duracionMinutos * 60_000);
      this.validarFechaFutura(inicio);
      await this.validarDisponibilidad(manager, profesional.id, inicio, fin);

      const cita = manager.getRepository(CitaEntity).create({
        cliente,
        profesional,
        servicio,
        inicio,
        fin,
        estado: EstadoCita.PENDING,
        nombreServicio: servicio.nombre,
        nombreProfesional: profesional.nombre || profesional.usuario?.fullName || 'Profesional',
        precio: servicio.precio,
        duracionMinutos: servicio.duracionMinutos,
        notas: input.notas?.trim() || null,
        motivoCancelacion: null,
        finalizadaEn: null,
      });
      return this.toPublica(await manager.getRepository(CitaEntity).save(cita));
    });
  }

  async listar(query: ConsultaCitasDto, identidad: AuthenticatedRequest['identity']) {
    const pagina = query.pagina ?? 1;
    const limite = query.limite ?? 20;
    const builder = this.citas
      .createQueryBuilder('cita')
      .leftJoinAndSelect('cita.cliente', 'cliente')
      .leftJoinAndSelect('cita.profesional', 'profesional')
      .leftJoinAndSelect('profesional.usuario', 'usuario')
      .leftJoinAndSelect('cita.servicio', 'servicio');

    if (query.fecha) {
      const inicioDia = new Date(`${query.fecha}T00:00:00`);
      const finDia = new Date(inicioDia);
      finDia.setDate(finDia.getDate() + 1);
      builder.andWhere('cita.inicio >= :inicioDia AND cita.inicio < :finDia', {
        inicioDia,
        finDia,
      });
    }
    if (query.clienteId)
      builder.andWhere('cliente.id = :clienteId', { clienteId: query.clienteId });
    if (query.profesionalId) {
      builder.andWhere('profesional.id = :profesionalId', { profesionalId: query.profesionalId });
    }
    if (query.estado) builder.andWhere('cita.estado = :estado', { estado: query.estado });
    if (query.soloFuturas === 'true') {
      builder.andWhere('cita.inicio > :ahora', { ahora: new Date() });
    }
    if (identidad.user.role === UserRole.BARBER) {
      builder.andWhere('usuario.id = :userId', { userId: identidad.user.id });
    }
    if (identidad.user.role === UserRole.CLIENT) {
      if (!identidad.user.clientId)
        throw new ForbiddenException('La cuenta no tiene un perfil de cliente asociado.');
      builder.andWhere('cliente.id = :clientId', { clientId: identidad.user.clientId });
    }

    const [items, total] = await builder
      .orderBy('cita.inicio', 'ASC')
      .skip((pagina - 1) * limite)
      .take(limite)
      .getManyAndCount();
    return {
      items: items.map((item) => this.toPublica(item)),
      pagina,
      limite,
      total,
      paginas: Math.ceil(total / limite),
    };
  }

  async obtener(id: string, identidad: AuthenticatedRequest['identity']) {
    const cita = await this.citas.findOne({
      where: { id },
      relations: { cliente: true, profesional: { usuario: true }, servicio: true },
    });
    if (!cita) throw new NotFoundException('No se encontró la cita.');
    this.verificarAcceso(cita, identidad);
    return this.toPublica(cita);
  }

  crearParaCliente(clientId: string, input: Omit<CrearCitaDto, 'clienteId'>) {
    return this.crear({ ...input, clienteId: clientId });
  }

  async cancelarParaCliente(id: string, clientId: string, input: CancelarCitaDto) {
    const cita = await this.citas.findOne({ where: { id }, relations: { cliente: true } });
    if (!cita || cita.cliente?.id !== clientId)
      throw new NotFoundException('No se encontró la cita.');
    return this.cancelar(id, input);
  }

  async reprogramar(id: string, input: ReprogramarCitaDto) {
    return this.dataSource.transaction(async (manager) => {
      const repository = manager.getRepository(CitaEntity);
      const cita = await repository.findOne({
        where: { id },
        relations: { cliente: true, profesional: { usuario: true }, servicio: true },
        lock: { mode: 'pessimistic_write' },
      });
      if (!cita) throw new NotFoundException('No se encontró la cita.');
      if (![EstadoCita.PENDING, EstadoCita.CONFIRMED].includes(cita.estado)) {
        throw new ConflictException('Solo se pueden reprogramar citas pendientes o confirmadas.');
      }
      const profesional = await manager.getRepository(ProfesionalEntity).findOne({
        where: { id: cita.profesional.id, activo: true },
        lock: { mode: 'pessimistic_write' },
      });
      if (!profesional) throw new BadRequestException('El profesional está inactivo.');
      const inicio = new Date(input.fechaHora);
      const fin = new Date(inicio.getTime() + cita.duracionMinutos * 60_000);
      this.validarFechaFutura(inicio);
      await this.validarDisponibilidad(manager, profesional.id, inicio, fin, cita.id);
      cita.inicio = inicio;
      cita.fin = fin;
      return this.toPublica(await repository.save(cita));
    });
  }

  async confirmar(id: string) {
    return this.dataSource.transaction(async (manager) => {
      const repository = manager.getRepository(CitaEntity);
      const cita = await repository.findOne({
        where: { id },
        relations: { cliente: true, profesional: { usuario: true }, servicio: true },
        lock: { mode: 'pessimistic_write' },
      });
      if (!cita) throw new NotFoundException('No se encontró la cita.');
      if (cita.estado !== EstadoCita.PENDING) {
        throw new ConflictException('Solo se pueden confirmar citas pendientes.');
      }
      cita.estado = EstadoCita.CONFIRMED;
      return this.toPublica(await repository.save(cita));
    });
  }

  async cancelar(id: string, input: CancelarCitaDto) {
    return this.dataSource.transaction(async (manager) => {
      const repository = manager.getRepository(CitaEntity);
      const cita = await repository.findOne({
        where: { id },
        relations: { cliente: true, profesional: { usuario: true }, servicio: true },
        lock: { mode: 'pessimistic_write' },
      });
      if (!cita) throw new NotFoundException('No se encontró la cita.');
      if (![EstadoCita.PENDING, EstadoCita.CONFIRMED].includes(cita.estado)) {
        throw new ConflictException('Solo se pueden cancelar citas pendientes o confirmadas.');
      }
      cita.estado = EstadoCita.CANCELLED;
      cita.motivoCancelacion = input.motivo?.trim() || null;
      return this.toPublica(await repository.save(cita));
    });
  }

  async finalizar(id: string, identidad: AuthenticatedRequest['identity']) {
    return this.dataSource.transaction(async (manager) => {
      const repository = manager.getRepository(CitaEntity);
      const cita = await repository.findOne({
        where: { id },
        relations: { cliente: true, profesional: { usuario: true }, servicio: true },
        lock: { mode: 'pessimistic_write' },
      });
      if (!cita) throw new NotFoundException('No se encontró la cita.');
      this.verificarAcceso(cita, identidad);
      if (cita.estado !== EstadoCita.CONFIRMED) {
        throw new ConflictException('Solo se pueden finalizar citas confirmadas.');
      }
      cita.estado = EstadoCita.COMPLETED;
      cita.finalizadaEn = new Date();
      return this.toPublica(await repository.save(cita));
    });
  }

  private async validarDisponibilidad(
    manager: EntityManager,
    profesionalId: string,
    inicio: Date,
    fin: Date,
    ignorarCitaId?: string,
  ): Promise<void> {
    if (limaDate(inicio) !== limaDate(fin)) {
      throw new BadRequestException('La cita debe finalizar el mismo día en que comienza.');
    }
    const diaSemana = limaWeekday(inicio);
    if (diaSemana === 2)
      throw new BadRequestException(
        'Los martes permanecen cerrados y no se pueden reservar citas.',
      );
    const desdeMinuto = limaMinute(inicio);
    const hastaMinuto = limaMinute(fin);
    const horarios = await this.profesionales.obtenerHorariosEfectivos(
      profesionalId,
      limaDate(inicio),
      manager,
    );
    if (
      !horarios.some(
        (horario) => desdeMinuto >= minutos(horario.inicio) && hastaMinuto <= minutos(horario.fin),
      )
    ) {
      throw new BadRequestException(
        'La cita no está dentro del horario de trabajo del profesional.',
      );
    }

    const bloqueos = await manager.getRepository(BloqueoProfesionalEntity).find({
      where: { profesional: { id: profesionalId }, inicio: LessThan(fin), fin: MoreThan(inicio) },
    });
    if (bloqueos.length > 0)
      throw new ConflictException('El profesional no está disponible en ese período.');

    const builder = manager.getRepository(CitaEntity).createQueryBuilder('cita');
    builder
      .where('cita.professional_id = :profesionalId', { profesionalId })
      .andWhere('cita.starts_at < :fin AND cita.ends_at > :inicio', { inicio, fin })
      .andWhere('cita.status <> :cancelada', { cancelada: EstadoCita.CANCELLED });
    if (ignorarCitaId) builder.andWhere('cita.id <> :ignorarCitaId', { ignorarCitaId });
    if (await builder.getOne())
      throw new ConflictException('Ya existe una cita que se superpone con ese horario.');
  }

  private async validarServicioAsignado(
    manager: EntityManager,
    profesionalId: string,
    servicioId: string,
  ) {
    const asignacion = await manager
      .createQueryBuilder()
      .select('1')
      .from('professional_services', 'ps')
      .where('ps.professional_id = :profesionalId AND ps.service_id = :servicioId', {
        profesionalId,
        servicioId,
      })
      .getRawOne();
    if (!asignacion)
      throw new BadRequestException('El servicio no está asignado a este profesional.');
  }

  private validarFechaFutura(inicio: Date): void {
    if (!Number.isFinite(inicio.getTime()) || inicio.getTime() <= Date.now()) {
      throw new BadRequestException('La fecha y hora de la cita deben ser futuras.');
    }
  }

  private verificarAcceso(cita: CitaEntity, identidad: AuthenticatedRequest['identity']): void {
    if (
      identidad.user.role === UserRole.BARBER &&
      cita.profesional.usuario?.id !== identidad.user.id
    ) {
      throw new ForbiddenException('Solo puedes consultar o finalizar tus propias citas.');
    }
  }

  private toPublica(cita: CitaEntity) {
    return {
      id: cita.id,
      cliente: cita.cliente
        ? {
            id: cita.cliente.id,
            nombres: cita.cliente.nombres,
            apellidos: cita.cliente.apellidos,
          }
        : undefined,
      clienteId: cita.cliente?.id,
      profesionalId: cita.profesional?.id,
      profesional: cita.profesional
        ? {
            id: cita.profesional.id,
            nombre: cita.nombreProfesional,
          }
        : undefined,
      servicioId: cita.servicio?.id,
      servicio: { id: cita.servicio?.id, nombre: cita.nombreServicio },
      fechaHora: cita.inicio,
      fechaFin: cita.fin,
      estado: cita.estado,
      nombreServicio: cita.nombreServicio,
      nombreProfesional: cita.nombreProfesional,
      precio: cita.precio,
      duracionMinutos: cita.duracionMinutos,
      notas: cita.notas,
      motivoCancelacion: cita.motivoCancelacion,
      finalizadaEn: cita.finalizadaEn,
      creadaEn: cita.creadaEn,
    };
  }
}

function minutos(hora: string): number {
  const [horas = 0, mins = 0] = hora.slice(0, 5).split(':').map(Number);
  return horas * 60 + mins;
}
