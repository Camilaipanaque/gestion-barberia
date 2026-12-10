# Semana 9 — Proyecto ABP: auditoría y suites priorizadas

**Curso/criterio:** UC2.C7 / C7.I2
**Proyecto:** Barbers Shop Camila
**Fecha de ejecución:** 2026-11-09

## 1. Radiografía del código

| Archivo                                                            | Función observada                                                                   | Riesgo | Cobertura existente                                               |
| ------------------------------------------------------------------ | ----------------------------------------------------------------------------------- | ------ | ----------------------------------------------------------------- |
| `apps/api/src/modules/agenda/application/citas.service.ts`         | Crea y consulta citas; valida fechas, asignaciones y solapamientos; cambia estados. | Alto   | `citas.service.spec.ts`; E2E API de profesionales                 |
| `apps/api/src/modules/agenda/interface/http/citas.controller.ts`   | Publica `POST/GET /citas`, `GET/POST /citas/mias` y acciones administrativas.       | Alto   | E2E API; tests del cliente y del flujo web                        |
| `apps/api/src/modules/agenda/application/profesionales.service.ts` | Gestiona perfiles, servicios, horarios y ausencias.                                 | Alto   | `profesionales.service.spec.ts`; integración y E2E                |
| `apps/api/src/modules/identidad/application/identidad.service.ts`  | Registro de clientes, cuentas, login y sesiones.                                    | Alto   | `client-registration.spec.ts`; integración/E2E                    |
| `apps/web/src/app/customer-landing.tsx`                            | Portada, registro/login, selección y envío de reservas, Mis citas.                  | Alto   | `customer-booking-registration.spec.tsx`, `haircut-flow.spec.tsx` |
| `apps/web/src/app/modules-app.tsx`                                 | Agenda del panel, operaciones administrativas y confirmación.                       | Alto   | `agenda-app.spec.tsx`, `haircut-flow.spec.tsx`                    |
| `apps/api/src/modules/ventas/application/ventas.service.ts`        | Ventas, pedidos pendientes, pago e inventario asociado.                             | Alto   | `ventas.service.spec.ts`                                          |
| `apps/web/src/app/inventory-app.tsx`                               | Pantalla de productos; carga desde API cuando hay sesión.                           | Medio  | `inventory-app.case.tsx`, `inventory-product-form.spec.tsx`       |
| `apps/api/test/integration/identidad.integration.spec.ts`          | Persistencia de identidad/clientes en MySQL de integración.                         | Alto   | La propia suite de integración                                    |
| `e2e/tests/barberia.spec.ts`                                       | Recorridos de navegador de extremo a extremo.                                       | Alto   | Playwright                                                        |

**Stack y motores detectados:** React 18, Vite 5, TypeScript, NestJS 10, TypeORM, MySQL/MariaDB, Jest 29, Vitest 2.1.9, Playwright y Testcontainers MySQL. El API usa `jest --runInBand`; la web usa Vitest con jsdom y Testing Library.

## 2. Estructura y suites

```text
apps/api/
├── src/modules/agenda/{application,interface/http}/
├── src/modules/identidad/
└── test/
    ├── integration/             # MySQL/Testcontainers; no correr sobre datos reales
    ├── e2e-api/                 # API HTTP + base de prueba
    └── suites/
        ├── core.suite.spec.ts
        ├── profesionales.suite.spec.ts
        ├── fast.suite.spec.ts
        ├── slow.suite.spec.ts
        └── jest.suites.config.json
apps/web/
├── src/app/                     # Pantallas React
└── tests/
    ├── suites/inventario.suite.spec.tsx
    ├── inventory-app.case.tsx
    ├── customer-booking-registration.spec.tsx
    ├── haircut-flow.spec.tsx
    └── ...
docs/testing/semana-9-abp.md
```

Las suites API `Core`, `Professionals` y `Fast` apuntan a specs unitarios de `src`; no descubren pruebas de `test/integration` ni `test/e2e-api`. `Slow` importa esas pruebas de forma explícita. Vitest recibe rutas de archivos concretas para los grupos web. No se copiaron casos para formar las suites.

Los ejes se cruzan por diseño: algunos casos Core también son Fast y aparecen en Core, Fast y la suite unitaria completa. Cada invocación selecciona cada spec una sola vez; **no se deben sumar los conteos de varias suites como si fueran casos únicos**.

## 3. Matriz de casos reales

