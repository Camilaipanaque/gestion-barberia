import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { IdentidadModule } from '../identidad/identidad.module';
import { ProductoEntity } from '../inventario/infrastructure/persistence/producto.entity';
import { MovimientoInventarioEntity } from '../inventario/infrastructure/persistence/movimiento-inventario.entity';
import { ServicioEntity } from '../agenda/infrastructure/persistence/servicio.entity';
import { ClienteEntity } from '../clientes/infrastructure/persistence/cliente.entity';
import { VentaEntity } from './infrastructure/persistence/venta.entity';
import { VentaDetalleEntity } from './infrastructure/persistence/venta-detalle.entity';
import { VentasController } from './interface/http/ventas.controller';
import { VentasService } from './application/ventas.service';
import { PedidosVencimientoService } from './application/pedidos-vencimiento.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      VentaEntity,
      VentaDetalleEntity,
      ClienteEntity,
      ProductoEntity,
      ServicioEntity,
      MovimientoInventarioEntity,
    ]),
    IdentidadModule,
  ],
  controllers: [VentasController],
  providers: [VentasService, PedidosVencimientoService],
})
export class VentasModule {}
