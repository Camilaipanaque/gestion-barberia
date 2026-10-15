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

| Módulo         | Es responsable de                                          | Operaciones típicas                                                           |
| -------------- | ---------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `agenda`       | Servicios, profesionales, horarios, disponibilidad y citas | Consultar disponibilidad, reservar, reagendar y cancelar                      |
| `clientes`     | Datos de contacto y perfil del cliente                     | Registrar, buscar, actualizar y consultar los historiales de citas y compras  |
| `ventas`       | Ventas, líneas, pagos, totales y anulaciones               | Abrir venta, cobrar, registrar método de pago y anular con motivo             |
| `inventario`   | Productos, existencias y movimientos                       | Registrar entrada/salida/ajuste y avisar stock mínimo                         |
| `fidelizacion` | Saldo de puntos, acumulación y canjes                      | Acreditar puntos y autorizar canje con reglas explícitas                      |
| `reportes`     | Lecturas agregadas para gestión                            | Ventas por período, ocupación y ticket promedio; no escribe ni modifica datos |
| `identidad`    | Usuarios, autenticación, roles y auditoría                 | Iniciar sesión, validar permisos y registrar acciones sensibles               |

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
6. Añadir fidelización sobre ventas confirmadas y reglas de reversión ante anulaciones.
7. Construir reportes de solo lectura sobre datos ya estabilizados.
8. Completar las funcionalidades web por flujos verticales y cubrir los recorridos críticos con Playwright.

Este orden es una guía de dependencias, no una obligación para desarrollar toda una capa antes de mostrar funcionalidad. Es preferible entregar un flujo vertical pequeño y verificable por módulo.

## 9. Estado actual del repositorio

Las carpetas y varios contratos iniciales ya están creados, pero varios archivos son marcadores (`.gitkeep` o `export {}`). La estructura documentada es el destino de organización; no implica que los módulos, la generación de cliente, las migraciones o todos los scripts estén implementados todavía. Para conocer decisiones confirmadas, consultar los ADR; para alcance y requisitos, consultar [SRS/SAD](srs-sad.md).