| ID      | Caso existente                                                                                         | Componente          | Riesgo        | Tiempo |
| ------- | ------------------------------------------------------------------------------------------------------ | ------------------- | ------------- | ------ |
| AUTH-01 | `password.service.spec.ts`: hash con salt único y verificación                                         | Identidad           | Core/Critical | Fast   |
| AUTH-02 | `client-registration.spec.ts`: DNI duplicado rechazado sin divulgarlo                                  | Registro de cliente | Core/Critical | Fast   |
| BOOK-01 | `citas.service.spec.ts`: registra cita pendiente con snapshots                                         | Agenda/reservas     | Core/Critical | Fast   |
| BOOK-02 | `citas.service.spec.ts`: rechaza cita que se solapa con otra no cancelada                              | Agenda/reservas     | Core/Critical | Fast   |
| BOOK-03 | `profesionales.e2e-api.spec.ts`: cliente registra; administración confirma; el solapamiento se rechaza | Agenda/identidad    | Core/Critical | Slow   |
| PRO-01  | `profesionales.service.spec.ts`: crea perfil sin cuenta de acceso                                      | Profesionales       | Core          | Fast   |
| PRO-02  | `profesionales.service.spec.ts`: rechaza horarios laborales superpuestos                               | Profesionales       | Core          | Fast   |
| PRO-03  | `profesionales.service.spec.ts`: descuenta ausencias al calcular turnos                                | Profesionales       | Core          | Fast   |
| WEB-01  | `customer-booking-registration.spec.tsx`: conserva el corte elegido durante login/registro             | Reserva web         | Core          | Fast   |
| WA-01   | `whatsapp-button.spec.tsx`: no forma enlace con número inválido                                        | WhatsApp            | Minor         | Fast   |

## 4. Comandos de ejecución selectiva

Desde la raíz del proyecto, en PowerShell de VS Code:

```powershell
# API — riesgo Core, componente Profesionales y selección Fast
corepack pnpm --filter @barbers/api test:suite:core
corepack pnpm --filter @barbers/api test:suite:professionals
corepack pnpm --filter @barbers/api test:suite:fast

# API — suite unitaria completa (no carga integration/ ni e2e-api/)
corepack pnpm --filter @barbers/api test:unit

# Web — suite de Inventario incluida en este commit
corepack pnpm --filter @barbers/web exec vitest run tests/suites/inventario.suite.spec.tsx

# Web — suite completa descubierta por Vitest
corepack pnpm --filter @barbers/web test
```

Para medir de nuevo en PowerShell, envolver una invocación cada vez:

```powershell
$sw = [System.Diagnostics.Stopwatch]::StartNew()
corepack pnpm --filter @barbers/api test:suite:fast
$code = $LASTEXITCODE
$sw.Stop()
"Elapsed: {0:N2} s; exit: {1}" -f $sw.Elapsed.TotalSeconds, $code
```

## 5. Ejecución y resultados medidos

El tiempo de pared se midió para cada comando desde que se lanzó hasta que terminó, e incluye el arranque de pnpm/Jest/Vitest. Se registra por separado el tiempo que reporta el runner. Los resultados corresponden a esta revisión; los tiempos pueden variar entre máquinas.

Las mediciones reflejan el árbol de trabajo local, que contiene pruebas y módulos anteriores que no forman parte de este staging. En una copia limpia, los comandos siguen seleccionando las suites incluidas, pero el conteo de la suite completa puede ser menor. En el árbol local también se verificaron selectores web Core (23/23), reservas (22/22) y Fast (7/7); se omiten de los comandos portables porque sus specs/componentes previos no están incluidos en este commit.

| Grupo                   | Comando usado                                                                                | Casos | Aprobados | Fallidos | Tiempo de pared | Tiempo del runner |
| ----------------------- | -------------------------------------------------------------------------------------------- | ----: | --------: | -------: | --------------: | ----------------: |
| API Core                | `corepack pnpm --filter @barbers/api test:suite:core`                                        |    22 |        22 |        0 |          8.79 s |       Jest 6.51 s |
| API Professionals       | `corepack pnpm --filter @barbers/api test:suite:professionals`                               |     6 |         6 |        0 |          6.74 s |       Jest 5.23 s |
| API Fast                | `corepack pnpm --filter @barbers/api test:suite:fast`                                        |    43 |        43 |        0 |          7.93 s |       Jest 5.90 s |
| API unitarias completas | `corepack pnpm --filter @barbers/api test:unit`                                              |    69 |        69 |        0 |         23.94 s |      Jest 21.90 s |
| Web Inventario          | `corepack pnpm --filter @barbers/web exec vitest run tests/suites/inventario.suite.spec.tsx` |     3 |         3 |        0 |          4.16 s |     Vitest 2.25 s |
| Web completa            | `corepack pnpm --filter @barbers/web test`                                                   |    45 |        45 |        0 |          6.46 s |     Vitest 4.71 s |

### Ahorro medido de API Fast

Comparando las dos mediciones de pared de API con el mismo método:

- Completa: 23.94 s; Fast: 7.93 s.
- Ahorro observado: **16.01 s**, equivalente a **66.9 %** del tiempo de pared de la suite completa.
- Fast ejecutó 43 casos frente a 69 de la suite completa. No es equivalente en cobertura: Fast ofrece respuesta más rápida con un subconjunto; la completa sigue siendo necesaria antes de integrar.

