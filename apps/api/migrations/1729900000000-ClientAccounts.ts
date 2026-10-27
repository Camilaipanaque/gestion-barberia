import { MigrationInterface, QueryRunner } from 'typeorm';

export class ClientAccounts1729900000000 implements MigrationInterface {
  name = 'ClientAccounts1729900000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      "ALTER TABLE users MODIFY role ENUM('admin','recepcion','barbero','cliente') NOT NULL DEFAULT 'barbero'",
    );
    await queryRunner.query(
      `INSERT INTO roles (id, name) VALUES ('00000000-0000-4000-8000-000000000004', 'cliente')`,
    );
    await queryRunner.query('ALTER TABLE users ADD COLUMN client_id CHAR(36) NULL');
    await queryRunner.query(
      'ALTER TABLE users ADD UNIQUE INDEX uq_users_client_id (client_id)',
    );
    await queryRunner.query(
      'ALTER TABLE users ADD CONSTRAINT fk_users_client FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE SET NULL',
    );
    await queryRunner.query(
      `UPDATE users SET role_id = '00000000-0000-4000-8000-000000000004' WHERE role = 'cliente'`,
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DELETE FROM users WHERE role = 'cliente' AND client_id IS NOT NULL`,
    );
    await queryRunner.query('ALTER TABLE users DROP FOREIGN KEY fk_users_client');
    await queryRunner.query('ALTER TABLE users DROP INDEX uq_users_client_id');
    await queryRunner.query('ALTER TABLE users DROP COLUMN client_id');
    await queryRunner.query("DELETE FROM roles WHERE name = 'cliente'");
    await queryRunner.query(
      "ALTER TABLE users MODIFY role ENUM('admin','recepcion','barbero') NOT NULL DEFAULT 'barbero'",
    );
  }
}
