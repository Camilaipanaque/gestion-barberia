# Módulo 2: gestión de clientes

El módulo vive en `apps/api/src/modules/clientes` y usa la sesión del Módulo 1. No hay registro público: solo una cuenta autenticada con rol permitido puede consultar o modificar fichas.

## Requisitos cubiertos

| Código | Comportamiento                                                                                                                               |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| RF-006 | `POST /api/clientes` registra nombres, apellidos, identificación opcional, teléfono, correo, fecha de nacimiento y notas. Admin y recepción. |
| RF-007 | `GET /api/clientes` lista clientes activos, paginados y buscables por nombre, documento, teléfono o correo. Admin, recepción y barbero.      |
| RF-008 | `PATCH /api/clientes/:id` actualiza campos enviados; permite limpiar valores opcionales con `null`. Admin y recepción.                       |
| RF-009 | `GET /api/clientes/:id/citas` consulta citas más recientes primero.                                                                          |
| RF-010 | `GET /api/clientes/:id/compras` consulta ventas más recientes primero. Solo admin y recepción por contener importes y datos de compra.       |

## Reglas de datos

- La identificación es opcional; si se usa, tipo y número son obligatorios en conjunto y no se repiten.
- El correo se almacena en minúsculas y sin espacios externos. Nombres y apellidos se recortan.
- Los registros se desactivan lógicamente con `activo`; no se borran para preservar las referencias de citas y ventas.
- Las entradas se validan con `ValidationPipe` global (`whitelist`, `transform` y rechazo de campos desconocidos).
- `clients` es la tabla creada por la migración `1729100000000-CreateClientsTable`.

## Contrato de historial con los módulos de agenda y ventas

El historial de citas lee `appointments` con `id`, `client_id`, `starts_at`, `status`, `service_name`, `barber_name` y `price`. El historial de compras lee `sales` con `id`, `client_id`, `created_at`, `total`, `status` y `payment_method`. Los importes se conservan como decimales MySQL. Las rutas devuelven una lista vacía mientras la tabla del módulo correspondiente aún no exista; cuando existe, solo consultan filas asociadas al UUID solicitado. Las migraciones de Agenda y Ventas deben mantener estos nombres/campos o ajustar explícitamente los adaptadores de historial.

## Ejemplos ficticios

Para poblar una tabla `clients` vacía con tres fichas ficticias, configura `SEED_DEMO_CLIENTS=true` en `apps/api/.env` y reinicia la API. El proceso no duplica clientes, se rechaza si `NODE_ENV=production` y no altera fichas si ya existe al menos una. Los correos usan el dominio reservado `.test`.

Registrar cliente:

```http
POST /api/clientes
Authorization: Bearer <token>
Content-Type: application/json

{
  "nombres": "Lucía",
  "apellidos": "Ramos Vega",
  "tipoDocumento": "dni",
  "numeroDocumento": "74839215",
  "telefono": "+51987654321",
  "email": "lucia.ramos@example.test",
  "fechaNacimiento": "1996-04-18",
  "notas": "Prefiere atención por la tarde"
}
```

Buscar y paginar:

```http
GET /api/clientes?q=lucia&pagina=1&limite=20
Authorization: Bearer <token>
```

Respuesta de listado: `{ "items": [], "pagina": 1, "limite": 20, "total": 0, "paginas": 0 }` (el arreglo contiene las fichas coincidentes cuando existen).

## Migración local

Después de configurar `apps/api/.env` para la base local de XAMPP:

```powershell
corepack pnpm --filter @barbers/api migration:run
```

La migración agrega `clients`; no elimina ni reinicia las tablas existentes.
