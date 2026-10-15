# Barbers Camila — Sistema de gestión de barberia

Monorepo con Turborepo + pnpm que contiene el backend (NestJS), el frontend (React + Vite),
los tests end-to-end (Playwright), la infraestructura (Docker/CI) y la documentación.

## Stack

| Capa        | Tecnología                          |
| ----------- | ----------------------------------- |
| Monorepo    | Turborepo + pnpm workspaces         |
| Backend     | NestJS + TypeORM + MySQL            |
| Frontend    | React + Vite + TypeScript           |
| E2E         | Playwright                          |
| CI/CD       | GitHub Actions                      |
| Containers  | Docker + Docker Compose             |

## Estructura

```
barbers-camila/
├── apps/
│   ├── api/                    # Backend NestJS (clean architecture por módulo)
│   │   ├── src/
│   │   │   ├── main.ts
│   │   │   ├── app.module.ts
│   │   │   ├── shared-kernel/  # VOs y utilidades puras (dinero, rangos, result)
│   │   │   ├── modules/        # agenda, clientes, ventas, inventario,
│   │   │   │                    # fidelizacion, reportes (solo lectura), identidad
│   │   │   └── platform/       # config, logger, health, mail, pdf, clock
│   │   ├── migrations/         # migraciones TypeORM
│   │   └── test/               # unit, integration, e2e-api
│   └── web/                    # Frontend React + Vite
│       ├── src/
│       │   ├── features/       # public-booking, agenda, pos, inventory, ...
│       │   ├── shared/         # ui, hooks, api-client (generado de OpenAPI)
│       │   └── app/            # router, providers
│       └── tests/
├── e2e/                        # Playwright (flujo completo api + web)
├── infrastructure/
│   ├── docker/                 # Dockerfiles, compose local
│   ├── ci/                     # notas y material de CI (workflows reales en .github/workflows)
│   └── runbooks/               # backup, restore, incidentes
├── docs/
│   ├── adr/                    # Architecture Decision Records
│   ├── srs-sad.md              # SRS + diagramas de arquitectura
│   └── openapi.yaml            # contrato del API (fuente del api-client)
├── .editorconfig  .eslintrc  .prettierrc  commitlint.config.js
└── README.md
```

## Requisitos

- Node.js >= 20 (ver `.nvmrc`)
- pnpm 9 (`corepack enable` o `npm i -g pnpm`)
- Docker (para MySQL local)

## Comandos

```bash
pnpm install            # instala dependencias de todos los workspace
pnpm dev                # levanta api (:3000) y web (:5173) con turbo
pnpm build              # build de todos los paquetes
pnpm lint               # lint en todos los paquetes
pnpm test               # tests unitarios/integración
pnpm test:e2e           # tests Playwright
pnpm format             # formatea con Prettier
```

Base de datos local:

```bash
docker compose -f infrastructure/docker/docker-compose.yml up -d mysql
```

## Convenciones

- **Commits**: Conventional Commits (validados con commitlint + husky).
  Ejemplo: `feat(agenda): permitir reagendar cita`.
- **Módulos del API**: cada módulo sigue clean architecture:
  `domain/` (entidades, VOs, reglas, puertos), `application/` (casos de uso),
  `infrastructure/` (repositorios, mappers, entities TypeORM), `interface/` (controllers, DTOs).
  La fachada del módulo (`agenda.facade.ts`) expone el caso de uso al resto de la app.
- **reportes/** es de solo lectura: consultas SQL optimizadas, sin escritura.
- **api-client del frontend**: se genera desde `docs/openapi.yaml`; no editar a mano.

## Documentación

- [Estructura detallada del proyecto](docs/estructura-proyecto.md)
- [Módulo 1: usuarios y seguridad](docs/modulo-usuarios-seguridad.md)
- [Módulo 3: catálogo de servicios](docs/modulo-servicios.md)
- [Módulo 4: profesionales y horarios](docs/modulo-profesionales-horarios.md)
- [Módulo 5: gestión de citas](docs/modulo-citas.md)
- [Plan de pruebas del módulo de identidad](docs/testing/identidad-plan.md)
- [SRS y SAD](docs/srs-sad.md)
- [OpenAPI](docs/openapi.yaml)
- [ADR](docs/adr/README.md)
- [Runbooks](infrastructure/runbooks/)
