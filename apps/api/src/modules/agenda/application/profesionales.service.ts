import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash } from 'node:crypto';
import {
  DataSource,
  EntityManager,
  In,
  LessThan,
  LessThanOrEqual,
  MoreThan,
  MoreThanOrEqual,
  Not,
  Repository,
} from 'typeorm';
import { ServicioEntity } from '../infrastructure/persistence/servicio.entity';
import { BloqueoProfesionalEntity } from '../infrastructure/persistence/bloqueo-profesional.entity';
import { CitaEntity } from '../infrastructure/persistence/cita.entity';
import { EstadoCita } from '../domain/estado-cita';
import { HorarioProfesionalEntity } from '../infrastructure/persistence/horario-profesional.entity';
import { ProfesionalEntity } from '../infrastructure/persistence/profesional.entity';
import { ActualizarProfesionalDto } from '../interface/http/dto/actualizar-profesional.dto';
import { AsignarServiciosDto } from '../interface/http/dto/asignar-servicios.dto';
import {
  ConfigurarHorariosDto,
  PrevisualizarHorariosDto,
} from '../interface/http/dto/configurar-horarios.dto';
import { CrearNoDisponibilidadDto } from '../interface/http/dto/crear-no-disponibilidad.dto';
import { CrearProfesionalDto } from '../interface/http/dto/crear-profesional.dto';
import { ConsultaDisponibilidadDto } from '../interface/http/dto/consulta-disponibilidad.dto';
import {
  AplicarExcepcionHorarioDto,
  ExcepcionHorarioDto,
} from '../interface/http/dto/excepcion-horario.dto';
import {
  DiaExcepcionHorario,
  ExcepcionHorarioProfesionalEntity,
} from '../infrastructure/persistence/excepcion-horario-profesional.entity';
import {
  limaDate,
  limaDateTime,
  limaMinute,
  minutesOfDayTime,
  weekdayForDate,
} from './business-time';

type CitaAfectadaHorario = {
  id: string;
  fechaHora: string;
  fechaFin: string;
  servicio: string;
  estado: string;
};
type PreviewHorario = { citasAfectadas: CitaAfectadaHorario[]; tokenConfirmacion: string };

@Injectable()
export class ProfesionalesService {
  constructor(
    @InjectRepository(ProfesionalEntity)
    private readonly profesionales: Repository<ProfesionalEntity>,
    @InjectRepository(ServicioEntity) private readonly servicios: Repository<ServicioEntity>,
    @InjectRepository(HorarioProfesionalEntity)
    private readonly horarios: Repository<HorarioProfesionalEntity>,
    @InjectRepository(BloqueoProfesionalEntity)
    private readonly bloqueos: Repository<BloqueoProfesionalEntity>,
    @InjectRepository(CitaEntity) private readonly citas: Repository<CitaEntity>,
    @InjectRepository(ExcepcionHorarioProfesionalEntity)
    private readonly excepciones: Repository<ExcepcionHorarioProfesionalEntity>,
    private readonly dataSource: DataSource,
  ) {}

  async crear(input: CrearProfesionalDto): Promise<ProfesionalEntity> {
    const nombre = input.nombre.trim();
    if (await this.profesionales.findOne({ where: { nombre } }))
      throw new ConflictException('Ya existe un profesional con ese nombre.');
    return this.profesionales.save(
      this.profesionales.create({
        usuario: null,
        nombre,
        especialidad: input.especialidad?.trim() || null,
        descripcion: input.descripcion?.trim() || null,
        activo: true,
        servicios: [],
      }),
    );
  }

  async listar(incluirInactivos = false): Promise<ProfesionalEntity[]> {
    return this.profesionales.find({
      where: incluirInactivos ? {} : { activo: true },
      relations: { servicios: true },
      order: { creadoEn: 'DESC' },
    });
  }

  async obtener(id: string, incluirInactivo = false): Promise<ProfesionalEntity> {
    const profesional = await this.profesionales.findOne({
      where: incluirInactivo ? { id } : { id, activo: true },
      relations: { servicios: true },
    });
    if (!profesional) throw new NotFoundException('No se encontró el profesional activo.');
    return profesional;
  }

