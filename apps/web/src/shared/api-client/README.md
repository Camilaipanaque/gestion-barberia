# api-client (generado)

Cliente HTTP tipado del frontend. **No editar a mano**: se genera desde el contrato
OpenAPI del backend (`docs/openapi.yaml`).

Comando previsto (pendiente de configurar):

```bash
# desde la raíz del monorepo
pnpm --filter @barbers/web api-client:generate
```

Generador sugerido: `openapi-typescript` + `openapi-fetch` (o `orval` si se prefiere
generar React Query hooks).
