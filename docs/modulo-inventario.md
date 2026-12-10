# Módulo 6: productos e inventario

El módulo vive en `apps/api/src/modules/inventario`. Cada producto conserva SKU único, precio de venta, stock actual y umbral de stock bajo. El stock inicial es cero: solo cambia mediante movimientos registrados. Las salidas y entradas son transaccionales; cada movimiento identifica al usuario que lo registró y no se puede eliminar desde la API.

## Requisitos cubiertos

| Código | Comportamiento                                                                                                                                       |
| ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| RF-029 | `POST /api/inventario/productos` registra un producto de belleza con SKU, nombre, precio y umbral opcional. Empieza con stock cero.                  |
| RF-030 | `PATCH /api/inventario/productos/:id` actualiza SKU, descripción, precio y umbral; también permite desactivar el producto.                           |
| RF-031 | `POST /api/inventario/productos/:id/entradas` registra una cantidad positiva y aumenta el stock.                                                     |
| RF-032 | `POST /api/inventario/productos/:id/salidas` exige motivo, rechaza cantidades mayores al stock y disminuye existencias de forma transaccional.       |
| RF-033 | `GET /api/inventario/productos` consulta productos y su stock; admite búsqueda, paginación e incluir productos inactivos para administración.        |
| RF-034 | `GET /api/inventario/productos/stock-bajo` y el filtro `bajoStock=true` identifican productos activos con stock menor o igual al mínimo configurado. |

Administración y recepción gestionan productos y movimientos. Los barberos autenticados pueden consultar productos activos. El registro inicial no permite asignar stock directamente; se usa una entrada para conservar el historial.

## Ejemplos

```http
POST /api/inventario/productos
Authorization: Bearer <token-admin-o-recepcion>
Content-Type: application/json

{ "sku": "BEL-001", "nombre": "Cera modeladora", "descripcion": "Fijación media", "precio": 35.90, "stockMinimo": 5 }
```

```http
POST /api/inventario/productos/UUID-PRODUCTO/entradas
Authorization: Bearer <token-admin-o-recepcion>
Content-Type: application/json

{ "cantidad": 12, "motivo": "Compra a proveedor" }
```

```http
POST /api/inventario/productos/UUID-PRODUCTO/salidas
Authorization: Bearer <token-admin-o-recepcion>
Content-Type: application/json

{ "cantidad": 2, "motivo": "Producto dañado" }
```

```http
GET /api/inventario/productos?bajoStock=true&pagina=1&limite=20
Authorization: Bearer <token>
```

La base protege los movimientos con una transacción y bloqueo de fila para evitar que solicitudes concurrentes vendan o retiren más unidades que las disponibles. La migración `1729500000000-CreateInventoryTables.ts` crea `products` y `inventory_movements` sin modificar tablas existentes. Después de configurar `apps/api/.env`, se ejecuta con `corepack pnpm --filter @barbers/api migration:run`.

El contrato de API se mantiene en [`openapi.yaml`](openapi.yaml).