  async actualizar(id: string, input: ActualizarProfesionalDto): Promise<ProfesionalEntity> {
    if (Object.keys(input).length === 0) {
      throw new BadRequestException('Envía al menos un dato para actualizar.');
    }
    const profesional = await this.obtener(id, true);
    if (input.activo === false && profesional.activo) {
      const futureAppointments = await this.citas.count({
        where: {
          profesional: { id },
          inicio: MoreThan(new Date()),
          estado: In([EstadoCita.PENDING, EstadoCita.CONFIRMED]),
        },
      });
      if (futureAppointments > 0 && input.confirmarDesactivacion !== true) {
        throw new ConflictException(
          `El profesional tiene ${futureAppointments} cita(s) futura(s). Confirma la desactivación después de revisarlas.`,
        );
      }
    }
    if (input.nombre !== undefined) {
      const nombre = input.nombre.trim();
      const duplicate = await this.profesionales.findOne({ where: { nombre } });
      if (duplicate && duplicate.id !== id)
        throw new ConflictException('Ya existe un profesional con ese nombre.');
      profesional.nombre = nombre;
    }
    if (input.especialidad !== undefined)
      profesional.especialidad = input.especialidad?.trim() || null;
    if (input.descripcion !== undefined)
      profesional.descripcion = input.descripcion?.trim() || null;
    if (input.activo !== undefined) profesional.activo = input.activo;
    return this.profesionales.save(profesional);
  }

  async listarHorarios(id: string): Promise<HorarioProfesionalEntity[]> {
    await this.obtener(id, true);
    return this.horarios.find({
      where: { profesional: { id } },
      order: { diaSemana: 'ASC', inicio: 'ASC' },
    });
  }

  private validarHorariosSemanales(input: PrevisualizarHorariosDto['horarios']) {
    const ordenados = [...input].sort(
      (a, b) => a.diaSemana - b.diaSemana || a.inicio.localeCompare(b.inicio),
    );
    for (let i = 0; i < ordenados.length; i += 1) {
      const actual = ordenados[i]!;
      if (actual.diaSemana === 2)
        throw new BadRequestException('Los martes permanecen cerrados y no se pueden habilitar.');
      if (
        !/^([01]\d|2[0-3]):[0-5]\d$/.test(actual.inicio) ||
        !/^([01]\d|2[0-3]):[0-5]\d$/.test(actual.fin)
      ) {
        throw new BadRequestException('Cada turno debe usar horas válidas de America/Lima.');
      }
      if (actual.inicio >= actual.fin) {
        throw new BadRequestException('La hora de inicio debe ser anterior a la hora de fin.');
      }
      const siguiente = ordenados[i + 1];
      if (siguiente?.diaSemana === actual.diaSemana && actual.fin > siguiente.inicio) {
        throw new BadRequestException('Los horarios de un mismo día no pueden superponerse.');
      }
    }
    return ordenados;
  }

