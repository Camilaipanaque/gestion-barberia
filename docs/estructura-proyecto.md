# Estructura y organización del proyecto

Esta guía define dónde debe vivir cada parte de **Barbers Camila**, qué responsabilidad tiene y cómo se conectan las capas. El repositorio es un monorepo con pnpm y Turborepo; la API y la aplicación web se despliegan y desarrollan como paquetes separados.

## 1. Vista general

```text
gestion_barberia/
├── apps/
│   ├── api/                 # API REST NestJS y reglas de negocio
│   └── web/                 # Aplicación web React
├── e2e/                     # Flujos completos navegador/API
├── infrastructure/          # Docker, CI de referencia y runbooks
├── docs/                    # Requisitos, contratos y decisiones
├── .github/workflows/       # Automatización ejecutable de GitHub
├── package.json             # Comandos y herramientas compartidas
├── pnpm-workspace.yaml      # Paquetes que pertenecen al workspace
└── turbo.json               # Grafo y caché de tareas
```

### Responsabilidad por carpeta raíz

| Ruta                      | Contenido                                                 | Evitar aquí                                                             |
| ------------------------- | --------------------------------------------------------- | ----------------------------------------------------------------------- |
| `apps/api`                | Endpoints, casos de uso, dominio y persistencia           | Componentes de interfaz o lógica propia del navegador                   |
| `apps/web`                | Rutas, pantallas, componentes y consumo del contrato HTTP | Consultas directas a la base de datos o reglas autoritativas de negocio |
| `e2e`                     | Escenarios que recorren el sistema desplegado/local       | Tests unitarios de funciones o componentes aislados                     |
| `infrastructure/docker`   | Imágenes y composición local de servicios                 | Secretos, contraseñas reales o configuración específica de una máquina  |
| `infrastructure/runbooks` | Procedimientos operativos reproducibles                   | Documentación de uso diario de las pantallas                            |
| `docs`                    | Requisitos, arquitectura, OpenAPI y ADR                   | Código ejecutable de la aplicación                                      |
| `.github/workflows`       | Workflows que ejecuta GitHub Actions                      | Notas o procedimientos manuales extensos                                |

## 2. API: modular monolith y capas

La API es un **monolito modular** NestJS. Cada módulo de negocio es dueño de sus reglas y datos. Se permite que un módulo use otro a través de una fachada pública; no debe importar directamente sus repositorios, entidades ORM o controladores.

```text
apps/api/
├── src/
│   ├── main.ts
│   ├── app.module.ts
│   ├── shared-kernel/
│   ├── platform/
│   └── modules/
├── migrations/
└── test/
```

### 2.1 Punto de entrada y composición

- `src/main.ts`: crea la aplicación Nest, configura validación global, prefijo/versionado de API, CORS desde configuración y Swagger en el entorno apropiado. No contiene reglas de negocio.
- `src/app.module.ts`: registra configuración, persistencia, salud y módulos. Es el lugar de composición; no debe convertirse en un servicio de negocio global.
- `src/platform/config`: carga y valida variables de entorno; mantiene `.env.example` como inventario de nombres requeridos sin valores secretos.
- `src/platform/health`: comprobaciones de disponibilidad de API y base de datos.
- `src/platform/logger`: configuración y contexto de logging.
- `src/platform/clock`: reloj inyectable para que fechas y vencimientos se puedan probar.
- `src/platform/mail` y `src/platform/pdf`: adaptadores técnicos que los casos de uso solicitan mediante puertos.

### 2.2 Estructura interna de cada módulo

