import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { IdentidadModule } from '../identidad/identidad.module';
import { ProductoEntity } from './infrastructure/persistence/producto.entity';
import { MovimientoInventarioEntity } from './infrastructure/persistence/movimiento-inventario.entity';
import { InventarioController } from './interface/http/inventario.controller';
import { InventarioService } from './application/inventario.service';
import { CatalogoProductosPublicoController } from './interface/http/catalogo-productos-publico.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([ProductoEntity, MovimientoInventarioEntity]),
    IdentidadModule,
  ],
  controllers: [InventarioController, CatalogoProductosPublicoController],
  providers: [InventarioService],
  exports: [InventarioService],
})
export class InventarioModule {}
