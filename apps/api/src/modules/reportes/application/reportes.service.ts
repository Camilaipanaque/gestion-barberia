import { BadRequestException, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ConsultaPeriodoDto } from '../interface/http/dto/consulta-periodo.dto';

type Periodo = { desde: string; hasta: string; desdeSql: string; hastaExclusivoSql: string };

@Injectable()
export class ReportesService {
  constructor(private readonly dataSource: DataSource) {}

  async citas(query: ConsultaPeriodoDto) {
    const periodo = this.periodo(query);
    const params = [periodo.desdeSql, periodo.hastaExclusivoSql];
    const [porEstado, porDia] = await Promise.all([
      this.dataSource.query(
        `SELECT status AS estado, COUNT(*) AS cantidad
         FROM appointments WHERE starts_at >= ? AND starts_at < ? GROUP BY status ORDER BY status`,
        params,
      ),
      this.dataSource.query(
        `SELECT DATE(starts_at) AS fecha, COUNT(*) AS cantidad
         FROM appointments WHERE starts_at >= ? AND starts_at < ? GROUP BY DATE(starts_at) ORDER BY fecha`,
        params,
      ),
    ]);
    return { periodo: { desde: periodo.desde, hasta: periodo.hasta }, porEstado, porDia };
  }

  async ventas(query: ConsultaPeriodoDto) {
    const periodo = this.periodo(query);
    const params = [periodo.desdeSql, periodo.hastaExclusivoSql];
    const [resumen, porDia, porMetodoPago] = await Promise.all([
      this.dataSource.query(
        `SELECT COUNT(*) AS cantidad, COALESCE(SUM(total), 0) AS total
         FROM sales WHERE status = 'pagada' AND created_at >= ? AND created_at < ?`,
        params,
      ),
      this.dataSource.query(
        `SELECT DATE(created_at) AS fecha, COUNT(*) AS cantidad, COALESCE(SUM(total), 0) AS total
         FROM sales WHERE status = 'pagada' AND created_at >= ? AND created_at < ?
         GROUP BY DATE(created_at) ORDER BY fecha`,
        params,
      ),
      this.dataSource.query(
        `SELECT payment_method AS metodoPago, COUNT(*) AS cantidad, COALESCE(SUM(total), 0) AS total
         FROM sales WHERE status = 'pagada' AND created_at >= ? AND created_at < ?
         GROUP BY payment_method ORDER BY total DESC`,
        params,
      ),
    ]);
    return {
      periodo: { desde: periodo.desde, hasta: periodo.hasta },
      resumen: resumen[0],
      porDia,
      porMetodoPago,
    };
  }

  async serviciosRealizados(query: ConsultaPeriodoDto) {
    const periodo = this.periodo(query);
    const items = await this.dataSource.query(
      `SELECT service_name AS servicio, COUNT(*) AS cantidad,
              COALESCE(SUM(price), 0) AS ingresos, AVG(duration_minutes) AS duracionPromedio
       FROM appointments
       WHERE status = 'finalizada' AND starts_at >= ? AND starts_at < ?
       GROUP BY service_name ORDER BY cantidad DESC, servicio ASC`,
      [periodo.desdeSql, periodo.hastaExclusivoSql],
    );
    return { periodo: { desde: periodo.desde, hasta: periodo.hasta }, items };
  }

  async inventario() {
    const [resumen] = await this.dataSource.query(
      `SELECT COUNT(*) AS productos, COALESCE(SUM(stock_quantity), 0) AS unidades,
              SUM(CASE WHEN stock_quantity <= minimum_stock THEN 1 ELSE 0 END) AS stockBajo,
              COALESCE(SUM(stock_quantity * price), 0) AS valorEnStock
       FROM products WHERE active = 1`,
    );
    const items = await this.dataSource.query(
      `SELECT id, sku, name AS nombre, price AS precio, stock_quantity AS stock,
              minimum_stock AS stockMinimo,
              CASE WHEN stock_quantity <= minimum_stock THEN 1 ELSE 0 END AS bajoStock
       FROM products WHERE active = 1 ORDER BY (stock_quantity <= minimum_stock) DESC, name ASC`,
    );
    return { resumen, items };
  }

  async panel() {
    const ahora = new Date();
    const inicioHoy = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate());
    const inicioManana = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() + 1);
    const inicioMes = new Date(ahora.getFullYear(), ahora.getMonth(), 1);
    const inicioNoventaDias = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() - 90);
    const [citas, ventasHoy, ventasMes, inventario, clientesFrecuentes] = await Promise.all([
      this.dataSource.query(
        'SELECT COUNT(*) AS cantidad FROM appointments WHERE starts_at >= ? AND starts_at < ?',
        [inicioHoy, inicioManana],
      ),
      this.dataSource.query(
        "SELECT COUNT(*) AS cantidad, COALESCE(SUM(total), 0) AS total FROM sales WHERE status = 'pagada' AND created_at >= ? AND created_at < ?",
        [inicioHoy, inicioManana],
      ),
      this.dataSource.query(
        "SELECT COUNT(*) AS cantidad, COALESCE(SUM(total), 0) AS total FROM sales WHERE status = 'pagada' AND created_at >= ? AND created_at < ?",
        [inicioMes, inicioManana],
      ),
      this.dataSource.query(
        'SELECT COUNT(*) AS productos, COALESCE(SUM(stock_quantity), 0) AS unidades, SUM(CASE WHEN stock_quantity <= minimum_stock THEN 1 ELSE 0 END) AS stockBajo FROM products WHERE active = 1',
      ),
      this.dataSource.query(
        `SELECT COUNT(*) AS cantidad FROM (
           SELECT client_id FROM appointments WHERE status = 'finalizada' AND starts_at >= ? AND starts_at < ?
           GROUP BY client_id HAVING COUNT(*) >= 3
         ) frequent`,
        [inicioNoventaDias, inicioManana],
      ),
    ]);
    return {
      citasHoy: Number(citas[0].cantidad),
      ventasHoy: { cantidad: Number(ventasHoy[0].cantidad), total: Number(ventasHoy[0].total) },
      ventasMes: { cantidad: Number(ventasMes[0].cantidad), total: Number(ventasMes[0].total) },
      inventario: {
        productos: Number(inventario[0].productos),
        unidades: Number(inventario[0].unidades),
        stockBajo: Number(inventario[0].stockBajo ?? 0),
      },
      clientesFrecuentes: Number(clientesFrecuentes[0].cantidad),
    };
  }

  private periodo(query: ConsultaPeriodoDto): Periodo {
    const hoy = new Date();
    const desdeDefault = new Date(hoy.getFullYear(), hoy.getMonth(), 1).toISOString().slice(0, 10);
    const desde = query.desde?.slice(0, 10) ?? desdeDefault;
    const hasta = query.hasta?.slice(0, 10) ?? hoy.toISOString().slice(0, 10);
    if (desde > hasta)
      throw new BadRequestException('La fecha inicial debe ser anterior o igual a la fecha final.');
    const siguienteDia = new Date(`${hasta}T00:00:00`);
    siguienteDia.setDate(siguienteDia.getDate() + 1);
    return {
      desde,
      hasta,
      desdeSql: `${desde} 00:00:00`,
      hastaExclusivoSql: `${siguienteDia.toISOString().slice(0, 10)} 00:00:00`,
    };
  }
}
