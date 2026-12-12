const path = require('node:path');
const { randomBytes, scrypt: scryptCallback } = require('node:crypto');
const { promisify } = require('node:util');
const dotenv = require('dotenv');
const mysql = require('mysql2/promise');

dotenv.config({ path: path.resolve(__dirname, '../.env') });
const scrypt = promisify(scryptCallback);

function assertSafeSeedEnvironment() {
  const isProduction = process.env.NODE_ENV?.toLowerCase() === 'production'
    || process.env.RAILWAY_ENVIRONMENT?.toLowerCase() === 'production';
  const isRailway = Boolean(process.env.RAILWAY_PROJECT_ID || process.env.RAILWAY_ENVIRONMENT_ID);

  if (isProduction || isRailway) {
    throw new Error('El seed demo está bloqueado en entornos de producción o Railway.');
  }
  if (process.env.ALLOW_DEMO_SEED !== 'true') {
    throw new Error('Para ejecutar el seed demo localmente, configure ALLOW_DEMO_SEED=true de forma explícita.');
  }
}

function requiredEnvironmentValue(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Falta la variable requerida ${name}.`);
  return value;
}

const ids = {
  cliente1: 'd0000000-0000-4000-8000-000000000001',
  cliente2: 'd0000000-0000-4000-8000-000000000002',
  cliente3: 'd0000000-0000-4000-8000-000000000003',
  servicio1: 'd1000000-0000-4000-8000-000000000001',
  servicio2: 'd1000000-0000-4000-8000-000000000002',
  servicio3: 'd1000000-0000-4000-8000-000000000003',
  profesional: 'd2000000-0000-4000-8000-000000000001',
  producto1: 'd3000000-0000-4000-8000-000000000001',
  producto2: 'd3000000-0000-4000-8000-000000000002',
  producto3: 'd3000000-0000-4000-8000-000000000003',
  cita: 'd4000000-0000-4000-8000-000000000001',
  venta: 'd5000000-0000-4000-8000-000000000001',
  promo: 'd6000000-0000-4000-8000-000000000001',
  promoCliente: 'd7000000-0000-4000-8000-000000000001',
  auditoria: 'd8000000-0000-4000-8000-000000000001',
};

const roleIds = {
  admin: '00000000-0000-4000-8000-000000000001',
  recepcion: '00000000-0000-4000-8000-000000000002',
  barbero: '00000000-0000-4000-8000-000000000003',
};

async function passwordHash(password) {
  const salt = randomBytes(16).toString('hex');
  const key = await scrypt(password, salt, 64);
  return `scrypt$${salt}$${key.toString('hex')}`;
}

function sqlDateTime(date) {
  return date.toISOString().slice(0, 19).replace('T', ' ');
}

async function run() {
  assertSafeSeedEnvironment();
  const dbPassword = requiredEnvironmentValue('DB_PASSWORD');
  const demoPasswords = {
    admin: requiredEnvironmentValue('DEMO_ADMIN_PASSWORD'),
    recepcion: requiredEnvironmentValue('DEMO_RECEPCION_PASSWORD'),
    barbero: requiredEnvironmentValue('DEMO_BARBERO_PASSWORD'),
  };
  const db = await mysql.createConnection({
    host: process.env.DB_HOST ?? 'localhost',
    port: Number(process.env.DB_PORT ?? 3306),
    user: process.env.DB_USER ?? 'barbers',
    password: dbPassword,
    database: process.env.DB_NAME ?? 'barbers_camila',
    timezone: 'Z',
  });

  try {
    await db.beginTransaction();

    const demoUsers = [
      { key: 'admin', name: 'Valeria Administradora Demo', email: 'admin.demo@barbers.local', phone: '000000001', password: demoPasswords.admin },
      { key: 'recepcion', name: 'Mateo Recepción Demo', email: 'recepcion.demo@barbers.local', phone: '000000002', password: demoPasswords.recepcion },
      { key: 'barbero', name: 'Diego Barbero Demo', email: 'barbero.demo@barbers.local', phone: '000000003', password: demoPasswords.barbero },
    ];
    const users = {};
    for (const item of demoUsers) {
      await db.execute(
        `INSERT IGNORE INTO users (id, full_name, email, phone, password_hash, role, role_id, active)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
        [`d9000000-0000-4000-8000-00000000000${Object.keys(users).length + 1}`, item.name, item.email, item.phone, await passwordHash(item.password), item.key, roleIds[item.key]],
      );
      const [[user]] = await db.execute('SELECT id FROM users WHERE email = ?', [item.email]);
      users[item.key] = user.id;
    }

    const clients = [
      [ids.cliente1, 'Lucía', 'Ramos Vega', '000000101', 'lucia.demo@correo.test'],
      [ids.cliente2, 'Andrés', 'Salazar Pinto', '000000102', 'andres.demo@correo.test'],
      [ids.cliente3, 'Camila', 'Torres Díaz', '000000103', 'camila.demo@correo.test'],
    ];
    for (const [id, first, last, phone, email] of clients) {
      await db.execute(
        `INSERT IGNORE INTO clients (id, first_name, last_name, telefono, email, birth_date, notas)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [id, first, last, phone, email, '1995-05-15', 'Registro ficticio para pruebas de demostración.'],
      );
    }

    const services = [
      [ids.servicio1, 'Corte demo clásico', 'corte', 25, 30],
      [ids.servicio2, 'Perfilado de barba demo', 'barba', 18, 25],
      [ids.servicio3, 'Corte y barba demo', 'paquete', 38, 50],
    ];
    const serviceIds = {};
    for (const [id, name, category, price, duration] of services) {
      await db.execute(
        `INSERT IGNORE INTO services (id, name, description, price, duration_minutes, category, active)
         VALUES (?, ?, ?, ?, ?, ?, 1)`,
        [id, name, 'Servicio ficticio para verificar la aplicación.', price, duration, category],
      );
      const [[service]] = await db.execute('SELECT id FROM services WHERE name = ?', [name]);
      serviceIds[name] = service.id;
    }

    await db.execute(
      `INSERT IGNORE INTO professionals (id, user_id, especialidad, descripcion, activo)
       VALUES (?, ?, 'Barbería', 'Profesional ficticio para pruebas.', 1)`,
      [ids.profesional, users.barbero],
    );
    const [[professional]] = await db.execute('SELECT id FROM professionals WHERE user_id = ?', [users.barbero]);
    for (const serviceId of Object.values(serviceIds)) {
      await db.execute('INSERT IGNORE INTO professional_services (professional_id, service_id) VALUES (?, ?)', [professional.id, serviceId]);
    }
    for (let day = 1; day <= 6; day += 1) {
      await db.execute(
        'INSERT IGNORE INTO professional_hours (id, professional_id, day_of_week, start_time, end_time) VALUES (?, ?, ?, ?, ?)',
        [`d2100000-0000-4000-8000-${String(day).padStart(12, '0')}`, professional.id, day, '09:00:00', '18:00:00'],
      );
    }

    const products = [
      [ids.producto1, 'DEMO-CERA-01', 'Cera mate demo', 'cabello', 35, 18, 5],
      [ids.producto2, 'DEMO-OLEO-01', 'Óleo para barba demo', 'barba', 28, 2, 5],
      [ids.producto3, 'DEMO-SHAM-01', 'Shampoo fortalecedor demo', 'cabello', 42, 12, 4],
    ];
    const productIds = {};
    for (const [id, sku, name, category, price, stock, minimum] of products) {
      await db.execute(
        `INSERT IGNORE INTO products (id, sku, name, description, category, price, stock_quantity, minimum_stock, active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        [id, sku, name, 'Producto ficticio para pruebas de inventario.', category, price, stock, minimum],
      );
      const [[product]] = await db.execute('SELECT id FROM products WHERE sku = ?', [sku]);
      productIds[sku] = product.id;
    }

    await db.execute(
      `INSERT IGNORE INTO inventory_movements (id, product_id, type, quantity, reason, reference, user_id)
       VALUES (?, ?, 'entrada', 20, 'Carga inicial ficticia de prueba', 'DEMO-ENTRADA-01', ?),
              (?, ?, 'salida', 2, 'Venta ficticia DEMO-2026-001', 'DEMO-2026-001', ?)`,
      ['d3100000-0000-4000-8000-000000000001', productIds['DEMO-CERA-01'], users.admin,
        'd3100000-0000-4000-8000-000000000002', productIds['DEMO-CERA-01'], users.admin],
    );

    const start = new Date(Date.now() + 3 * 86400000);
    start.setUTCHours(15, 0, 0, 0);
    const end = new Date(start.getTime() + 30 * 60000);
    const appointmentTime = sqlDateTime(start);
    await db.execute(
      `INSERT IGNORE INTO appointments
       (id, client_id, professional_id, service_id, starts_at, ends_at, status, service_name, barber_name, price, duration_minutes, notas)
       VALUES (?, ?, ?, ?, ?, ?, 'confirmada', ?, ?, 25, 30, 'Cita ficticia para pruebas.')`,
      [ids.cita, ids.cliente1, professional.id, serviceIds['Corte demo clásico'], appointmentTime,
        sqlDateTime(end), 'Corte demo clásico', 'Diego Barbero Demo'],
    );

    await db.execute(
      `INSERT IGNORE INTO sales (id, ticket_code, client_id, user_id, total, payment_method, status)
       VALUES (?, 'DEMO-2026-001', ?, ?, 70.00, 'efectivo', 'pagada')`,
      [ids.venta, ids.cliente1, users.recepcion],
    );
    await db.execute(
      `INSERT IGNORE INTO sale_items
       (id, sale_id, item_type, product_id, service_id, item_name, item_sku, quantity, unit_price, line_total)
       VALUES (?, ?, 'producto', ?, NULL, 'Cera mate demo', 'DEMO-CERA-01', 2, 35.00, 70.00)`,
      ['d5100000-0000-4000-8000-000000000001', ids.venta, productIds['DEMO-CERA-01']],
    );

    const from = new Date().toISOString().slice(0, 10);
    const until = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
    await db.execute(
      `INSERT IGNORE INTO promotions (id, name, description, starts_at, ends_at, status)
       VALUES (?, 'Promoción demo de temporada', 'Promoción ficticia para revisar fidelización.', ?, ?, 'activa')`,
      [ids.promo, from, until],
    );
    await db.execute(
      `INSERT IGNORE INTO client_promotions
       (id, client_id, name, description, discount_type, discount_value, valid_from, valid_until, status, created_by)
       VALUES (?, ?, 'Descuento demo 10%', 'Beneficio ficticio para cliente frecuente.', 'porcentaje', 10, ?, ?, 'activa', ?)`,
      [ids.promoCliente, ids.cliente1, from, until, users.admin],
    );
    await db.execute(
      `INSERT IGNORE INTO audit_logs (id, user_id, action, entity, entity_id)
       VALUES (?, ?, 'registro_demo_creado', 'clientes', ?)`,
      [ids.auditoria, users.admin, ids.cliente1],
    );

    await db.commit();
    const tables = ['users', 'clients', 'professionals', 'services', 'professional_services', 'professional_hours', 'appointments', 'products', 'inventory_movements', 'sales', 'sale_items', 'promotions', 'client_promotions', 'audit_logs'];
    for (const table of tables) {
      const [[row]] = await db.query(`SELECT COUNT(*) AS total FROM \`${table}\``);
      process.stdout.write(`${table}: ${row.total}\n`);
    }
    process.stdout.write('Se insertaron (o ya existían) registros demo idempotentes.\n');
  } catch (error) {
    await db.rollback();
    throw error;
  } finally {
    await db.end();
  }
}

run().catch((error) => {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
});
