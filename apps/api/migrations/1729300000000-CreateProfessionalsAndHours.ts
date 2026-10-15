import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateProfessionalsAndHours1729300000000 implements MigrationInterface {
  name = 'CreateProfessionalsAndHours1729300000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE professionals (
      id CHAR(36) NOT NULL,
      user_id CHAR(36) NOT NULL,
      especialidad VARCHAR(120) NULL,
      descripcion TEXT NULL,
      activo TINYINT(1) NOT NULL DEFAULT 1,
      created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
      updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
      UNIQUE INDEX uq_professionals_user (user_id),
      PRIMARY KEY (id),
      CONSTRAINT fk_professionals_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB`);
    await queryRunner.query(`CREATE TABLE professional_services (
      professional_id CHAR(36) NOT NULL,
      service_id CHAR(36) NOT NULL,
      PRIMARY KEY (professional_id, service_id),
      INDEX idx_professional_services_service (service_id),
      CONSTRAINT fk_professional_services_professional FOREIGN KEY (professional_id) REFERENCES professionals(id) ON DELETE CASCADE,
      CONSTRAINT fk_professional_services_service FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE RESTRICT
    ) ENGINE=InnoDB`);
    await queryRunner.query(`CREATE TABLE professional_hours (
      id CHAR(36) NOT NULL,
      professional_id CHAR(36) NOT NULL,
      day_of_week TINYINT UNSIGNED NOT NULL,
      start_time TIME NOT NULL,
      end_time TIME NOT NULL,
      INDEX idx_professional_hours_day (professional_id, day_of_week),
      PRIMARY KEY (id),
      CONSTRAINT fk_hours_professional FOREIGN KEY (professional_id) REFERENCES professionals(id) ON DELETE CASCADE
    ) ENGINE=InnoDB`);
    await queryRunner.query(`CREATE TABLE professional_unavailability (
      id CHAR(36) NOT NULL,
      professional_id CHAR(36) NOT NULL,
      starts_at DATETIME NOT NULL,
      ends_at DATETIME NOT NULL,
      motivo VARCHAR(250) NULL,
      created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
      INDEX idx_professional_unavailability_period (professional_id, starts_at, ends_at),
      PRIMARY KEY (id),
      CONSTRAINT fk_unavailability_professional FOREIGN KEY (professional_id) REFERENCES professionals(id) ON DELETE CASCADE
    ) ENGINE=InnoDB`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE professional_unavailability');
    await queryRunner.query('DROP TABLE professional_hours');
    await queryRunner.query('DROP TABLE professional_services');
    await queryRunner.query('DROP TABLE professionals');
  }
}