  private async previsualizarCambioHorarioSemanal(
    manager: EntityManager,
    id: string,
    horariosPropuestos: PrevisualizarHorariosDto['horarios'],
    bloquearCitas = false,
  ): Promise<PreviewHorario> {
    const ahora = new Date();
    const builder = manager
      .getRepository(CitaEntity)
      .createQueryBuilder('cita')
      .where('cita.professional_id = :id', { id })
      .andWhere('cita.starts_at > :ahora', { ahora })
      .andWhere('cita.status IN (:...estados)', {
        estados: [EstadoCita.PENDING, EstadoCita.CONFIRMED],
      })
      .orderBy('cita.starts_at', 'ASC');
    if (bloquearCitas) builder.setLock('pessimistic_write');
    const [citas, excepciones, horarioActual] = await Promise.all([
      builder.getMany(),
      manager.getRepository(ExcepcionHorarioProfesionalEntity).find({
        where: { profesional: { id }, activo: true, hasta: MoreThanOrEqual(limaDate(ahora)) },
        order: { desde: 'ASC', creadoEn: 'ASC' },
      }),
      manager.getRepository(HorarioProfesionalEntity).find({
        where: { profesional: { id } },
        order: { diaSemana: 'ASC', inicio: 'ASC' },
      }),
    ]);

    const citasAfectadas: CitaAfectadaHorario[] = [];
    for (const cita of citas) {
      const fecha = limaDate(cita.inicio);
      const inicio = limaMinute(cita.inicio);
      const fin = limaDate(cita.fin) === fecha ? limaMinute(cita.fin) : 1440;
      const intervalos = await this.obtenerHorariosEfectivos(
        id,
        fecha,
        manager,
        excepciones,
        undefined,
        horariosPropuestos,
      );
      const cabe = intervalos.some(
        (intervalo) =>
          inicio >= minutesOfDayTime(intervalo.inicio) && fin <= minutesOfDayTime(intervalo.fin),
      );
      if (!cabe) {
        citasAfectadas.push({
          id: cita.id,
          fechaHora: cita.inicio.toISOString(),
          fechaFin: cita.fin.toISOString(),
          servicio: cita.nombreServicio,
          estado: cita.estado,
        });
      }
    }

    const snapshotCitas: CitaAfectadaHorario[] = citas.map((cita) => ({
      id: cita.id,
      fechaHora: cita.inicio.toISOString(),
      fechaFin: cita.fin.toISOString(),
      servicio: cita.nombreServicio,
      estado: cita.estado,
    }));
    const snapshotExcepciones = excepciones.map(({ id: excepcionId, desde, hasta, horarios }) => ({
      id: excepcionId,
      desde,
      hasta,
      horarios,
    }));
    return {
      citasAfectadas,
      tokenConfirmacion: this.tokenDeConfirmacion(
        {
          profesionalId: id,
          horarios: horariosPropuestos,
          horarioActual: horarioActual.map(({ diaSemana, inicio, fin }) => ({
            diaSemana,
            inicio,
            fin,
          })),
          excepciones: snapshotExcepciones,
        },
        citasAfectadas,
        snapshotCitas,
      ),
    };
  }

  async previsualizarHorarios(
    id: string,
    input: PrevisualizarHorariosDto,
  ): Promise<PreviewHorario> {
    const profesional = await this.obtener(id, true);
    if (!profesional.activo)
      throw new BadRequestException('No se pueden configurar horarios a un profesional inactivo.');
    const ordenados = this.validarHorariosSemanales(input.horarios);
    return this.dataSource.transaction((manager) =>
      this.previsualizarCambioHorarioSemanal(manager, id, ordenados),
    );
  }

  async listarNoDisponibilidades(id: string): Promise<BloqueoProfesionalEntity[]> {
    await this.obtener(id, true);
    return this.bloqueos.find({ where: { profesional: { id } }, order: { inicio: 'ASC' } });
  }

  async eliminarNoDisponibilidad(id: string, bloqueoId: string): Promise<{ ok: true }> {
    await this.obtener(id, true);
    const bloqueo = await this.bloqueos.findOne({ where: { id: bloqueoId, profesional: { id } } });
    if (!bloqueo) throw new NotFoundException('No se encontró la ausencia.');
    await this.bloqueos.remove(bloqueo);
    return { ok: true };
  }

  async contarCitasFuturas(id: string): Promise<{ total: number }> {
    await this.obtener(id, true);
    const total = await this.citas.count({
      where: {
        profesional: { id },
        inicio: MoreThan(new Date()),
        estado: In([EstadoCita.PENDING, EstadoCita.CONFIRMED]),
      },
    });
    return { total };
  }

  async asignarServicios(id: string, input: AsignarServiciosDto): Promise<ProfesionalEntity> {
    const profesional = await this.obtener(id, true);
    if (!profesional.activo)
      throw new BadRequestException('No se pueden asignar servicios a un profesional inactivo.');
    const servicios = input.servicioIds.length
      ? await this.servicios.findBy(
          input.servicioIds.map((servicioId) => ({ id: servicioId, activo: true })),
        )
      : [];
    if (servicios.length !== input.servicioIds.length) {
      throw new BadRequestException('Todos los servicios deben existir y estar activos.');
    }
    profesional.servicios = servicios;
    return this.profesionales.save(profesional);
  }

