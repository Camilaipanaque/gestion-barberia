import { MigrationInterface, QueryRunner } from 'typeorm';

export class AllowUnpaidOrders1730200000000 implements MigrationInterface {
  name = 'AllowUnpaidOrders1730200000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      "ALTER TABLE sales MODIFY COLUMN payment_method ENUM('efectivo','tarjeta','transferencia','yape','plin') NULL",
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    const rows = (await queryRunner.query(
      'SELECT COUNT(*) AS total FROM sales WHERE payment_method IS NULL',
    )) as Array<{ total: number | string }>;
    if (Number(rows[0]?.total ?? 0) > 0)
      throw new Error('No se puede revertir: existen pedidos sin método de pago.');
    await queryRunner.query(
      "ALTER TABLE sales MODIFY COLUMN payment_method ENUM('efectivo','tarjeta','transferencia','yape','plin') NOT NULL",
    );
  }
}
