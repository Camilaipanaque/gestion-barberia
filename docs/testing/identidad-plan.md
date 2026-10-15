# Plan Maestro de pruebas: usuarios y seguridad

## 1. Diagnóstico arquitectónico y testabilidad

### 1.1 Stack detectado

| Elemento         | Detectado                                                                                                                                 |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Lenguaje/runtime | TypeScript, Node.js; el repositorio declara Node 20 (`.nvmrc`). La sesión local usa Node 24.21.0.                                         |
| Framework        | NestJS 10, TypeORM 0.3, MySQL/MariaDB.                                                                                                    |
| Tests instalados | Jest 29 + ts-jest, Nest Testing, Supertest. Playwright está en workspace para E2E de web.                                                 |
| Módulo probado   | `apps/api/src/modules/identidad`: cuentas, hash scrypt, JWT HS256, sesiones persistidas, guard de autenticación, guard de roles y perfil. |

### 1.2 Dependencias y límite de pruebas

| Componente                   | Unitario: simular                                          | Integración: real                                          |
| ---------------------------- | ---------------------------------------------------------- | ---------------------------------------------------------- |
| `PasswordService`            | Nada; función criptográfica local                          | No necesita BD                                             |
| `TokenService`               | ConfigService como stub; reloj controlado para vencimiento | Firma/claims consumidos por AuthGuard en prueba de sistema |
| `IdentidadService`           | Repositorios y servicios para reglas de aplicación         | TypeORM + MySQL efímero, hashing y sesiones reales         |
| `AuthGuard` / `RolesGuard`   | Contexto HTTP y reflector en pruebas específicas           | Nest HTTP real con JWT + MySQL                             |
| `IdentidadController` / DTOs | No reemplazar validación en pruebas de sistema             | Nest + Supertest, `ValidationPipe` global                  |
| XAMPP local                  | Nunca usar datos reales en CI                              | MySQL 8 efímero de Testcontainers; en CI Docker runner     |

### 1.3 Riesgos/deuda de testabilidad

- La lógica de bootstrap demo está dentro de `onModuleInit`. Pruebas deben desactivar `SEED_DEMO_USERS`; no deben depender del estado de una BD compartida.
- El token incluye rol, pero la autorización consulta el rol del usuario persistido; comprobar cambios de rol e inactivación de cuenta en integración.
- Cada petición protegida consulta sesión y usuario. Esto permite revocación inmediata, pero debe medirse la latencia con concurrencia antes de crecer.
- Actualmente no hay rate limiting en el login ni política de bloqueo de intentos. Añadir un límite en gateway/API y pruebas de abuso antes de exposición pública.
- No hay ruta de cambio de contraseña, recuperación ni administración para desactivar cuentas. Son capacidades futuras; no deben asumirse como cubiertas por RF-001…RF-005.
- No existe UI de autenticación en web; el nivel System valida el API HTTP completo. El flujo de interfaz queda pendiente hasta construir pantallas.

## 2. Matriz de aplicativos y herramientas

| Nivel              | Librería/framework                       | Aplicativo/motor             | Uso aquí                                 | Instalación                                                   |
| ------------------ | ---------------------------------------- | ---------------------------- | ---------------------------------------- | ------------------------------------------------------------- |
| Unit               | Jest + ts-jest (ya instalado)            | Node 20+, no DB              | Scrypt, JWT, configuración               | Ya está en `apps/api`; `pnpm install`                         |
| Integration        | Jest + `@testcontainers/mysql`           | Docker Desktop/Engine        | TypeORM y MySQL desechable               | `pnpm --filter @barbers/api add -D @testcontainers/mysql`     |
| System/API E2E     | Supertest + Nest Testing (ya instalados) | API Nest + MySQL aislado     | Login, RBAC, perfil y logout por HTTP    | Ya está en `apps/api`; `pnpm install`                         |
| System/UI          | Playwright Test (ya en `@barbers/e2e`)   | Chromium                     | Cuando exista login web                  | `pnpm --filter @barbers/e2e exec playwright install chromium` |
| Performance        | k6                                       | k6 CLI                       | Login + perfil con VUs limitados         | Windows: `winget install k6 --source winget`                  |
| UAT/BDD            | Gherkin + checklist versionado           | PO/representante del negocio | Aprobación de reglas visibles al usuario | Sin paquete; feature y checklist en `e2e/uat` y `docs/uat`    |
| Calidad del código | Jest coverage                            | GitHub Actions               | Quality gate por unidad                  | Incluido en `pnpm --filter @barbers/api test:cov`             |

