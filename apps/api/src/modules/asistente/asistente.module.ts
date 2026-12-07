import { Module } from '@nestjs/common';
import { AgendaModule } from '../agenda/agenda.module';
import { InventarioModule } from '../inventario/inventario.module';
import { AsistenteController } from './interface/http/asistente.controller';
import { AsistenteService } from './application/asistente.service';

@Module({
  imports: [AgendaModule, InventarioModule],
  controllers: [AsistenteController],
  providers: [AsistenteService],
})
export class AsistenteModule {}
