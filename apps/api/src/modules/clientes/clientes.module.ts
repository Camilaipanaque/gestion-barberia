import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { IdentidadModule } from '../identidad/identidad.module';
import { ClienteEntity } from './infrastructure/persistence/cliente.entity';
import { ClientesController } from './interface/http/clientes.controller';
import { ClientesService } from './application/clientes.service';

@Module({
  imports: [TypeOrmModule.forFeature([ClienteEntity]), IdentidadModule],
  controllers: [ClientesController],
  providers: [ClientesService],
  exports: [ClientesService],
})
export class ClientesModule {}