  async configurarHorarios(id: string, input: ConfigurarHorariosDto) {
    const ordenados = this.validarHorariosSemanales(input.horarios);
    return this.dataSource.transaction(async (manager) => {
      const profesional = await manager.getRepository(ProfesionalEntity).findOne({
        where: { id, activo: true },
        lock: { mode: 'pessimistic_write' },
      });
      if (!profesional) throw new NotFoundException('No se encontró el profesional activo.');
      const preview = await this.previsualizarCambioHorarioSemanal(manager, id, ordenados, true);
      if (input.tokenConfirmacion !== preview.tokenConfirmacion) {
        throw new ConflictException({
          message:
            'La agenda o las excepciones cambiaron desde la vista previa. Revisa nuevamente las citas afectadas antes de guardar.',
          citasAfectadas: preview.citasAfectadas,
        });
      }
      const repository = manager.getRepository(HorarioProfesionalEntity);
      await repository.delete({ profesional: { id } });
      const filas = ordenados.map((horario) =>
        repository.create({
          profesional,
          diaSemana: horario.diaSemana,
          inicio: horario.inicio,
          fin: horario.fin,
        }),
      );
      return repository.save(filas);
    });
  }

  async listarExcepcionesHorario(id: string): Promise<ExcepcionHorarioProfesionalEntity[]> {
    await this.obtener(id, true);
    return this.excepciones.find({
      where: { profesional: { id }, activo: true },
      order: { desde: 'ASC', creadoEn: 'DESC' },
    });
  }

  private validarExcepcion(input: ExcepcionHorarioDto): {
    desde: string;
    hasta: string;
    motivo: string;
    horarios: DiaExcepcionHorario[];
  } {
    const fechaValida = (value: string) => {
      const [year, month, day] = value.split('-').map(Number);
      const parsed = new Date(Date.UTC(year!, month! - 1, day!));
      return parsed.toISOString().slice(0, 10) === value;
    };
    if (!fechaValida(input.desde) || !fechaValida(input.hasta) || input.desde > input.hasta) {
      throw new BadRequestException(
        'Indica un rango de fechas válido en la zona horaria America/Lima.',
      );
    }
    const vistos = new Set<number>();
    const horarios: DiaExcepcionHorario[] = input.horarios.map((day) => {
      if (vistos.has(day.diaSemana))
        throw new BadRequestException('No repitas días en la excepción de horario.');
      vistos.add(day.diaSemana);
      const turnos = [...(day.turnos ?? [])]
        .map(({ inicio, fin }) => ({ inicio, fin }))
        .sort((a, b) => a.inicio.localeCompare(b.inicio));
      if (day.diaSemana === 2 && (!day.cerrado || turnos.length > 0)) {
        throw new BadRequestException('Los martes permanecen cerrados y no se pueden habilitar.');
      }
      if (day.cerrado && turnos.length > 0) {
        throw new BadRequestException('Un día cerrado no puede tener turnos activos.');
      }
      if (!day.cerrado && turnos.length === 0) {
        throw new BadRequestException('Activa al menos un turno o marca el día como cerrado.');
      }
      for (let i = 0; i < turnos.length; i += 1) {
        const turno = turnos[i]!;
        if (
          !/^([01]\d|2[0-3]):[0-5]\d$/.test(turno.inicio) ||
          !/^([01]\d|2[0-3]):[0-5]\d$/.test(turno.fin)
        ) {
          throw new BadRequestException('Cada turno debe usar horas válidas de America/Lima.');
        }
        if (turno.inicio >= turno.fin)
          throw new BadRequestException('La hora de inicio debe ser anterior a la hora de fin.');
        if (i > 0 && turnos[i - 1]!.fin > turno.inicio) {
          throw new BadRequestException('Los turnos de un mismo día no pueden superponerse.');
        }
      }
      return { diaSemana: day.diaSemana, cerrado: day.cerrado, turnos };
    });
    if (input.desde === input.hasta) {
      const dateWeekday = weekdayForDate(input.desde);
      if (dateWeekday === 2)
        throw new BadRequestException(
          'El martes permanece cerrado permanentemente y no admite excepciones.',
        );
      if (horarios.some((day) => day.diaSemana !== dateWeekday)) {
        throw new BadRequestException(
          'Una excepción para una fecha solo puede configurar el día de esa fecha.',
        );
      }
    }
    return { desde: input.desde, hasta: input.hasta, motivo: input.motivo.trim(), horarios };
  }

