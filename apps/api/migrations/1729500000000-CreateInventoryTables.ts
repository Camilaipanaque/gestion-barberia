import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateInventoryTables1729500000000 implements MigrationInterface {
  name = 'CreateInventoryTables1729500000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE products (
      id CHAR(36) NOT NULL, sku VARCHAR(60) NOT NULL, name VARCHAR(120) NOT NULL,
      description VARCHAR(1000) NULL, price DECIMAL(10,2) NOT NULL,
      stock_quantity INT UNSIGNED NOT NULL DEFAULT 0, minimum_stock INT UNSIGNED NOT NULL DEFAULT 0,
      active TINYINT(1) NOT NULL DEFAULT 1,
      created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
      updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
      UNIQUE INDEX uq_products_sku (sku), INDEX idx_products_active_stock (active, stock_quantity), PRIMARY KEY (id)
    ) ENGINE=InnoDB`);
    await queryRunner.query(`CREATE TABLE inventory_movements (
      id CHAR(36) NOT NULL, product_id CHAR(36) NOT NULL,
      type ENUM('entrada','salida') NOT NULL, quantity INT UNSIGNED NOT NULL,
      reason VARCHAR(500) NULL, user_id CHAR(36) NOT NULL,
      created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
      INDEX idx_inventory_movements_product_date (product_id, created_at), PRIMARY KEY (id),
      CONSTRAINT fk_inventory_movements_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE RESTRICT,
      CONSTRAINT fk_inventory_movements_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT
    ) ENGINE=InnoDB`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE inventory_movements');
    await queryRunner.query('DROP TABLE products');
  }
}
