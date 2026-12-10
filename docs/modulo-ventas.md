# Módulo 7: ventas y tickets

El módulo vive en `apps/api/src/modules/ventas`. Una venta conserva el precio y nombre de cada línea al momento del cobro, el cajero, el método de pago y el total calculado por el servidor. Productos y servicios se agregan mediante `tipo` (`producto` o `servicio`) y `referenciaId`; el cliente es opcional.

## Requisitos cubiertos

| Código | Comportamiento                                                                                                                               |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| RF-035 | `POST /api/ventas` registra una venta pagada con código único de ticket.                                                                     |
| RF-036 | Los artículos de tipo `producto` se guardan en el detalle con SKU y precio snapshot.                                                         |
| RF-037 | Los artículos de tipo `servicio` se guardan en el detalle con nombre y precio snapshot.                                                      |
| RF-038 | El total se calcula en el servidor desde los precios actuales y las cantidades; no se acepta un total del cliente.                           |
| RF-039 | Cada venta registra método: efectivo, tarjeta, transferencia, Yape o Plin.                                                                   |
| RF-040 | El servidor bloquea filas de productos, valida stock y descuenta unidades junto con la venta y sus movimientos de salida en una transacción. |
| RF-041 | `GET /api/ventas/:id/ticket` devuelve el comprobante interno con los datos snapshot para su impresión.                                       |
| RF-042 | `GET /api/ventas` consulta historial paginado por fecha y código de ticket.                                                                  |

Administración y recepción pueden registrar y consultar ventas. Los artículos inactivos no se pueden cobrar. Si falta stock o falla el detalle/movimiento, la transacción completa se revierte.

## Registrar una venta

```http
POST /api/ventas
Authorization: Bearer <token-admin-o-recepcion>
Content-Type: application/json

{
  "clienteId": "UUID-CLIENTE-OPCIONAL",
  "metodoPago": "yape",
  "items": [
    { "tipo": "producto", "referenciaId": "UUID-PRODUCTO", "cantidad": 2 },
    { "tipo": "servicio", "referenciaId": "UUID-SERVICIO", "cantidad": 1 }
  ]
}
```

El ticket incluye código, fecha, cajero, cliente (o público general), método de pago, líneas, total por línea y total de venta. Las líneas se conservan aunque posteriormente se cambie el precio o nombre del producto/servicio.

## Historial e impresión

```http
GET /api/ventas?desde=2026-10-01&hasta=2026-10-31&pagina=1&limite=20
GET /api/ventas/UUID-VENTA/ticket
Authorization: Bearer <token-admin-o-recepcion>
```

La migración `1729600000000-CreateSalesTables.ts` crea `sales` y `sale_items`. Requiere las tablas existentes de identidad, clientes, servicios e inventario. Después de configurar `apps/api/.env`, se ejecuta con `corepack pnpm --filter @barbers/api migration:run`.

El contrato se mantiene en [`openapi.yaml`](openapi.yaml).
