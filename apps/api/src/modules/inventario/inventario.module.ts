import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { IdentidadModule } from '../identidad/identidad.module';
import { ProductoEntity } from './infrastructure/persistence/producto.entity';
import { MovimientoInventarioEntity } from './infrastructure/persistence/movimiento-inventario.entity';
import { InventarioController } from './interface/http/inventario.controller';
import { InventarioService } from './application/inventario.service';

@Module({ imports: [TypeOrmModule.forFeature([ProductoEntity, MovimientoInventarioEntity]), IdentidadModule], controllers: [InventarioController], providers: [InventarioService] })
export class InventarioModule {}
