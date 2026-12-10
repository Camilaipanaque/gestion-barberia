import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { IdentidadModule } from '../identidad/identidad.module';
import { ServiciosService } from './application/servicios.service';
import { ServicioEntity } from './infrastructure/persistence/servicio.entity';
import { ProfesionalEntity } from './infrastructure/persistence/profesional.entity';
import { HorarioProfesionalEntity } from './infrastructure/persistence/horario-profesional.entity';
import { ExcepcionHorarioProfesionalEntity } from './infrastructure/persistence/excepcion-horario-profesional.entity';
import { BloqueoProfesionalEntity } from './infrastructure/persistence/bloqueo-profesional.entity';
import { CitaEntity } from './infrastructure/persistence/cita.entity';
import { ServiciosController } from './interface/http/servicios.controller';
import { ProfesionalesController } from './interface/http/profesionales.controller';
import { ProfesionalesService } from './application/profesionales.service';
import { UserEntity } from '../identidad/infrastructure/persistence/user.entity';
import { CitasService } from './application/citas.service';
import { CitasController } from './interface/http/citas.controller';
import { CatalogoPublicoController } from './interface/http/catalogo-publico.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ServicioEntity,
      ProfesionalEntity,
      HorarioProfesionalEntity,
      ExcepcionHorarioProfesionalEntity,
      BloqueoProfesionalEntity,
      CitaEntity,
      UserEntity,
    ]),
    IdentidadModule,
  ],
  controllers: [
    ServiciosController,
    ProfesionalesController,
    CitasController,
    CatalogoPublicoController,
  ],
  providers: [ServiciosService, ProfesionalesService, CitasService],
  exports: [ServiciosService, ProfesionalesService],
})
export class AgendaModule {}
