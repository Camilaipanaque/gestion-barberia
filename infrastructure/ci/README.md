# CI

GitHub Actions solo lee workflows desde `.github/workflows`, por eso los pipelines
reales viven ahí:

- `.github/workflows/ci.yml` — lint, formato, build, test y E2E en cada PR/push a `main`.

Este directorio (`infrastructure/ci/`) reserva el lugar para material de CI que no es
un workflow: variables por entorno, scripts auxiliares o workflows adicionales
(release, despliegue a producción) cuando se necesiten.