Playwright y k6 no sustituyen Testcontainers: uno verifica navegador/API visual y el otro carga; la base de integración sigue siendo MySQL real desechable.

## 3. Estructura de pruebas

```text
apps/api/
├── src/modules/identidad/
│   └── application/*.spec.ts          # Nivel 1: unitarias
└── test/
    ├── integration/
    │   └── identidad.integration.spec.ts # Nivel 2: MySQL Testcontainers
    └── e2e-api/
        └── identidad.e2e-api.spec.ts   # Nivel 3: API completa con Supertest
e2e/
├── load/identity-login.js              # Nivel 3: k6
└── uat/usuarios-seguridad.feature      # Nivel 4: escenarios de negocio
docs/uat/usuarios-seguridad-checklist.md # Registro de aprobación manual
.cursor/rules/testing.mdc               # Contexto reusable para agente de código
```

## 4. Nivel 1: unitarias

### 4.1 Comportamientos

- Contraseña produce salt/hash distintos para el mismo texto y solo el texto correcto verifica.
- Hashes corruptos, algoritmos ajenos y tamaños inválidos fallan cerrados.
- JWT conserva `sub`, `sid`, rol y expiración; firma alterada se rechaza.
- Configuración insegura o duración fuera de límites detiene el arranque.

### 4.2 Herramientas

Jest/ts-jest ya están instalados en API. No levantar MySQL ni usar usuarios demo.

### 4.3 Ejecución

```powershell
corepack pnpm install
corepack pnpm --filter @barbers/api test:unit
corepack pnpm --filter @barbers/api test:cov
```

### 4.4 Tests entregados

Ver `password.service.spec.ts` y `token.service.spec.ts` junto a las clases reales. Cubren happy path, hashes malformados, firma cambiada y parámetros inseguros. El umbral está definido en `apps/api/package.json` para estos dos servicios criptográficos; Jest fallará si no lo alcanza.

## 5. Nivel 2: integración

### 5.1 Comportamientos

Verifica guardado/lectura de usuarios, normalización de correo, hash persistido, sesión asociada, revocación efectiva, conflictos de correo e inicio con clave errónea.

### 5.2 Herramientas

Jest, Nest Testing, TypeORM, `@testcontainers/mysql` y Docker. No apunta al XAMPP del desarrollador: crea y destruye un contenedor `mysql:8.4` independiente.

### 5.3 Preparación y comando

```powershell
# Instalar Docker Desktop y esperar a que el engine indique que está activo.
corepack pnpm --filter @barbers/api add -D @testcontainers/mysql
corepack pnpm install
corepack pnpm --filter @barbers/api test:integration
```

En Windows Testcontainers requiere Docker Desktop disponible. En GitHub Actions, el runner Ubuntu ya proporciona Docker.

También puedes ejecutar la misma integración sobre tu XAMPP/MariaDB local, aislada de la base con las cuentas demo:

```powershell
# Crear primero una base exclusiva de pruebas en MySQL Workbench o XAMPP.
Copy-Item apps/api/.env.test.example apps/api/.env.test.local
corepack pnpm --filter @barbers/api test:integration:xampp
```

La configuración de ejemplo apunta a `barbers_camila_identity_test`. `dropSchema` elimina y reconstruye las tablas de ese esquema y la suite lo limpia al terminar. La prueba rechaza bases externas cuyo nombre no termine en `_test`; no apuntar a `barbers_camila`.

### 5.4 Test entregado

`apps/api/test/integration/identidad.integration.spec.ts` usa Testcontainers/MySQL 8.4 por defecto; con `.env.test.local` conecta a XAMPP. En ambos casos usa una base de test aislada, crea entidades TypeORM con `synchronize`, crea una cuenta, inicia sesión, revoca token y comprueba duplicidad/credenciales erróneas.

## 6. Nivel 3: sistema, API E2E y carga