```text
modules/<modulo>/
├── domain/
│   ├── entities/             # Entidades y ciclos de vida
│   ├── value-objects/        # Conceptos inmutables propios del módulo
│   ├── policies/             # Reglas de dominio con nombre
│   ├── errors/               # Errores de dominio tipados
│   └── ports/                # Contratos que necesita el dominio/aplicación
├── application/
│   ├── use-cases/            # Una operación de aplicación por caso de uso
│   ├── dto/                  # Modelos internos de entrada/salida si hacen falta
│   └── services/             # Coordinación de más de una operación
├── infrastructure/
│   ├── persistence/          # Entidades TypeORM y repositorios concretos
│   ├── mappers/               # Conversión ORM <-> dominio
│   └── adapters/             # Implementaciones de puertos externos
├── interface/
│   ├── http/                 # Controllers, DTOs HTTP y presentación de errores
│   └── messaging/            # Consumidores/publicadores, si se incorporan
├── <modulo>.module.ts        # Registro de providers del módulo
└── <modulo>.facade.ts        # API pública para otros módulos
```

La dirección de dependencia es: `interface → application → domain`; `infrastructure` implementa puertos y se conecta mediante inyección de dependencias. El dominio no importa NestJS, TypeORM ni clases de HTTP. Los DTOs de `interface/http` validan y describen el protocolo; no son entidades de dominio.

### 2.3 Módulos de negocio

| Módulo         | Es responsable de                                                      | Operaciones típicas                                                                |
| -------------- | ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `agenda`       | Catálogo de servicios, profesionales, horarios, disponibilidad y citas | Administrar servicios y profesionales; definir horarios, bloqueos y disponibilidad |
| `clientes`     | Datos de contacto y perfil del cliente                                 | Registrar, buscar, actualizar y consultar los historiales de citas y compras       |
| `ventas`       | Ventas, líneas, pagos, totales y anulaciones                           | Abrir venta, cobrar, registrar método de pago y anular con motivo                  |
| `inventario`   | Productos, existencias y movimientos                                   | Registrar entrada/salida/ajuste y avisar stock mínimo                              |
| `fidelizacion` | Clientes frecuentes y promociones personalizadas                       | Detectar recurrencia por historial y registrar promociones con vigencia            |
| `reportes`     | Lecturas agregadas para gestión                                        | Citas, ventas por período, servicios realizados e inventario                       |
| `identidad`    | Usuarios, autenticación, roles y auditoría                             | Iniciar sesión, validar permisos y registrar acciones sensibles                    |

Cuando un caso de uso necesita otra capacidad, llama a su fachada o a un puerto definido; no accede a tablas ajenas. Operaciones que actualizan venta, stock y puntos deben definir explícitamente su consistencia y manejo de fallos antes de implementarse.

### 2.4 Shared kernel

`src/shared-kernel` contiene conceptos pequeños, estables y genuinamente compartidos, como `Dinero`, `RangoHorario` y `Result`. Debe mantenerse acotado: una regla exclusiva de agenda pertenece a `agenda/domain`, aunque se parezca a otra regla.

## 3. Web: organización por aplicación y funcionalidad

```text
apps/web/src/
├── app/                     # Arranque, router, providers y layout raíz
├── features/                # Pantallas y lógica agrupadas por funcionalidad
└── shared/
    ├── api-client/          # Cliente generado del contrato OpenAPI
    ├── ui/                  # Componentes visuales reutilizables y sin dominio
    └── hooks/                # Hooks realmente compartidos
```

Dentro de una funcionalidad, mantener juntos sus elementos. Por ejemplo:

```text
features/agenda/
├── pages/                    # Vistas asociadas a rutas
├── components/               # Componentes exclusivos de agenda
├── hooks/                    # Estado/consultas de agenda
├── api/                      # Adaptadores sobre api-client
├── model/                    # Tipos y transformación de datos de UI
└── *.test.tsx                # Pruebas cercanas a lo que verifican
```

Funcionalidades previstas: `public-booking`, `agenda`, `clientes`, `pos`, `inventario`, `fidelizacion`, `reportes` y `auth`. `app/` conecta las rutas y providers; no acumula componentes de todas las áreas. `shared/ui` solo recibe componentes que sirven en más de una funcionalidad. El cliente API se genera desde `docs/openapi.yaml`; los archivos generados no se editan a mano. Las pantallas gestionan presentación y estado de interacción, mientras el servidor conserva la autoridad sobre precios, permisos, disponibilidad y totales.

