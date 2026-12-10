import { MigrationInterface, QueryRunner } from 'typeorm';

export class ProfessionalScheduleExceptions1793308000000 implements MigrationInterface {
  name = 'ProfessionalScheduleExceptions1793308000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE professional_schedule_exceptions (
        id char(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
        professional_id char(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
        created_by_user_id char(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
        starts_on date NOT NULL,
        ends_on date NOT NULL,
        reason varchar(250) NOT NULL,
        weekly_schedule json NOT NULL,
        active tinyint(1) NOT NULL DEFAULT 1,
        created_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        KEY idx_schedule_exception_professional_active_dates (professional_id, active, starts_on, ends_on),
        CONSTRAINT fk_schedule_exception_professional FOREIGN KEY (professional_id) REFERENCES professionals (id) ON DELETE CASCADE,
        CONSTRAINT fk_schedule_exception_created_by FOREIGN KEY (created_by_user_id) REFERENCES users (id) ON DELETE RESTRICT,
        CONSTRAINT chk_schedule_exception_dates CHECK (ends_on >= starts_on)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    const [{ count }] = await queryRunner.query(
      'SELECT COUNT(*) AS count FROM professional_schedule_exceptions',
    );
    if (Number(count) > 0) {
      throw new Error('Rollback refused: active or historical schedule exceptions would be lost.');
    }
    await queryRunner.query('DROP TABLE professional_schedule_exceptions');
  }
}