### 6.1 Comportamientos

Recorre requests HTTP reales sobre Nest, pipes de validación, controller, guards, servicio, persistencia y serialización JSON. El script de carga mide login + consulta de perfil. No hay aún login UI.

### 6.2 Herramientas

Supertest/Nest Testing ya están en API. k6 es CLI externo. Playwright está listo en `e2e` para cuando exista la pantalla de inicio de sesión.

### 6.3 Ejecución local segura

```powershell
# La API local necesita tablas migradas y solo cuentas demo.
corepack pnpm --filter @barbers/api test:system

# Carga corta y moderada, contra la instancia local; no ejecutar contra producción.
k6 run -e API_BASE_URL=http://localhost:3000/api `
  -e DEMO_EMAIL=admin.demo@barbers.local `
  -e DEMO_PASSWORD=DemoAdmin2026! e2e/load/identity-login.js
```

### 6.4 Test entregado

`apps/api/test/e2e-api/identidad.e2e-api.spec.ts` cubre login correcto/incorrecto, datos sensibles ausentes, rechazo 403 al rol barbero, patch de perfil y revocación que produce 401. Usa solo cuentas demo locales y no crea usuarios permanentes.

## 7. Nivel 4: aceptación UAT/BDD

### 7.1 Feature Gherkin

Los cuatro escenarios de aceptación están en `e2e/uat/usuarios-seguridad.feature`: admin inicia sesión, barbero no registra cuentas, logout invalida token y el profesional actualiza solo su perfil.

### 7.2 Validación del Product Owner

Usar `docs/uat/usuarios-seguridad-checklist.md`, registrar estado y evidencia por UAT-001…UAT-006. No aprobar con una respuesta HTTP aislada si la expectativa del negocio exige verificar perfil, rol o ausencia de una cuenta.

### 7.3 Pasos de aprobación

1. Preparar entorno no productivo con datos ficticios.
2. Ejecutar los escenarios de feature contra el contrato actual.
3. Completar la checklist y adjuntar respuestas saneadas/capturas, sin tokens ni contraseñas.
4. El PO registra aprobador, versión, fecha y defectos abiertos; release requiere los criterios obligatorios aprobados.

## 8. Skills, MCP y flujo agéntico

### 8.1 Regla de agente

`.cursor/rules/testing.mdc` queda lista y limitada a identidad/tests/UAT. Exige RF-001…RF-005, aislamiento por nivel, protección de secretos, limpieza y actualización de OpenAPI/trazabilidad.

### 8.2 MCP/herramientas

- **Playwright MCP oficial** sirve para explorar la futura pantalla con navegador y revisar accesibilidad/estados visuales; no debe recibir contraseñas reales ni considerarse una frontera de seguridad.
- **Testcontainers** es la herramienta de infraestructura de test del backend. MCP de base de datos no es necesario para automatizar integración y no se debe conectar un agente a la BD local con privilegios de escritura.
- **GitHub MCP** puede resumir fallos de Actions/PR al habilitarlo; revisar los permisos de repositorio y limitarlo a lectura para diagnóstico.
- MCP es opcional. Los tests Playwright/Jest/k6 son reproducibles en CLI/CI sin agente.

Ejemplo aislado para configurar Playwright MCP en un cliente compatible (pinnear versión revisada en vez de dejar `latest` en configuración persistente):

```json
{
  "mcpServers": {
    "playwright": {
      "command": "npx",
      "args": ["@playwright/mcp@latest", "--isolated"]
    }
  }
}
```

### 8.3 Auto-healing responsable

```text
1. Ejecutar el test fallido y guardar trace/log saneados.
2. Entregar al agente el diff del módulo, RF afectado, test y mensaje exacto.
3. Pedir diagnóstico y propuesta; el agente no debe cambiar asserts para “hacerlo pasar” sin actualizar el criterio de aceptación.
4. Ejecutar unit → integration → system; revisar diff y cobertura humana.
5. Mantener aprobación humana para cambios de seguridad, roles, hashes, tokens o contrato.
```

No hay un comando universal de autoreparación segura; el script de CI y la regla Cursor acotan el contexto sin permitir que un agente modifique secretos o ignore fallos.

## 9. Quality gates CI/CD