## 4. Contrato entre web y API

`docs/openapi.yaml` es la fuente del contrato HTTP. Al cambiar un endpoint:

1. Actualizar la especificación y revisar que describa entradas, respuestas, errores y seguridad.
2. Implementar/ajustar controller y DTOs HTTP en la API.
3. Regenerar el cliente en `apps/web/src/shared/api-client` con el comando de generación que se configure para el proyecto.
4. Ajustar los adaptadores y pantallas de la funcionalidad web.
5. Mantener ejemplos y flujos e2e alineados con el contrato.

No añadir un segundo contrato manual en la web ni exponer entidades TypeORM como respuesta HTTP. Los nombres JSON se documentan en español/convención consistente del API y se mantienen estables una vez consumidos por clientes.

## 5. Datos, migraciones y configuración

- Las migraciones versionadas viven en `apps/api/migrations`; se revisan como código y se ejecutan en orden.
- Las entidades ORM se mantienen dentro del módulo que posee los datos.
- Las modificaciones del esquema se hacen con migraciones, no dependiendo de sincronización automática en producción.
- Los ejemplos de entorno viven junto a la aplicación: `apps/api/.env.example` y `apps/web/.env.example`.
- Los secretos solo se inyectan por entorno/secret manager. Nunca se guardan en `.env`, Docker Compose versionado ni workflows.
- `infrastructure/docker/docker-compose.yml` facilita desarrollo local; producción debe usar valores y secretos gestionados por el entorno de despliegue.

## 6. Pruebas y su ubicación

| Tipo            | Ubicación                                             | Alcance                                                    |
| --------------- | ----------------------------------------------------- | ---------------------------------------------------------- |
| Unitarias API   | Junto al módulo en `src/**/*.spec.ts` y/o `test/unit` | Dominio y casos de uso con dependencias controladas        |
| Integración API | `apps/api/test/integration`                           | Adaptadores, repositorios y base de datos de prueba        |
| E2E API         | `apps/api/test/e2e-api`                               | Rutas HTTP de la API como aplicación                       |
| Componentes/web | Junto al componente o `apps/web/tests`                | Interacción y estados de interfaz                          |
| E2E producto    | `e2e`                                                 | Flujos de usuario entre navegador, API y servicios locales |

Los tests unitarios no requieren Docker. Los tests de integración/e2e deben declarar claramente sus servicios y datos de prueba, y no apuntar a datos reales.

## 7. Convenciones de código

- Carpetas y archivos en `kebab-case`; clases e interfaces en `PascalCase`; variables y funciones en `camelCase`.
- Un caso de uso representa una intención concreta: `CrearCita`, `ReagendarCita`, `RegistrarVenta`.
- Un controller traduce HTTP a una llamada de aplicación y presenta la respuesta; no decide políticas del negocio.
- Las reglas críticas tienen nombres y pruebas: evitar solapamientos, totales monetarios, stock no negativo y autorizaciones.
- Usar `Dinero` para valores monetarios y tipos explícitos para fechas/horarios; no comparar importes flotantes directamente.
- Los cambios incompatibles del contrato requieren coordinar API, web y documentación en el mismo cambio.
- Commits con Conventional Commits, según `commitlint.config.js`.

## 8. Orden recomendado para completar la base

