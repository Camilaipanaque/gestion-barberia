import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateIdentityTables1729000000000 implements MigrationInterface {
  name = 'CreateIdentityTables1729000000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE users (
      id CHAR(36) NOT NULL,
      full_name VARCHAR(120) NOT NULL,
      email VARCHAR(190) NOT NULL,
      phone VARCHAR(30) NULL,
      password_hash VARCHAR(255) NOT NULL,
      role ENUM('admin', 'recepcion', 'barbero') NOT NULL DEFAULT 'barbero',
      active TINYINT(1) NOT NULL DEFAULT 1,
      created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
      updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
      UNIQUE INDEX uq_users_email (email),
      PRIMARY KEY (id)
    ) ENGINE=InnoDB`);
    await queryRunner.query(`CREATE TABLE user_sessions (
      id CHAR(36) NOT NULL,
      user_id CHAR(36) NOT NULL,
      expires_at DATETIME(6) NOT NULL,
      revoked_at DATETIME(6) NULL,
      created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
      INDEX idx_user_sessions_user_id (user_id),
      INDEX idx_user_sessions_expiration (expires_at),
      PRIMARY KEY (id),
      CONSTRAINT fk_user_sessions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE user_sessions');
    await queryRunner.query('DROP TABLE users');
  }
}