El workflow `/.github/workflows/identity-quality-gates.yml` ejecuta, en orden, cobertura unitaria, integración en MySQL Testcontainers, migración en MySQL de servicio y system/API E2E. El job UAT se activa manualmente tras el sistema, usa un environment con revisores requeridos y exige enlace de evidencia del PO. El UAT manual no debe fingirse como aprobado por un test técnico.

Umbral aplicado: ≥80% en branches, funciones, líneas y statements para `PasswordService`; ≥80% branches y ≥85% funciones/líneas/statements para `TokenService`. No se promete 80% global para los marcadores vacíos del resto del monolito.

## 10. Trazabilidad RF → pruebas

| ID     | Funcionalidad                            | Nivel                | Tipo              | Resultado esperado                               | Comando                                       |
| ------ | ---------------------------------------- | -------------------- | ----------------- | ------------------------------------------------ | --------------------------------------------- |
| QA-001 | Scrypt/verificación (`PasswordService`)  | Unit                 | Positivo          | Contraseña correcta verifica; salts distintos    | `pnpm --filter @barbers/api test:unit`        |
| QA-002 | Rechazo de hash manipulado               | Unit                 | Negativo/borde    | `verify` devuelve `false`, no arroja ni acepta   | `pnpm --filter @barbers/api test:unit`        |
| QA-003 | Firma HS256 (`TokenService`)             | Unit                 | Positivo/negativo | Claims conservados; token alterado devuelve 401  | `pnpm --filter @barbers/api test:unit`        |
| QA-004 | Crear usuarios autorizados (RF-001)      | Integration          | Positivo          | Usuario persistido sin exponer hash              | `pnpm --filter @barbers/api test:integration` |
| QA-005 | Correo duplicado (RF-001)                | Integration          | Negativo/borde    | Conflicto, no duplica registro                   | `pnpm --filter @barbers/api test:integration` |
| QA-006 | Login válido (RF-002)                    | Integration + System | Positivo          | Token Bearer de la cuenta activa                 | `pnpm --filter @barbers/api test:system`      |
| QA-007 | Credenciales inválidas (RF-002)          | Integration + System | Negativo          | 401 con texto genérico                           | `pnpm --filter @barbers/api test:system`      |
| QA-008 | Logout revoca sesión (RF-003)            | Integration + System | Positivo/negativo | Logout 204 y token reutilizado 401               | `pnpm --filter @barbers/api test:system`      |
| QA-009 | Permiso por rol (RF-004)                 | System + UAT         | Negativo          | Barbero obtiene 403 al crear usuario             | `pnpm --filter @barbers/api test:system`      |
| QA-010 | Actualización del perfil propio (RF-005) | System + UAT         | Positivo          | Nombre/correo/teléfono actualizados; rol intacto | checklist UAT                                 |
| QA-011 | Concurrencia/latencia login y perfil     | System performance   | Borde/carga       | Error <1%, p95 <500 ms en 5 VUs/30s local        | `k6 run e2e/load/identity-login.js`           |

## Evaluación del módulo

| Dimensión                     | Evaluación actual | Motivo                                                                                                                                  |
| ----------------------------- | ----------------: | --------------------------------------------------------------------------------------------------------------------------------------- |
| Testabilidad                  |              8/10 | Servicios inyectables; bootstrap es efecto de ciclo de vida que requiere desactivar en tests.                                           |
| Cobertura unitaria alcanzable |              8/10 | Primitivas de password/token aislables; el resto se verifica con DB y Nest.                                                             |
| Aislamiento                   |              8/10 | Testcontainers separa integración; E2E local requiere cuentas demo en la BD local.                                                      |
| Preparación CI/CD             |              7/10 | Workflow propuesto ejecuta gates; Docker y environment reviewers deben habilitarse en GitHub.                                           |
| Resiliencia/edge cases        |              7/10 | Hash corrupto, token manipulado, sesión revocada, roles y credenciales cubiertos; falta rate limiting, bloqueo y cambios de contraseña. |

**Quality readiness:** Unit ✅ listo; Integration ✅ probado con esquema aislado de XAMPP o Docker/Testcontainers; System/API ✅ listo, sin UI; UAT ⚠ checklist de PO manual requerido.
