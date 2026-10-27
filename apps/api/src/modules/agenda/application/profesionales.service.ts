import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, LessThan, MoreThan, Not, Repository } from 'typeorm';
import { UserRole } from '../../identidad/domain/user-role';
import { UserEntity } from '../../identidad/infrastructure/persistence/user.entity';
import { ServicioEntity } from '../infrastructure/persistence/servicio.entity';
import { BloqueoProfesionalEntity } from '../infrastructure/persistence/bloqueo-profesional.entity';
import { CitaEntity } from '../infrastructure/persistence/cita.entity';
import { EstadoCita } from '../domain/estado-cita';
import { HorarioProfesionalEntity } from '../infrastructure/persistence/horario-profesional.entity';
import { ProfesionalEntity } from '../infrastructure/persistence/profesional.entity';
import { ActualizarProfesionalDto } from '../interface/http/dto/actualizar-profesional.dto';
import { AsignarServiciosDto } from '../interface/http/dto/asignar-servicios.dto';
import { ConfigurarHorariosDto } from '../interface/http/dto/configurar-horarios.dto';
import { CrearNoDisponibilidadDto } from '../interface/http/dto/crear-no-disponibilidad.dto';
import { CrearProfesionalDto } from '../interface/http/dto/crear-profesional.dto';
import { ConsultaDisponibilidadDto } from '../interface/http/dto/consulta-disponibilidad.dto';

@Injectable()
export class ProfesionalesService {
  constructor(
    @InjectRepository(ProfesionalEntity)
    private readonly profesionales: Repository<ProfesionalEntity>,
    @InjectRepository(UserEntity) private readonly usuarios: Repository<UserEntity>,
    @InjectRepository(ServicioEntity) private readonly servicios: Repository<ServicioEntity>,
    @InjectRepository(HorarioProfesionalEntity)
    private readonly horarios: Repository<HorarioProfesionalEntity>,
    @InjectRepository(BloqueoProfesionalEntity)
    private readonly bloqueos: Repository<BloqueoProfesionalEntity>,
    @InjectRepository(CitaEntity) private readonly citas: Repository<CitaEntity>,
    private readonly dataSource: DataSource,
  ) {}

