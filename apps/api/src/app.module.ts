import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { IdentidadModule } from './modules/identidad/identidad.module';
import { UserEntity } from './modules/identidad/infrastructure/persistence/user.entity';
import { SessionEntity } from './modules/identidad/infrastructure/persistence/session.entity';
import { ClientesModule } from './modules/clientes/clientes.module';
import { ClienteEntity } from './modules/clientes/infrastructure/persistence/cliente.entity';
import { AgendaModule } from './modules/agenda/agenda.module';
import { ServicioEntity } from './modules/agenda/infrastructure/persistence/servicio.entity';
import { ProfesionalEntity } from './modules/agenda/infrastructure/persistence/profesional.entity';
import { HorarioProfesionalEntity } from './modules/agenda/infrastructure/persistence/horario-profesional.entity';
import { ExcepcionHorarioProfesionalEntity } from './modules/agenda/infrastructure/persistence/excepcion-horario-profesional.entity';
import { BloqueoProfesionalEntity } from './modules/agenda/infrastructure/persistence/bloqueo-profesional.entity';
import { CitaEntity } from './modules/agenda/infrastructure/persistence/cita.entity';
import { InventarioModule } from './modules/inventario/inventario.module';
import { ProductoEntity } from './modules/inventario/infrastructure/persistence/producto.entity';
import { MovimientoInventarioEntity } from './modules/inventario/infrastructure/persistence/movimiento-inventario.entity';
import { VentasModule } from './modules/ventas/ventas.module';
import { VentaEntity } from './modules/ventas/infrastructure/persistence/venta.entity';
import { VentaDetalleEntity } from './modules/ventas/infrastructure/persistence/venta-detalle.entity';
import { FidelizacionModule } from './modules/fidelizacion/fidelizacion.module';
import { PromocionClienteEntity } from './modules/fidelizacion/infrastructure/persistence/promocion-cliente.entity';
import { RoleEntity } from './modules/identidad/infrastructure/persistence/role.entity';
import { PromocionEntity } from './modules/fidelizacion/infrastructure/persistence/promocion.entity';
import { AuditoriaEntity } from './modules/auditoria/auditoria.entity';
import { ReportesModule } from './modules/reportes/reportes.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRoot({
      type: 'mysql',
      host: process.env.DB_HOST ?? 'localhost',
      port: Number(process.env.DB_PORT ?? 3306),
      username: process.env.DB_USER ?? 'barbers',
      password: process.env.DB_PASSWORD ?? 'barbers',
      database: process.env.DB_NAME ?? 'barbers_camila',
      entities: [
        UserEntity,
        SessionEntity,
        ClienteEntity,
        ServicioEntity,
        ProfesionalEntity,
        HorarioProfesionalEntity,
        ExcepcionHorarioProfesionalEntity,
        BloqueoProfesionalEntity,
        CitaEntity,
        ProductoEntity,
        MovimientoInventarioEntity,
        VentaEntity,
        VentaDetalleEntity,
        PromocionClienteEntity,
        RoleEntity,
        PromocionEntity,
        AuditoriaEntity,
      ],
      synchronize: false,
    }),
    IdentidadModule,
    ClientesModule,
    AgendaModule,
    InventarioModule,
    VentasModule,
    FidelizacionModule,
    ReportesModule,
  ],
})
export class AppModule {}
