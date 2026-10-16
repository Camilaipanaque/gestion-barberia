import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { IdentidadModule } from '../identidad/identidad.module';
import { PromocionClienteEntity } from './infrastructure/persistence/promocion-cliente.entity';
import { FidelizacionController } from './interface/http/fidelizacion.controller';
import { FidelizacionService } from './application/fidelizacion.service';

@Module({
  imports: [TypeOrmModule.forFeature([PromocionClienteEntity]), IdentidadModule],
  controllers: [FidelizacionController],
  providers: [FidelizacionService],
})
export class FidelizacionModule {}