1. Completar configuración, conexión a MySQL, migraciones y endpoint de salud.
2. Implementar identidad/roles y las piezas mínimas de auditoría requeridas para operaciones sensibles.
3. Completar catálogo de servicios, profesionales, disponibilidad y reservas en agenda.
4. Gestionar fichas de clientes y conectar sus historiales con Agenda y Ventas mediante los contratos documentados.
5. Implementar productos/inventario y después ventas/POS, definiendo su transacción de stock.
6. Identificar clientes frecuentes mediante citas finalizadas y registrar promociones dirigidas.
7. Construir reportes de solo lectura sobre citas, ventas, servicios realizados e inventario.
8. Completar las funcionalidades web por flujos verticales y cubrir los recorridos críticos con Playwright.

Este orden es una guía de dependencias, no una obligación para desarrollar toda una capa antes de mostrar funcionalidad. Es preferible entregar un flujo vertical pequeño y verificable por módulo.

## 9. Estado actual del repositorio

Identidad, Clientes, Agenda, Inventario, Ventas, Fidelización y Reportes cuentan con módulos API y migraciones correspondientes. La aplicación web usa React/Vite y conecta las pantallas implementadas con la API mediante sesión Bearer. Para decisiones confirmadas, consultar los ADR; para alcance y requisitos, consultar [SRS/SAD](srs-sad.md).

## 10. Adaptación del árbol Laravel de referencia al stack actual

El árbol `app/Http`, `Models`, `Services`, `Repositories`, `resources/views` y `routes` sirve como mapa funcional. No se copia literalmente porque este repositorio usa NestJS, TypeORM, React y Vite. Se conserva la separación de responsabilidades y cada elemento se ubica en la convención de su framework:

| Elemento del árbol de referencia       | Equivalente en este repositorio                                                                   | Criterio                                                                                                           |
| -------------------------------------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `app/Http/Controllers/*Controller.php` | `apps/api/src/modules/<modulo>/interface/http/*.controller.ts`                                    | Cada controller Nest define su prefijo con `@Controller()` y sus operaciones con decoradores HTTP.                 |
| `app/Http/Requests/*Request.php`       | `apps/api/src/modules/<modulo>/interface/http/dto/*.dto.ts`                                       | DTOs con `class-validator`; `ValidationPipe` rechaza propiedades no declaradas.                                    |
| `app/Http/Middleware/CheckRole.php`    | `modules/identidad/interface/http/auth.guard.ts`, `roles.guard.ts` y `@Roles()`                   | Guards autentican la sesión y autorizan roles por ruta.                                                            |
| `app/Models/*.php`                     | `domain/` para conceptos/reglas y `infrastructure/persistence/*.entity.ts` para TypeORM           | La entidad de persistencia no reemplaza al modelo de dominio cuando existan reglas propias.                        |
| `app/Services/*.php`                   | `apps/api/src/modules/<modulo>/application/*.service.ts`                                          | Coordina casos de uso. Las reglas específicas pertenecen a `domain/`.                                              |
| `app/Repositories/*Repository.php`     | `infrastructure/persistence/`                                                                     | Ubicar aquí adaptadores y repositorios del módulo dueño de los datos; no compartir repositorios ORM entre módulos. |
| `app/Policies/*Policy.php`             | `domain/policies/` para reglas de negocio; guards y policies de aplicación para autorización HTTP | Una regla de negocio no debe depender del transporte HTTP.                                                         |
| `bootstrap/app.php`                    | `apps/api/src/main.ts` y `apps/api/src/app.module.ts`                                             | `main.ts` configura el servidor; `AppModule` ensambla dependencias y módulos.                                      |
| `config/*.php`                         | `apps/api/src/platform/config/` y variables documentadas en `.env.example`                        | No versionar `.env` ni credenciales locales.                                                                       |
| `database/migrations/*.php`            | `apps/api/migrations/*.ts`                                                                        | Cambios de esquema versionados con TypeORM; `synchronize` permanece desactivado.                                   |
| `database/seeders` y `factories`       | Seeds de desarrollo controlados por configuración y fixtures/factories bajo `apps/api/test/`      | Datos ficticios optativos; nunca deben insertarse automáticamente en producción.                                   |
| `resources/views/**/*.blade.php`       | `apps/web/src/features/<funcionalidad>/pages/*.tsx` y componentes React                           | La web se organiza por funcionalidad; no se crea una capa Blade paralela.                                          |
| `resources/css`, `resources/js`        | CSS/TS de `apps/web/src/features/` y recursos compartidos de `apps/web/src/shared/`               | Mantener juntos presentación, interacción y consumo de API de cada funcionalidad.                                  |
| `public/images/*`                      | `apps/web/public/`                                                                                | Recursos estáticos públicos servidos por Vite.                                                                     |
| `routes/api.php` y `routes/web.php`    | Decoradores de `*.controller.ts` en el API y router React en `apps/web/src/app/`                  | Las rutas API y de navegación pertenecen a sus aplicaciones respectivas.                                           |
| `tests/Unit`                           | `*.spec.ts` junto al módulo o `apps/api/test/unit/`                                               | Prueba aislada de reglas y casos de uso.                                                                           |
| `tests/Feature`                        | `apps/api/test/integration/` y `apps/api/test/e2e-api/`                                           | Integra persistencia, guards, validación y rutas HTTP.                                                             |
| `docs/*`                               | `docs/`                                                                                           | Requisitos, arquitectura, contrato OpenAPI, guías y decisiones.                                                    |

