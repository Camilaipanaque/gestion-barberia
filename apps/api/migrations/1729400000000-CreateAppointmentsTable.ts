import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateAppointmentsTable1729400000000 implements MigrationInterface {
  name = 'CreateAppointmentsTable1729400000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE appointments (
      id CHAR(36) NOT NULL,
      client_id CHAR(36) NOT NULL,
      professional_id CHAR(36) NOT NULL,
      service_id CHAR(36) NOT NULL,
      starts_at DATETIME NOT NULL,
      ends_at DATETIME NOT NULL,
      status ENUM('pendiente', 'confirmada', 'cancelada', 'finalizada') NOT NULL DEFAULT 'pendiente',
      service_name VARCHAR(100) NOT NULL,
      barber_name VARCHAR(120) NOT NULL,
      price DECIMAL(10,2) NOT NULL,
      duration_minutes SMALLINT UNSIGNED NOT NULL,
      notas VARCHAR(1000) NULL,
      cancel_reason VARCHAR(250) NULL,
      completed_at DATETIME NULL,
      created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
      updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
      INDEX idx_appointments_professional_period (professional_id, starts_at, ends_at),
      INDEX idx_appointments_client_date (client_id, starts_at),
      INDEX idx_appointments_status_date (status, starts_at),
      PRIMARY KEY (id),
      CONSTRAINT fk_appointments_client FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE RESTRICT,
      CONSTRAINT fk_appointments_professional FOREIGN KEY (professional_id) REFERENCES professionals(id) ON DELETE RESTRICT,
      CONSTRAINT fk_appointments_service FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE RESTRICT
    ) ENGINE=InnoDB`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE appointments');
  }
}
