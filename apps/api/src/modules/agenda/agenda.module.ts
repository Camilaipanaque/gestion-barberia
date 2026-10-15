import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { IdentidadModule } from '../identidad/identidad.module';
import { ServiciosService } from './application/servicios.service';
import { ServicioEntity } from './infrastructure/persistence/servicio.entity';
import { ProfesionalEntity } from './infrastructure/persistence/profesional.entity';
import { HorarioProfesionalEntity } from './infrastructure/persistence/horario-profesional.entity';
import { BloqueoProfesionalEntity } from './infrastructure/persistence/bloqueo-profesional.entity';
import { ServiciosController } from './interface/http/servicios.controller';
import { ProfesionalesController } from './interface/http/profesionales.controller';
import { ProfesionalesService } from './application/profesionales.service';
import { UserEntity } from '../identidad/infrastructure/persistence/user.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ServicioEntity,
      ProfesionalEntity,
      HorarioProfesionalEntity,
      BloqueoProfesionalEntity,
      UserEntity,
    ]),
    IdentidadModule,
  ],
  controllers: [ServiciosController, ProfesionalesController],
  providers: [ServiciosService, ProfesionalesService],
  exports: [ServiciosService],
})
export class AgendaModule {}
