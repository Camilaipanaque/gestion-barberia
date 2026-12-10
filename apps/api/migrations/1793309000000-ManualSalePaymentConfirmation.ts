import { MigrationInterface, QueryRunner } from 'typeorm';

export class ManualSalePaymentConfirmation1793309000000 implements MigrationInterface {
  name = 'ManualSalePaymentConfirmation1793309000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE sales ADD COLUMN paid_at DATETIME(6) NULL');
    await queryRunner.query('ALTER TABLE sales ADD COLUMN paid_by_user_id CHAR(36) NULL');
    await queryRunner.query(
      'ALTER TABLE sales ADD CONSTRAINT fk_sales_paid_by_user FOREIGN KEY (paid_by_user_id) REFERENCES users(id) ON DELETE SET NULL',
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    const rows = (await queryRunner.query(
      'SELECT COUNT(*) AS total FROM sales WHERE paid_at IS NOT NULL OR paid_by_user_id IS NOT NULL',
    )) as Array<{ total: number | string }>;
    if (Number(rows[0]?.total ?? 0) > 0) {
      throw new Error('No se puede revertir: existen ventas con confirmación de pago registrada.');
    }
    await queryRunner.query('ALTER TABLE sales DROP FOREIGN KEY fk_sales_paid_by_user');
    await queryRunner.query('ALTER TABLE sales DROP COLUMN paid_by_user_id, DROP COLUMN paid_at');
  }
}
