// Read-only local diagnosis. Never prints database credentials or customer data.
const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
const mysql = require('mysql2/promise');

(async () => {
  const db = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT ?? 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
  });
  try {
    const [tables] = await db.query(`
      SELECT TABLE_NAME AS name
      FROM information_schema.TABLES
      WHERE TABLE_SCHEMA = DATABASE()
        AND (TABLE_NAME LIKE '%product%' OR TABLE_NAME LIKE '%categor%' OR TABLE_NAME LIKE '%inventor%' OR TABLE_NAME LIKE '%photo%' OR TABLE_NAME LIKE '%imagen%')
      ORDER BY TABLE_NAME
    `);
    const [columns] = await db.query(`
      SELECT TABLE_NAME AS tableName, COLUMN_NAME AS columnName, COLUMN_TYPE AS type, IS_NULLABLE AS nullable
      FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME IN ('products', 'inventory_movements', 'product_categories', 'categories')
      ORDER BY TABLE_NAME, ORDINAL_POSITION
    `);
    const [rows] = await db.query(`
      SELECT active,
        COUNT(*) AS total,
        SUM(price > 0 AND stock_quantity > 0) AS validPriceAndStock,
        SUM(sku LIKE 'DEMO-%') AS demoSku,
        GROUP_CONCAT(DISTINCT category ORDER BY category SEPARATOR ', ') AS categories
      FROM products GROUP BY active ORDER BY active DESC
    `);
    const [[database]] = await db.query('SELECT DATABASE() AS name');
    console.log(JSON.stringify({ mysqlConnected: true, database: database.name, matchingTables: tables, columns, products: rows }));
  } finally {
    await db.end();
  }

  const apiPort = Number(process.env.API_PORT ?? 3000);
  const response = await fetch(`http://127.0.0.1:${apiPort}/api/publico/productos`);
  const products = await response.json();
  console.log(JSON.stringify({ publicApiStatus: response.status, publicProductCount: Array.isArray(products) ? products.length : null }));
})().catch((error) => {
  console.error(JSON.stringify({ diagnosisFailed: true, code: error.code ?? error.name }));
  process.exitCode = 1;
});
