import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { IdentidadModule } from '../identidad/identidad.module';
import { ServiciosService } from './application/servicios.service';
import { ServicioEntity } from './infrastructure/persistence/servicio.entity';
import { ServiciosController } from './interface/http/servicios.controller';

@Module({
  imports: [TypeOrmModule.forFeature([ServicioEntity]), IdentidadModule],
  controllers: [ServiciosController],
  providers: [ServiciosService],
  exports: [ServiciosService],
})
export class AgendaModule {}
