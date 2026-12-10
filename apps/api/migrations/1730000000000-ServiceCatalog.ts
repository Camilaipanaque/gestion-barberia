import { MigrationInterface, QueryRunner } from 'typeorm';

export class ServiceCatalog1730000000000 implements MigrationInterface {
  name = 'ServiceCatalog1730000000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE services
      ADD COLUMN audience VARCHAR(20) NULL,
      ADD COLUMN image_path VARCHAR(255) NULL,
      ADD COLUMN image_alt VARCHAR(255) NULL`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE services DROP COLUMN image_alt, DROP COLUMN image_path, DROP COLUMN audience',
    );
  }
}
