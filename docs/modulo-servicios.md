# Módulo 3: catálogo de servicios

El catálogo vive en `apps/api/src/modules/agenda`; Agenda es responsable de los servicios que posteriormente se reservarán como citas. La API usa la sesión y los roles del Módulo 1. La tabla de persistencia es `services` y su esquema se administra con migraciones TypeORM.

## Requisitos cubiertos

| Código | Comportamiento                                                                                                                                                  |
| ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| RF-011 | `POST /api/servicios` registra nombre, descripción opcional, precio, duración y categoría. Admin y recepción.                                                   |
| RF-012 | `PATCH /api/servicios/:id` modifica nombre, precio y descripción, entre otros datos. La descripción admite `null` para limpiarla.                               |
| RF-013 | Duración entera entre 5 y 480 minutos.                                                                                                                          |
| RF-014 | Categorías: `corte`, `barba`, `coloracion`, `tratamiento`, `paquete` y `otro`.                                                                                  |
| RF-015 | El mismo `PATCH` cambia `activo`. Las citas futuras deben conservar una copia del precio y duración acordados al reservar, incluso si luego cambia el catálogo. |

## Acceso y comportamiento

- Todas las rutas requieren token Bearer válido.
- Admin y recepción pueden registrar y actualizar servicios, incluido su estado.
- Admin, recepción y barberos pueden consultar los servicios activos.
- Solo admin y recepción pueden incluir servicios inactivos con `?incluirInactivos=true` o consultar por estado. Un barbero nunca verá un servicio desactivado aunque envíe esos parámetros.
- El nombre no se duplica. Precio debe ser mayor que cero, acepta dos decimales y se almacena como `DECIMAL(10,2)`; la duración debe ser un entero de 5 a 480 minutos.
- La desactivación es lógica: conserva referencias históricas y permite reactivar el servicio.

## Categorías disponibles

| Valor         | Uso sugerido                                            |
| ------------- | ------------------------------------------------------- |
| `corte`       | Cortes de cabello y peinados                            |
| `barba`       | Perfilado, arreglo y afeitado                           |
| `coloracion`  | Tintes y trabajos de color                              |
| `tratamiento` | Tratamientos capilares                                  |
| `paquete`     | Combinaciones de servicios                              |
| `otro`        | Servicio que no corresponda a las categorías anteriores |

## Rutas

### Registrar

```http
POST /api/servicios
Authorization: Bearer <token-admin-o-recepcion>
Content-Type: application/json

{
  "nombre": "Corte clásico",
  "descripcion": "Corte tradicional con acabado y peinado.",
  "precio": 25.00,
  "duracionMinutos": 30,
  "categoria": "corte"
}
```

### Buscar y filtrar

```http
GET /api/servicios?q=corte&categoria=corte&pagina=1&limite=20
Authorization: Bearer <token>
```

Admin y recepción pueden listar inactivos con `GET /api/servicios?incluirInactivos=true`, filtrar un estado concreto con `activo=false`, o consultar un servicio inactivo por ID. Barberos reciben únicamente los activos.

### Cambiar precio, duración o disponibilidad

```http
PATCH /api/servicios/<uuid>
Authorization: Bearer <token-admin-o-recepcion>
Content-Type: application/json

{
  "precio": 28.50,
  "duracionMinutos": 35,
  "activo": false
}
```

La especificación completa está en [`openapi.yaml`](openapi.yaml).

## Datos ficticios

Para insertar tres servicios de demostración en una tabla `services` vacía, establecer `SEED_DEMO_SERVICES=true` en `apps/api/.env` y reiniciar la API. El seed no cambia el catálogo si ya existe al menos un servicio y se rechaza en producción. La configuración de ejemplo lo deja desactivado.

## Migración MySQL local

Con `.env` apuntando a la base de desarrollo de XAMPP:

```powershell
corepack pnpm --filter @barbers/api migration:run
```

La migración agrega `services` sin eliminar ni reiniciar otras tablas. No activar `synchronize` en producción.
