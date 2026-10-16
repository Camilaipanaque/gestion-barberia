import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateClientPromotionsTable1729700000000 implements MigrationInterface {
  name = 'CreateClientPromotionsTable1729700000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE client_promotions (
      id CHAR(36) NOT NULL, client_id CHAR(36) NOT NULL,
      name VARCHAR(120) NOT NULL, description VARCHAR(1000) NULL,
      discount_type ENUM('porcentaje','monto_fijo') NOT NULL,
      discount_value DECIMAL(10,2) NOT NULL,
      valid_from DATE NOT NULL, valid_until DATE NOT NULL,
      status ENUM('activa','canjeada','anulada') NOT NULL DEFAULT 'activa',
      created_by CHAR(36) NOT NULL,
      created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
      INDEX idx_client_promotions_client_date (client_id, created_at), PRIMARY KEY (id),
      CONSTRAINT fk_client_promotions_client FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE,
      CONSTRAINT fk_client_promotions_user FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE RESTRICT
    ) ENGINE=InnoDB`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE client_promotions');
  }
}
