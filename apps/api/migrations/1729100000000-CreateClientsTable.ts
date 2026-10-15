import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateClientsTable1729100000000 implements MigrationInterface {
  name = 'CreateClientsTable1729100000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE clients (
      id CHAR(36) NOT NULL,
      first_name VARCHAR(80) NOT NULL,
      last_name VARCHAR(100) NOT NULL,
      document_type ENUM('dni', 'carnet_extranjeria', 'pasaporte', 'ruc') NULL,
      document_number VARCHAR(20) NULL,
      telefono VARCHAR(30) NULL,
      email VARCHAR(190) NULL,
      birth_date DATE NULL,
      notas TEXT NULL,
      activo TINYINT(1) NOT NULL DEFAULT 1,
      created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
      updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
      UNIQUE INDEX uq_clients_document (document_type, document_number),
      INDEX idx_clients_name (last_name, first_name),
      INDEX idx_clients_phone (telefono),
      PRIMARY KEY (id)
    ) ENGINE=InnoDB`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE clients');
  }
}
