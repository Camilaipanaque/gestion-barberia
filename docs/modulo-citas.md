# Módulo 5: gestión de citas

Las citas pertenecen a `apps/api/src/modules/agenda`. El servicio conserva snapshots del nombre del servicio, nombre del profesional, precio y duración para que cambios posteriores en el catálogo no modifiquen reservas ni el historial del cliente. La cita guarda referencias a `clients`, `professionals` y `services` y satisface el contrato de historial del Módulo 2.

## Requisitos cubiertos

| Código | Comportamiento                                                                                                                                            |
| ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| RF-021 | `GET /api/profesionales/:id/disponibilidad?fecha=AAAA-MM-DD&servicioId=<uuid>` consulta turnos para el servicio, restando bloqueos y citas no canceladas. |
| RF-022 | `POST /api/citas` crea una cita pendiente para un cliente, profesional y servicio activos y asignados. Admin y recepción.                                 |
| RF-023 | La creación y reprogramación bloquean la fila del profesional dentro de una transacción y rechazan intervalos que se solapan.                             |
| RF-024 | `PATCH /api/citas/:id/reprogramar` cambia fecha/hora si la cita está pendiente o confirmada y el nuevo intervalo está libre.                              |
| RF-025 | `PATCH /api/citas/:id/cancelar` cancela una cita pendiente o confirmada y admite motivo. Las citas canceladas liberan disponibilidad.                     |
| RF-026 | `PATCH /api/citas/:id/confirmar` cambia una cita pendiente a confirmada.                                                                                  |
| RF-027 | `PATCH /api/citas/:id/finalizar` marca una cita confirmada como finalizada. Un barbero solo puede finalizar citas propias.                                |
| RF-028 | `GET /api/citas` filtra por fecha, cliente, profesional y estado; `GET /api/citas/:id` consulta detalle. Ambos admiten paginación.                        |

La agenda administrativa consulta las solicitudes actuales con `GET /api/citas?estado=pendiente&soloFuturas=true`. El servidor incluye solo citas cuyo inicio aún no ha pasado y las ordena de la más próxima a la más lejana. La consulta normal del historial omite `soloFuturas`, por lo que las citas vencidas se conservan con su estado original.

## Estados y permisos

| Estado       | Transiciones admitidas                     |
| ------------ | ------------------------------------------ |
| `pendiente`  | `confirmada` o `cancelada`                 |
| `confirmada` | `finalizada`, `cancelada` o reprogramación |
| `cancelada`  | Terminal; libera el intervalo              |
| `finalizada` | Terminal                                   |

Administración y recepción pueden crear, listar, consultar, reprogramar, confirmar y cancelar citas. Los barberos pueden consultar su propia agenda y finalizar únicamente las citas asignadas a su perfil. La creación pública de clientes aún no forma parte de estos requisitos; la API actual exige autenticación de staff.

## Ejemplos

### Consultar turnos (RF-021)

```http
GET /api/profesionales/UUID-PROFESIONAL/disponibilidad?fecha=2026-10-20&servicioId=UUID-SERVICIO
Authorization: Bearer <token>
```

### Registrar una cita (RF-022)

```http
POST /api/citas
Authorization: Bearer <token-admin-o-recepcion>
Content-Type: application/json

{
  "clienteId": "UUID-CLIENTE",
  "profesionalId": "UUID-PROFESIONAL",
  "servicioId": "UUID-SERVICIO",
  "fechaHora": "2026-10-20T09:00:00-05:00",
  "notas": "Corte clásico"
}
```

Las fechas de entrada deben usar ISO 8601 con zona horaria. Se almacenan en MySQL `DATETIME` usando la zona local del servidor, que debe estar configurado con `America/Lima`. El sistema calcula `fechaFin` a partir de la duración actual y conserva precio y duración como snapshots.

### Buscar citas por fecha, cliente o profesional (RF-028)

```http
GET /api/citas?fecha=2026-10-20&clienteId=UUID-CLIENTE&profesionalId=UUID-PROFESIONAL&pagina=1&limite=20
Authorization: Bearer <token>
```

La fecha y los otros filtros son opcionales y se combinan. Un barbero siempre recibe resultados de su propia agenda, aun cuando intente filtrar por otro profesional.

### Reprogramar, confirmar, cancelar y finalizar

```http
PATCH /api/citas/UUID-CITA/reprogramar
Authorization: Bearer <token-admin-o-recepcion>
Content-Type: application/json

{ "fechaHora": "2026-10-20T10:00:00-05:00" }
```

```http
PATCH /api/citas/UUID-CITA/confirmar
Authorization: Bearer <token-admin-o-recepcion>
```

```http
PATCH /api/citas/UUID-CITA/cancelar
Authorization: Bearer <token-admin-o-recepcion>
Content-Type: application/json

{ "motivo": "El cliente solicitó cancelar" }
```

```http
PATCH /api/citas/UUID-CITA/finalizar
Authorization: Bearer <token-del-barbero-asignado>
```

## Persistencia

La migración `1729400000000-CreateAppointmentsTable.ts` agrega `appointments` con relaciones protegidas hacia clientes, profesionales y servicios. Los campos `service_name`, `barber_name`, `price` y `duration_minutes` son snapshots y preservan el formato esperado por `GET /api/clientes/:id/citas`.

Con `apps/api/.env` configurado para la base de desarrollo XAMPP:

```powershell
corepack pnpm --filter @barbers/api migration:run
```

La migración solo crea la tabla de citas e índices relacionados; no elimina tablas ni datos existentes. El contrato de rutas y DTOs está en [`openapi.yaml`](openapi.yaml).

## Pruebas

Desde la raíz del repositorio, las pruebas unitarias aíslan repositorios; integración y E2E usan `apps/api/.env.test.local` y solo permiten una base cuyo nombre termine en `_test`. Con la configuración actual utilizan `barbers_camila_identity_test` en XAMPP y limpian las tablas de prueba al terminar. No configures la base de desarrollo `barbers_camila` en `IDENTIDAD_TEST_DB_NAME`.

```powershell
corepack pnpm --filter @barbers/api test:unit
corepack pnpm --filter @barbers/api test:integration -- profesionales.integration.spec.ts
corepack pnpm --filter @barbers/api test:e2e-api -- profesionales.e2e-api.spec.ts
```

Los escenarios cubren transiciones, snapshots históricos, validación de horarios, solapamientos, consulta filtrada de agenda y el efecto de citas canceladas/no canceladas sobre disponibilidad.