### Estructura concreta del monorepo

```text
gestion_barberia/
├── apps/
│   ├── api/
│   │   ├── src/
│   │   │   ├── main.ts                 # Bootstrap HTTP equivalente a bootstrap/app.php
│   │   │   ├── app.module.ts           # Composición del backend
│   │   │   ├── modules/
│   │   │   │   ├── identidad/          # Login, usuarios, sesión y autorización
│   │   │   │   │   ├── application/    # Servicios/casos de uso
│   │   │   │   │   ├── domain/         # Roles y reglas de identidad
│   │   │   │   │   ├── infrastructure/persistence/ # UserEntity y SessionEntity
│   │   │   │   │   └── interface/http/ # Controller, guards y DTOs
│   │   │   │   ├── clientes/           # RF-006 a RF-010
│   │   │   │   │   ├── application/    # ClientesService
│   │   │   │   │   ├── domain/         # Tipos de documento
│   │   │   │   │   ├── infrastructure/persistence/ # ClienteEntity
│   │   │   │   │   └── interface/http/ # ClientesController y DTOs
│   │   │   │   ├── agenda/             # Espacio del módulo de citas
│   │   │   │   ├── ventas/             # Espacio del módulo POS e historial de compras
│   │   │   │   ├── inventario/
│   │   │   │   ├── fidelizacion/
│   │   │   │   └── reportes/
│   │   │   ├── platform/               # Configuración e infraestructura técnica
│   │   │   └── shared-kernel/          # Value objects y contratos compartidos
│   │   ├── migrations/                 # Equivalente a database/migrations
│   │   └── test/                       # Unit, integration y E2E API
│   └── web/
│       └── src/
│           ├── app/                    # Router y composición de interfaz
│           ├── features/               # auth, clientes, agenda, pos, etc.
│           └── shared/                 # API client, UI y hooks compartidos
├── e2e/                                # Flujos completos de navegador
├── infrastructure/                     # Docker, CI y runbooks
└── docs/                               # Documentación funcional y técnica
```

### Regla para incorporar los siguientes módulos

Cada área nueva debe permanecer vertical y autónoma: por ejemplo, agenda lleva sus controllers, DTOs, casos de uso, entidades/migraciones y vistas React en `modules/agenda` y `features/agenda`. Las rutas de cita y profesional no se agregan a un controller global. Ventas define sus propias entidades y enlaza el historial del cliente con el contrato descrito en [Módulo 2](modulo-clientes.md). En el stack actual, la separación por módulo reemplaza la agrupación global de Laravel por `Controllers/`, `Models/` y `Services/` sin perder esas responsabilidades.