  private async listarExcepcionesParaRango(
    id: string,
    desde: string,
    hasta: string,
    manager: EntityManager = this.dataSource.manager,
  ): Promise<ExcepcionHorarioProfesionalEntity[]> {
    return manager.getRepository(ExcepcionHorarioProfesionalEntity).find({
      where: {
        profesional: { id },
        activo: true,
        desde: LessThanOrEqual(hasta),
        hasta: MoreThanOrEqual(desde),
      },
    });
  }

  private async validarSolapamientoExcepcion(
    manager: EntityManager,
    id: string,
    desde: string,
    hasta: string,
  ): Promise<void> {
    const existentes = await this.listarExcepcionesParaRango(id, desde, hasta, manager);
    const esFecha = desde === hasta;
    const conflicto = existentes.some((item) => {
      const existenteEsFecha = item.desde === item.hasta;
      if (esFecha && existenteEsFecha) return item.desde === desde;
      if (esFecha || existenteEsFecha) return false;
      return desde <= item.hasta && hasta >= item.desde;
    });
    if (conflicto) {
      throw new ConflictException(
        'Ya existe un cambio de horario activo que se superpone en este rango. Restaura o ajusta ese cambio primero.',
      );
    }
  }

  private async obtenerExcepcion(
    id: string,
    excepcionId: string,
  ): Promise<ExcepcionHorarioProfesionalEntity> {
    const excepcion = await this.excepciones.findOne({
      where: { id: excepcionId, profesional: { id }, activo: true },
    });
    if (!excepcion) throw new NotFoundException('No se encontró el cambio de horario activo.');
    return excepcion;
  }

  private async citasAfectadasPorCambio(
    manager: EntityManager,
    id: string,
    desde: string,
    hasta: string,
    horariosPropuestos?: DiaExcepcionHorario[],
    excluirExcepcionId?: string,
    excepcionesExistentes?: ExcepcionHorarioProfesionalEntity[],
  ): Promise<CitaAfectadaHorario[]> {
    const current =
      excepcionesExistentes ?? (await this.listarExcepcionesParaRango(id, desde, hasta, manager));
    const propuesta = horariosPropuestos
      ? [
          {
            id: '__propuesta__',
            desde,
            hasta,
            activo: true,
            horarios: horariosPropuestos,
          } as ExcepcionHorarioProfesionalEntity,
        ]
      : [];
    const excepciones = [...current, ...propuesta];
    const citas = await manager
      .getRepository(CitaEntity)
      .createQueryBuilder('cita')
      .where('cita.professional_id = :id', { id })
      .andWhere('DATE(cita.starts_at) BETWEEN :desde AND :hasta', { desde, hasta })
      .andWhere('cita.status IN (:...estados)', {
        estados: [EstadoCita.PENDING, EstadoCita.CONFIRMED],
      })
      .orderBy('cita.starts_at', 'ASC')
      .getMany();
    const afectadas: CitaAfectadaHorario[] = [];
    for (const cita of citas) {
      const fecha = limaDate(cita.inicio);
      const inicio = limaMinute(cita.inicio);
      const fin = limaDate(cita.fin) === fecha ? limaMinute(cita.fin) : 1440;
      const intervalos = await this.obtenerHorariosEfectivos(
        id,
        fecha,
        manager,
        excepciones,
        excluirExcepcionId,
      );
      const cabe = intervalos.some(
        (intervalo) =>
          inicio >= minutesOfDayTime(intervalo.inicio) && fin <= minutesOfDayTime(intervalo.fin),
      );
      if (!cabe) {
        afectadas.push({
          id: cita.id,
          fechaHora: cita.inicio.toISOString(),
          fechaFin: cita.fin.toISOString(),
          servicio: cita.nombreServicio,
          estado: cita.estado,
        });
      }
    }
    return afectadas;
  }

  private tokenDeConfirmacion(
    payload: unknown,
    citas: CitaAfectadaHorario[],
    snapshotAgenda: CitaAfectadaHorario[] = citas,
  ): string {
    const agenda = snapshotAgenda.map(({ id, fechaHora, fechaFin, estado }) => ({
      id,
      fechaHora,
      fechaFin,
      estado,
    }));
    return createHash('sha256').update(JSON.stringify({ payload, agenda })).digest('hex');
  }

