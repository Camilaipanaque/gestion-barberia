# Módulo 8: fidelización y reportes

Fidelización y Reportes viven en `apps/api/src/modules/fidelizacion` y `apps/api/src/modules/reportes`. Todos los endpoints requieren sesión de administrador o recepción. Los reportes son consultas de solo lectura sobre citas, ventas e inventario ya registrados.

## Requisitos cubiertos

| Código | Comportamiento                                                                                                                                                                               |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| RF-043 | `GET /api/fidelizacion/clientes-frecuentes` identifica clientes activos por sus citas finalizadas en un período (mínimo predeterminado: 3) y muestra visitas, última visita, ventas y gasto. |
| RF-044 | `POST /api/fidelizacion/promociones` registra para un cliente un descuento porcentual o de monto fijo con fecha de inicio y fin.                                                             |
| RF-045 | `GET /api/reportes/citas` agrupa citas por estado y día.                                                                                                                                     |
| RF-046 | `GET /api/reportes/ventas` resume ventas cobradas por día y método de pago, con cantidad e importe.                                                                                          |
| RF-047 | `GET /api/reportes/servicios-realizados` agrupa citas finalizadas por snapshot del servicio, con cantidad, ingresos y duración promedio.                                                     |
| RF-048 | `GET /api/reportes/inventario` devuelve productos activos, unidades, existencias bajas y valor actual en stock.                                                                              |
| RF-049 | `GET /api/reportes/panel` resume citas de hoy, ventas de hoy y del mes, clientes frecuentes y estado del inventario.                                                                         |

## Clientes frecuentes y promociones

Por defecto, la consulta frecuente revisa los últimos tres meses y requiere tres citas finalizadas. Se puede cambiar el período, mínimo y paginación:

```http
GET /api/fidelizacion/clientes-frecuentes?desde=2026-08-01&hasta=2026-10-31&minVisitas=3&pagina=1&limite=20
Authorization: Bearer <token-admin-o-recepcion>
```

Una promoción pertenece a un cliente activo, conserva al usuario que la registró y no puede tener una vigencia invertida. El descuento porcentual está limitado a 100%.

```http
POST /api/fidelizacion/promociones
Authorization: Bearer <token-admin-o-recepcion>
Content-Type: application/json

{
  "clienteId": "UUID-CLIENTE",
  "nombre": "Beneficio por fidelidad",
  "descripcion": "Descuento en su próxima visita",
  "tipoDescuento": "porcentaje",
  "valorDescuento": 15,
  "validaDesde": "2026-10-01",
  "validaHasta": "2026-10-31"
}
```

## Reportes

Los endpoints `/api/reportes/citas`, `/ventas` y `/servicios-realizados` aceptan `desde` y `hasta` en formato `AAAA-MM-DD`. Si se omiten, se usa el mes actual. El reporte de inventario es una fotografía de existencias actuales y no recibe fechas.

La migración `1729700000000-CreateClientPromotionsTable.ts` crea únicamente la tabla `client_promotions`; los reportes consultan las tablas que crean los módulos de Agenda, Inventario y Ventas. Para aplicar la migración después de configurar `apps/api/.env`:

```powershell
corepack pnpm --filter @barbers/api migration:run
```

El panel web está disponible en `/reportes`; ofrece indicadores, lista de clientes frecuentes, registro de promociones y consultas de reportes. En modo sin sesión muestra datos ilustrativos. El contrato completo está en [`openapi.yaml`](openapi.yaml).