  async crear(input: CrearProfesionalDto): Promise<ProfesionalEntity> {
    const usuario = await this.usuarios.findOne({ where: { id: input.usuarioId, active: true } });
    if (!usuario || usuario.role !== UserRole.BARBER) {
      throw new BadRequestException('El usuario debe existir, estar activo y tener rol barbero.');
    }
    if (await this.profesionales.findOne({ where: { usuario: { id: usuario.id } } })) {
      throw new ConflictException('Este usuario ya tiene un perfil profesional.');
    }
    return this.profesionales.save(
      this.profesionales.create({
        usuario,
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
    if (input.especialidad !== undefined) profesional.especialidad = input.especialidad?.trim() || null;
    if (input.descripcion !== undefined) profesional.descripcion = input.descripcion?.trim() || null;
    if (input.activo !== undefined) profesional.activo = input.activo;
    return this.profesionales.save(profesional);
  }

  async listarHorarios(id: string): Promise<HorarioProfesionalEntity[]> {
    await this.obtener(id, true);
    return this.horarios.find({ where: { profesional: { id } }, order: { diaSemana: 'ASC', inicio: 'ASC' } });
  }

  async asignarServicios(id: string, input: AsignarServiciosDto): Promise<ProfesionalEntity> {
    const profesional = await this.obtener(id, true);
    if (!profesional.activo) throw new BadRequestException('No se pueden asignar servicios a un profesional inactivo.');
    const servicios = input.servicioIds.length
      ? await this.servicios.findBy(input.servicioIds.map((servicioId) => ({ id: servicioId, activo: true })))
      : [];
    if (servicios.length !== input.servicioIds.length) {
      throw new BadRequestException('Todos los servicios deben existir y estar activos.');
    }
    profesional.servicios = servicios;
    return this.profesionales.save(profesional);
  }

  async configurarHorarios(id: string, input: ConfigurarHorariosDto) {
    const profesional = await this.obtener(id, true);
    if (!profesional.activo) throw new BadRequestException('No se pueden configurar horarios a un profesional inactivo.');
    const ordenados = [...input.horarios].sort(
      (a, b) => a.diaSemana - b.diaSemana || a.inicio.localeCompare(b.inicio),
    );
    for (let i = 0; i < ordenados.length; i += 1) {
      const actual = ordenados[i]!;
      if (actual.inicio >= actual.fin) {
        throw new BadRequestException('La hora de inicio debe ser anterior a la hora de fin.');
      }
      const siguiente = ordenados[i + 1];
      if (siguiente?.diaSemana === actual.diaSemana && actual.fin > siguiente.inicio) {
        throw new BadRequestException('Los horarios de un mismo día no pueden superponerse.');
      }
    }
    return this.dataSource.transaction(async (manager) => {
      const repository = manager.getRepository(HorarioProfesionalEntity);
      await repository.delete({ profesional: { id } });
      const filas = ordenados.map((horario) =>
        repository.create({ profesional, diaSemana: horario.diaSemana, inicio: horario.inicio, fin: horario.fin }),
      );
      return repository.save(filas);
    });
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
    const dia = new Date(`${query.fecha}T00:00:00`);
    const diaSemana = dia.getDay();
    const inicioDia = new Date(dia);
    const finDia = new Date(dia);
    finDia.setDate(finDia.getDate() + 1);
    const horarios = await this.horarios.find({
      where: { profesional: { id }, diaSemana },
      order: { inicio: 'ASC' },
    });
    const bloqueos = await this.bloqueos.find({
      where: { profesional: { id }, inicio: LessThan(finDia), fin: MoreThan(inicioDia) },
      order: { inicio: 'ASC' },
    });
    const ventanas = horarios.map((horario) => ({ inicio: aMinutos(horario.inicio), fin: aMinutos(horario.fin) }));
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
      inicio: periodo.inicio.getTime() < inicioDia.getTime() ? 0 : minutosLocales(periodo.inicio),
      fin: periodo.fin.getTime() > finDia.getTime() ? 1440 : minutosLocales(periodo.fin),
    }));
    const intervalos = ventanas.flatMap((ventana) => restarBloqueos(ventana, noDisponibles));

    if (!query.servicioId) {
      return {
        profesionalId: id,
        fecha: query.fecha,
        intervalos: intervalos.map(({ inicio, fin }) => ({ inicio: aReloj(inicio), fin: aReloj(fin) })),
        slots: [],
      };
    }
    const servicio = await this.servicios.findOne({ where: { id: query.servicioId, activo: true } });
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
    if (!asignado) throw new BadRequestException('El servicio no está asignado a este profesional.');
    const duracion = servicio.duracionMinutos;
    const slots = intervalos.flatMap(({ inicio, fin }) => {
      const disponibles: { inicio: string; fin: string }[] = [];
      for (let minuto = inicio; minuto + duracion <= fin; minuto += duracion) {
        disponibles.push({ inicio: aReloj(minuto), fin: aReloj(minuto + duracion) });
      }
      return disponibles;
    });
    return { profesionalId: id, fecha: query.fecha, servicioId: servicio.id, duracionMinutos: duracion, slots };
  }
}

function aMinutos(hora: string): number {
  const [horas = 0, minutos = 0] = hora.slice(0, 5).split(':').map(Number);
  return horas * 60 + minutos;
}

function minutosLocales(fecha: Date): number {
  return fecha.getHours() * 60 + fecha.getMinutes();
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
      if (bloqueo.inicio > segmento.inicio) resultado.push({ inicio: segmento.inicio, fin: bloqueo.inicio });
      if (bloqueo.fin < segmento.fin) resultado.push({ inicio: bloqueo.fin, fin: segmento.fin });
      return resultado;
    });
  }
  return segmentos.filter((segmento) => segmento.inicio < segmento.fin);
}
