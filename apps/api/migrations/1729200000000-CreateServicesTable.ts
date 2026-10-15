import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateServicesTable1729200000000 implements MigrationInterface {
  name = 'CreateServicesTable1729200000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE services (
      id CHAR(36) NOT NULL,
      name VARCHAR(100) NOT NULL,
      description VARCHAR(1000) NULL,
      price DECIMAL(10,2) NOT NULL,
      duration_minutes SMALLINT UNSIGNED NOT NULL,
      category ENUM('corte', 'barba', 'coloracion', 'tratamiento', 'paquete', 'otro') NOT NULL,
      active TINYINT(1) NOT NULL DEFAULT 1,
      created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
      updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
      UNIQUE INDEX uq_services_name (name),
      INDEX idx_services_category_active (category, active),
      PRIMARY KEY (id)
    ) ENGINE=InnoDB`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE services');
  }
}
