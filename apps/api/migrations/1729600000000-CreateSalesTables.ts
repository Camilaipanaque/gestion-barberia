import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateSalesTables1729600000000 implements MigrationInterface {
  name = 'CreateSalesTables1729600000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE sales (
      id CHAR(36) NOT NULL, ticket_code VARCHAR(40) NOT NULL,
      client_id CHAR(36) NULL, user_id CHAR(36) NOT NULL,
      total DECIMAL(10,2) NOT NULL,
      payment_method ENUM('efectivo','tarjeta','transferencia','yape','plin') NOT NULL,
      status VARCHAR(20) NOT NULL DEFAULT 'pagada',
      created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
      UNIQUE INDEX uq_sales_ticket_code (ticket_code), INDEX idx_sales_created_at (created_at),
      PRIMARY KEY (id),
      CONSTRAINT fk_sales_client FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE SET NULL,
      CONSTRAINT fk_sales_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT
    ) ENGINE=InnoDB`);
    await queryRunner.query(`CREATE TABLE sale_items (
      id CHAR(36) NOT NULL, sale_id CHAR(36) NOT NULL,
      item_type ENUM('producto','servicio') NOT NULL,
      product_id CHAR(36) NULL, service_id CHAR(36) NULL,
      item_name VARCHAR(120) NOT NULL, item_sku VARCHAR(60) NULL,
      quantity INT UNSIGNED NOT NULL,
      unit_price DECIMAL(10,2) NOT NULL, line_total DECIMAL(10,2) NOT NULL,
      PRIMARY KEY (id), INDEX idx_sale_items_sale (sale_id),
      CONSTRAINT fk_sale_items_sale FOREIGN KEY (sale_id) REFERENCES sales(id) ON DELETE CASCADE,
      CONSTRAINT fk_sale_items_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL,
      CONSTRAINT fk_sale_items_service FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE SET NULL
    ) ENGINE=InnoDB`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE sale_items');
    await queryRunner.query('DROP TABLE sales');
  }
}