  async previsualizarExcepcionHorario(
    id: string,
    input: ExcepcionHorarioDto,
  ): Promise<PreviewHorario> {
    const profesional = await this.obtener(id);
    const normalized = this.validarExcepcion(input);
    const candidate = {
      id: '__preview__',
      desde: normalized.desde,
      hasta: normalized.hasta,
      activo: true,
      horarios: normalized.horarios,
    } as ExcepcionHorarioProfesionalEntity;
    return this.dataSource.transaction(async (manager) => {
      await this.validarSolapamientoExcepcion(
        manager,
        profesional.id,
        normalized.desde,
        normalized.hasta,
      );
      const currentExceptions = await this.listarExcepcionesParaRango(
        id,
        normalized.desde,
        normalized.hasta,
        manager,
      );
      const citasAfectadas = await this.citasAfectadasPorCambio(
        manager,
        profesional.id,
        normalized.desde,
        normalized.hasta,
        normalized.horarios,
        undefined,
        [...currentExceptions, candidate],
      );
      return {
        citasAfectadas,
        tokenConfirmacion: this.tokenDeConfirmacion(normalized, citasAfectadas),
      };
    });
  }

  async crearExcepcionHorario(
    id: string,
    input: AplicarExcepcionHorarioDto,
    creadoPorId: string,
  ): Promise<ExcepcionHorarioProfesionalEntity> {
    const normalized = this.validarExcepcion(input);
    return this.dataSource.transaction(async (manager) => {
      const profesional = await manager.getRepository(ProfesionalEntity).findOne({
        where: { id, activo: true },
        lock: { mode: 'pessimistic_write' },
      });
      if (!profesional) throw new NotFoundException('No se encontró el profesional activo.');
      await this.validarSolapamientoExcepcion(manager, id, normalized.desde, normalized.hasta);
      const currentExceptions = await this.listarExcepcionesParaRango(
        id,
        normalized.desde,
        normalized.hasta,
        manager,
      );
      const candidate = {
        id: '__preview__',
        desde: normalized.desde,
        hasta: normalized.hasta,
        activo: true,
        horarios: normalized.horarios,
      } as ExcepcionHorarioProfesionalEntity;
      const citasAfectadas = await this.citasAfectadasPorCambio(
        manager,
        id,
        normalized.desde,
        normalized.hasta,
        normalized.horarios,
        undefined,
        [...currentExceptions, candidate],
      );
      if (input.tokenConfirmacion !== this.tokenDeConfirmacion(normalized, citasAfectadas)) {
        throw new ConflictException({
          message:
            'La agenda cambió desde la vista previa. Revisa nuevamente las citas afectadas antes de guardar.',
          citasAfectadas,
        });
      }
      const repository = manager.getRepository(ExcepcionHorarioProfesionalEntity);
      return repository.save(
        repository.create({
          profesional,
          creadoPorId,
          desde: normalized.desde,
          hasta: normalized.hasta,
          motivo: normalized.motivo,
          horarios: normalized.horarios,
          activo: true,
        }),
      );
    });
  }

  async previsualizarRestauracionHorario(id: string, excepcionId: string): Promise<PreviewHorario> {
    await this.obtener(id);
    const excepcion = await this.obtenerExcepcion(id, excepcionId);
    return this.dataSource.transaction(async (manager) => {
      const currentExceptions = await this.listarExcepcionesParaRango(
        id,
        excepcion.desde,
        excepcion.hasta,
        manager,
      );
      const citasAfectadas = await this.citasAfectadasPorCambio(
        manager,
        id,
        excepcion.desde,
        excepcion.hasta,
        undefined,
        excepcionId,
        currentExceptions,
      );
      return {
        citasAfectadas,
        tokenConfirmacion: this.tokenDeConfirmacion({ restaurarId: excepcionId }, citasAfectadas),
      };
    });
  }