Como contraste, los tiempos internos de Jest fueron 21.90 s y 5.90 s (diferencia 16.00 s). No se usa ese segundo cálculo para el porcentaje anterior.

### Fallas investigadas en Inventario

Los casos fallaban porque `InventoryApp` inicializa `products` vacío y solo llama al catálogo cuando existe token; las pruebas renderizaban la pantalla desconectada, sin token ni respuesta de API. Por eso no aparecían “Aceite para barba”, “Polvo texturizador” ni “Cera modeladora”.

La corrección fue exclusivamente de preparación de prueba: el test instala un token ficticio y simula una respuesta paginada con esos productos; el caso de acceso sin login elimina el token antes de renderizar. **Se conservaron las expectativas** y no se cambiaron el inventario, la tienda ni las reglas de negocio. La suite corregida pasó 3/3, y la suite web completa pasó 45/45.

## 6. Límite de seguridad de Slow

No ejecuté `apps/api/test/suites/slow.suite.spec.ts`, pruebas de integración ni E2E en esta actividad. Leí su configuración sin imprimir credenciales: `.env.test.local` tiene host externo y usa la base `barbers_camila_identity_test`, con sufijo `_test`. Los tests externos comprueban ese sufijo, pero sus hooks pueden ejecutar `dropDatabase()` sobre **esa base de prueba**; los E2E también recrean el esquema de su DB configurada. Por seguridad, Slow queda sin ejecutar. No se conectó desde esta actividad a MySQL y no se modificó `barbers_camila`.

## 7. Auditoría IA — Self-Healing Testing

**Regla real:** la API crea solicitudes con estado `pendiente`; el endpoint `PATCH /api/citas/:id/confirmar` exige rol de administración/recepción y solo cambia citas pendientes. El test unitario de `CitasService` comprueba el estado inicial; el E2E de profesionales cubre el flujo de cliente y confirmación administrativa.

**Error simulado, fuera del código real:** un asistente de IA ve una falla de test y propone cambiar la expectativa de “pendiente” a “confirmada”, o retirar la expectativa de autorización para que el flujo pase.

**Por qué se rechaza:** eso haría que una solicitud aparezca aceptada antes de que el personal la confirme y podría permitir cambios de estado desde un rol no autorizado.

**Revisión humana:** volver al requisito y al controlador; verificar el rol permitido y las transiciones de estado; mantener la aserción de `pendiente` tras crear y comprobar que solo administración/recepción pueden confirmar. La simulación es documental: no se introdujo una falla ni se editó una aserción de producción.

## 8. Evidencias y exposición

Capturas recomendadas para la entrega:

1. Terminal con Core API: 22/22 y tiempo.
2. Terminal con Professionals API: 6/6 y tiempo.
3. Terminal con Fast API: 43/43 y tiempo.
4. Terminal con API completa: 69/69 y tiempo.
5. Terminal con Inventario Web: 3/3 y Web completa: 45/45.
6. El fragmento de test con token/`fetch` simulado y el diff que muestra que las expectativas no cambiaron.
7. La matriz y el apartado Self-Healing de este informe.

**Explicación breve para presentar:** “Clasifiqué pruebas ya existentes del sistema por riesgo, componente y duración. En reservas protegí el estado pendiente, el control de solapamientos y la confirmación autorizada. Las suites Fast reducen el tiempo de feedback; la suite completa confirma el conjunto. Las pruebas lentas se mantienen aisladas porque pueden limpiar su base de pruebas”.

## 9. Reflexión A.I.R.E.

- **A — Aprendizaje:** entendí cómo Jest y Vitest seleccionan archivos y cómo separar pruebas unitarias de integración/E2E.
- **I — Interacción:** usé IA para localizar coberturas y proponer agrupaciones; validé manualmente que no alterara las reglas protegidas.
- **R — Retorno:** API Fast tardó 16.01 s menos que la API unitaria completa en esta medición; el ahorro medido fue 66.9 % de tiempo de pared.
- **E — Entorno:** trabajé sobre los módulos reales de Barbers Shop Camila y simulé la API únicamente en el test de inventario; no escribí en la base real.

## 10. Riesgos de integración continua observados

- El comando raíz con Turbo puede fallar si no resuelve el binario de pnpm en el entorno; los comandos directos por paquete sí se ejecutaron.
- Las suites de categorías se solapan intencionalmente; no sumar sus conteos como casos únicos.
- Slow tiene efectos de limpieza en la base externa de prueba y debe conservar el control `_test`.
- No se ejecutó Playwright E2E ni integración; esta evidencia cubre las suites unitarias seleccionadas y la suite web completa.
