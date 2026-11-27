import { Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';

const EXPIRATION_INTERVAL_MS = 60_000;
const EXPIRE_OVERDUE_ORDERS_SQL =
  "UPDATE sales SET status = 'vencida' WHERE status = 'pendiente' AND created_at <= CURRENT_TIMESTAMP(6) - INTERVAL 24 HOUR";

@Injectable()
export class PedidosVencimientoService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(PedidosVencimientoService.name);
  private timer?: ReturnType<typeof setInterval>;
  private running = false;

  constructor(
    private readonly dataSource: DataSource,
    private readonly config: ConfigService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    if (this.config.get<string>('ENABLE_ORDER_EXPIRATION_WORKER') !== 'true') return;

    this.timer = setInterval(() => {
      void this.runSafely();
    }, EXPIRATION_INTERVAL_MS);
    await this.runSafely();
  }

  onApplicationShutdown(): void {
    if (this.timer) clearInterval(this.timer);
  }

  async expireOverdueOrders(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      await this.dataSource.query(EXPIRE_OVERDUE_ORDERS_SQL);
    } finally {
      this.running = false;
    }
  }

  private async runSafely(): Promise<void> {
    try {
      await this.expireOverdueOrders();
    } catch (error) {
      this.logger.error(
        'No se pudieron expirar los pedidos vencidos; se reintentara en el siguiente ciclo.',
        error instanceof Error ? error.stack : String(error),
      );
    }
  }
}