  async restaurarHorarioHabitual(
    id: string,
    excepcionId: string,
    tokenConfirmacion: string,
  ): Promise<{ ok: true }> {
    return this.dataSource.transaction(async (manager) => {
      const profesional = await manager.getRepository(ProfesionalEntity).findOne({
        where: { id, activo: true },
        lock: { mode: 'pessimistic_write' },
      });
      if (!profesional) throw new NotFoundException('No se encontró el profesional activo.');
      const excepcion = await manager.getRepository(ExcepcionHorarioProfesionalEntity).findOne({
        where: { id: excepcionId, profesional: { id }, activo: true },
      });
      if (!excepcion) throw new NotFoundException('No se encontró el cambio de horario activo.');
      const currentExceptions = await this.listarExcepcionesParaRango(
        id,
        excepcion.desde,
        excepcion.hasta,
        manager,
      );
      const citasAfectadas = await this.citasAfectadasPorCambio(
        manager,
        id,
        excepcion.desde,
        excepcion.hasta,
        undefined,
        excepcionId,
        currentExceptions,
      );
      const expectedToken = this.tokenDeConfirmacion({ restaurarId: excepcionId }, citasAfectadas);
      if (tokenConfirmacion !== expectedToken) {
        throw new ConflictException({
          message:
            'La agenda cambió desde la vista previa. Revisa nuevamente las citas afectadas antes de restaurar.',
          citasAfectadas,
        });
      }
      excepcion.activo = false;
      await manager.getRepository(ExcepcionHorarioProfesionalEntity).save(excepcion);
      return { ok: true };
    });
  }

  async obtenerHorariosEfectivos(
    profesionalId: string,
    fecha: string,
    manager: EntityManager = this.dataSource.manager,
    excepcionesOverride?: ExcepcionHorarioProfesionalEntity[],
    excluirExcepcionId?: string,
    horarioBaseOverride?: PrevisualizarHorariosDto['horarios'],
  ): Promise<Array<{ inicio: string; fin: string }>> {
    const diaSemana = weekdayForDate(fecha);
    if (diaSemana === 2) return [];
    const excepciones =
      excepcionesOverride ??
      (await manager.getRepository(ExcepcionHorarioProfesionalEntity).find({
        where: {
          profesional: { id: profesionalId },
          activo: true,
          desde: LessThanOrEqual(fecha),
          hasta: MoreThanOrEqual(fecha),
        },
      }));
    const matching = excepciones
      .filter(
        (item) => item.id !== excluirExcepcionId && item.desde <= fecha && item.hasta >= fecha,
      )
      .sort((a, b) => {
        const spanA = Date.parse(`${a.hasta}T00:00:00Z`) - Date.parse(`${a.desde}T00:00:00Z`);
        const spanB = Date.parse(`${b.hasta}T00:00:00Z`) - Date.parse(`${b.desde}T00:00:00Z`);
        return spanA - spanB || b.desde.localeCompare(a.desde);
      });
    for (const excepcion of matching) {
      const override = excepcion.horarios.find((item) => item.diaSemana === diaSemana);
      if (override)
        return override.cerrado ? [] : override.turnos.map(({ inicio, fin }) => ({ inicio, fin }));
    }
    if (horarioBaseOverride !== undefined) {
      return horarioBaseOverride
        .filter((horario) => horario.diaSemana === diaSemana)
        .map(({ inicio, fin }) => ({ inicio, fin }));
    }
    const base = await manager.getRepository(HorarioProfesionalEntity).find({
      where: { profesional: { id: profesionalId }, diaSemana },
      order: { inicio: 'ASC' },
    });
    return base.map(({ inicio, fin }) => ({ inicio: inicio.slice(0, 5), fin: fin.slice(0, 5) }));
  }

  async registrarNoDisponibilidad(id: string, input: CrearNoDisponibilidadDto) {
    const profesional = await this.obtener(id, true);
    if (!profesional.activo) throw new BadRequestException('El profesional está inactivo.');
    const inicio = new Date(input.inicio);
    const fin = new Date(input.fin);
    if (inicio >= fin) throw new BadRequestException('El inicio debe ser anterior al fin.');
    return this.bloqueos.save(
      this.bloqueos.create({
        profesional,
        inicio,
        fin,
        motivo: input.motivo?.trim() || null,
      }),
    );
  }

