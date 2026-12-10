import { MigrationInterface, QueryRunner } from 'typeorm';

export class ProductBrandAndImagePath1730100000000 implements MigrationInterface {
  name = 'ProductBrandAndImagePath1730100000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE products ADD COLUMN brand VARCHAR(120) NULL AFTER name');
    await queryRunner.query(
      'ALTER TABLE products ADD COLUMN image_path VARCHAR(255) NULL AFTER description',
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE products DROP COLUMN image_path');
    await queryRunner.query('ALTER TABLE products DROP COLUMN brand');
  }
}
