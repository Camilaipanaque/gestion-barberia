# Módulo 4: profesionales y horarios

La gestión se integra en `apps/api/src/modules/agenda`, que también mantiene el catálogo de servicios. Un profesional es una cuenta activa del Módulo 1 con rol `barbero`, complementada por su perfil y especialidad. Administradores y recepción gestionan perfiles, servicios, horarios y bloqueos; los roles autenticados pueden consultar perfiles activos y disponibilidad.

## Requisitos cubiertos

| Código | Comportamiento                                                                                                                                                                                                          |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| RF-016 | `POST /api/profesionales` crea el perfil vinculado a una cuenta activa con rol `barbero`. Una cuenta solo puede tener un perfil.                                                                                        |
| RF-017 | `PUT /api/profesionales/:id/servicios` reemplaza el conjunto de servicios asignados; solo acepta servicios activos.                                                                                                     |
| RF-018 | `PUT /api/profesionales/:id/horarios` reemplaza los intervalos semanales. Se permiten varios intervalos por día si no se superponen.                                                                                    |
| RF-019 | `POST /api/profesionales/:id/no-disponibilidades` registra ausencias, pausas o permisos como intervalos de fecha y hora.                                                                                                |
| RF-020 | `GET /api/profesionales/:id/disponibilidad?fecha=AAAA-MM-DD` devuelve intervalos de trabajo menos bloqueos y citas no canceladas. Al incluir `servicioId`, calcula turnos consecutivos usando la duración del servicio. |

## Día de semana y horas

`diaSemana` usa `0` para domingo, `1` para lunes y así sucesivamente hasta `6` para sábado. Las horas semanales usan formato de 24 horas `HH:mm`; el fin debe ser posterior al inicio. La lista de horarios es un reemplazo completo: enviar `horarios: []` deja al profesional sin horario semanal.

Los bloqueos usan fechas ISO 8601 con zona horaria, por ejemplo `2026-10-20T13:00:00-05:00`. La fecha de consulta es un día calendario `AAAA-MM-DD`. Conviene configurar el host de la API con la zona horaria del negocio (America/Lima).

## Ejemplos HTTP

### Crear un perfil profesional

Primero se crea la cuenta autorizada en Identidad con `role: "barbero"`; luego se enlaza su UUID:

```http
POST /api/profesionales
Authorization: Bearer <token-admin-o-recepcion>
Content-Type: application/json

{
  "usuarioId": "UUID-DE-LA-CUENTA-BARBERO",
  "especialidad": "Corte clásico y degradados",
  "descripcion": "Atención para adultos y niños"
}
```

### Asignar servicios

```http
PUT /api/profesionales/UUID-PROFESIONAL/servicios
Authorization: Bearer <token-admin-o-recepcion>
Content-Type: application/json

{ "servicioIds": ["UUID-SERVICIO-CORTE", "UUID-SERVICIO-BARBA"] }
```

Enviar una lista vacía quita todas las asignaciones.

### Configurar horario semanal

```http
PUT /api/profesionales/UUID-PROFESIONAL/horarios
Authorization: Bearer <token-admin-o-recepcion>
Content-Type: application/json

{
  "horarios": [
    { "diaSemana": 1, "inicio": "09:00", "fin": "13:00" },
    { "diaSemana": 1, "inicio": "14:00", "fin": "19:00" },
    { "diaSemana": 2, "inicio": "09:00", "fin": "18:00" },
    { "diaSemana": 6, "inicio": "10:00", "fin": "15:00" }
  ]
}
```

### Registrar período no disponible

```http
POST /api/profesionales/UUID-PROFESIONAL/no-disponibilidades
Authorization: Bearer <token-admin-o-recepcion>
Content-Type: application/json

{
  "inicio": "2026-10-20T13:00:00-05:00",
  "fin": "2026-10-20T15:00:00-05:00",
  "motivo": "Pausa personal"
}
```

### Consultar intervalos y turnos disponibles

Sin `servicioId`, la respuesta incluye intervalos libres. Con `servicioId`, incluye turnos consecutivos ajustados a la duración del servicio y verifica que esté asignado al profesional:

```http
GET /api/profesionales/UUID-PROFESIONAL/disponibilidad?fecha=2026-10-20&servicioId=UUID-SERVICIO
Authorization: Bearer <token>
```

```json
{
  "profesionalId": "UUID-PROFESIONAL",
  "fecha": "2026-10-20",
  "servicioId": "UUID-SERVICIO",
  "duracionMinutos": 30,
  "slots": [
    { "inicio": "09:00", "fin": "09:30" },
    { "inicio": "09:30", "fin": "10:00" }
  ]
}
```

La disponibilidad resta el horario semanal, los períodos no disponibles y las citas pendientes, confirmadas o finalizadas. Las citas canceladas liberan el horario.

## Persistencia y migración

La migración `1729300000000-CreateProfessionalsAndHours.ts` agrega `professionals`, `professional_services`, `professional_hours` y `professional_unavailability` con llaves foráneas hacia `users` y `services`. Solo crea estas tablas; su reversión afecta exclusivamente a ellas.

Con `.env` configurado para la base de desarrollo de XAMPP:

```powershell
corepack pnpm --filter @barbers/api migration:run
```

El contrato actualizado está en [`openapi.yaml`](openapi.yaml). Para probar la API, iniciar backend con `corepack pnpm --filter @barbers/api dev`.

## Pruebas

Las suites de integración y E2E usan `apps/api/.env.test.local`, que debe apuntar únicamente a una base MySQL cuyo nombre termine en `_test`. Con la configuración actual, se usa `barbers_camila_identity_test` en XAMPP y la suite elimina esa base de pruebas al terminar. No apuntes `IDENTIDAD_TEST_DB_NAME` a `barbers_camila` ni a una base con datos de trabajo.

Desde la raíz del repositorio:

```powershell
corepack pnpm --filter @barbers/api test:unit
corepack pnpm --filter @barbers/api test:integration -- profesionales.integration.spec.ts
corepack pnpm --filter @barbers/api test:e2e-api -- profesionales.e2e-api.spec.ts
```

Las pruebas unitarias aíslan repositorios y la lógica de disponibilidad; integración verifica persistencia MySQL; E2E recorre autenticación, permisos y endpoints REST.