  async consultarDisponibilidad(id: string, query: ConsultaDisponibilidadDto) {
    await this.obtener(id);
    const inicioDia = limaDateTime(query.fecha);
    const finDia = limaDateTime(query.fecha, '24:00');
    const horarios = await this.obtenerHorariosEfectivos(id, query.fecha);
    const bloqueos = await this.bloqueos.find({
      where: { profesional: { id }, inicio: LessThan(finDia), fin: MoreThan(inicioDia) },
      order: { inicio: 'ASC' },
    });
    const ventanas = horarios.map((horario) => ({
      inicio: aMinutos(horario.inicio),
      fin: aMinutos(horario.fin),
    }));
    const citas = await this.citas.find({
      where: {
        profesional: { id },
        estado: Not(EstadoCita.CANCELLED),
        inicio: LessThan(finDia),
        fin: MoreThan(inicioDia),
      },
      order: { inicio: 'ASC' },
    });
    const periodosNoDisponibles = [
      ...bloqueos.map((bloqueo) => ({ inicio: bloqueo.inicio, fin: bloqueo.fin })),
      ...citas.map((cita) => ({ inicio: cita.inicio, fin: cita.fin })),
    ];
    const noDisponibles = periodosNoDisponibles.map((periodo) => ({
      inicio: limaDate(periodo.inicio) < query.fecha ? 0 : limaMinute(periodo.inicio),
      fin: limaDate(periodo.fin) > query.fecha ? 1440 : limaMinute(periodo.fin),
    }));
    const intervalos = ventanas.flatMap((ventana) => restarBloqueos(ventana, noDisponibles));

    if (!query.servicioId) {
      return {
        profesionalId: id,
        fecha: query.fecha,
        intervalos: intervalos.map(({ inicio, fin }) => ({
          inicio: aReloj(inicio),
          fin: aReloj(fin),
        })),
        slots: [],
      };
    }
    const servicio = await this.servicios.findOne({
      where: { id: query.servicioId, activo: true },
    });
    if (!servicio) throw new NotFoundException('No se encontró el servicio activo.');
    const asignado = await this.dataSource
      .createQueryBuilder()
      .select('1')
      .from('professional_services', 'ps')
      .where('ps.professional_id = :profesionalId AND ps.service_id = :servicioId', {
        profesionalId: id,
        servicioId: servicio.id,
      })
      .getRawOne();
    if (!asignado)
      throw new BadRequestException('El servicio no está asignado a este profesional.');
    const duracion = servicio.duracionMinutos;
    const slots = intervalos.flatMap(({ inicio, fin }) => {
      const disponibles: { inicio: string; fin: string }[] = [];
      for (let minuto = inicio; minuto + duracion <= fin; minuto += duracion) {
        disponibles.push({ inicio: aReloj(minuto), fin: aReloj(minuto + duracion) });
      }
      return disponibles;
    });
    return {
      profesionalId: id,
      fecha: query.fecha,
      servicioId: servicio.id,
      duracionMinutos: duracion,
      slots,
    };
  }
}

function aMinutos(hora: string): number {
  const [horas = 0, minutos = 0] = hora.slice(0, 5).split(':').map(Number);
  return horas * 60 + minutos;
}

function aReloj(minutos: number): string {
  return `${String(Math.floor(minutos / 60)).padStart(2, '0')}:${String(minutos % 60).padStart(2, '0')}`;
}

function restarBloqueos(
  ventana: { inicio: number; fin: number },
  bloqueos: { inicio: number; fin: number }[],
): { inicio: number; fin: number }[] {
  let segmentos = [ventana];
  for (const bloqueo of bloqueos) {
    segmentos = segmentos.flatMap((segmento) => {
      if (bloqueo.fin <= segmento.inicio || bloqueo.inicio >= segmento.fin) return [segmento];
      const resultado: { inicio: number; fin: number }[] = [];
      if (bloqueo.inicio > segmento.inicio)
        resultado.push({ inicio: segmento.inicio, fin: bloqueo.inicio });
      if (bloqueo.fin < segmento.fin) resultado.push({ inicio: bloqueo.fin, fin: segmento.fin });
      return resultado;
    });
  }
  return segmentos.filter((segmento) => segmento.inicio < segmento.fin);
}
