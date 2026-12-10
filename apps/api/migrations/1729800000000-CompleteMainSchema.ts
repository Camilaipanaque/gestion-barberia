import { MigrationInterface, QueryRunner } from 'typeorm';

export class CompleteMainSchema1729800000000 implements MigrationInterface {
  name = 'CompleteMainSchema1729800000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE roles (
      id CHAR(36) NOT NULL, name VARCHAR(40) NOT NULL,
      PRIMARY KEY (id), UNIQUE KEY uq_roles_name (name)
    ) ENGINE=InnoDB`);
    await queryRunner.query(`INSERT INTO roles (id, name) VALUES
      ('00000000-0000-4000-8000-000000000001', 'admin'),
      ('00000000-0000-4000-8000-000000000002', 'recepcion'),
      ('00000000-0000-4000-8000-000000000003', 'barbero')`);
    await queryRunner.query('ALTER TABLE users ADD COLUMN role_id CHAR(36) NULL');
    await queryRunner.query(`UPDATE users u JOIN roles r ON r.name = u.role SET u.role_id = r.id`);
    await queryRunner.query('ALTER TABLE users MODIFY role_id CHAR(36) NOT NULL');
    await queryRunner.query(
      `ALTER TABLE users ADD CONSTRAINT fk_users_role FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE RESTRICT`,
    );

    await queryRunner.query(
      "ALTER TABLE products ADD COLUMN category VARCHAR(80) NOT NULL DEFAULT 'general'",
    );
    await queryRunner.query(
      'ALTER TABLE inventory_movements ADD COLUMN reference VARCHAR(120) NULL',
    );

    await queryRunner.query(`CREATE TABLE promotions (
      id CHAR(36) NOT NULL, name VARCHAR(120) NOT NULL, description VARCHAR(1000) NULL,
      starts_at DATE NOT NULL, ends_at DATE NOT NULL,
      status ENUM('activa','inactiva','vencida') NOT NULL DEFAULT 'activa',
      PRIMARY KEY (id), INDEX idx_promotions_dates_status (starts_at, ends_at, status)
    ) ENGINE=InnoDB`);

    await queryRunner.query(`CREATE TABLE audit_logs (
      id CHAR(36) NOT NULL, user_id CHAR(36) NULL, action VARCHAR(120) NOT NULL,
      entity VARCHAR(80) NOT NULL, entity_id VARCHAR(36) NULL,
      created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
      PRIMARY KEY (id), INDEX idx_audit_logs_entity_date (entity, entity_id, created_at),
      CONSTRAINT fk_audit_logs_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    ) ENGINE=InnoDB`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE audit_logs');
    await queryRunner.query('DROP TABLE promotions');
    await queryRunner.query('ALTER TABLE inventory_movements DROP COLUMN reference');
    await queryRunner.query('ALTER TABLE products DROP COLUMN category');
    await queryRunner.query('ALTER TABLE users DROP FOREIGN KEY fk_users_role');
    await queryRunner.query('ALTER TABLE users DROP COLUMN role_id');
    await queryRunner.query('DROP TABLE roles');
  }
}
