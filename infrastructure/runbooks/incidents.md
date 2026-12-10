# Runbook: Incidentes

## Severidad

| Nivel | Descripción                                     | Respuesta        |
| ----- | ----------------------------------------------- | ---------------- |
| S1    | Sistema caído o imposible agendar/vender        | Inmediata        |
| S2    | Degradación parcial (p. ej. reportes lentos)    | 2 horas          |
| S3    | Bug sin workaround, no bloquea operación diaria | 24 horas         |
| S4    | Cosmético / mejora                              | Siguiente sprint |

## Checklist de respuesta

1. **Confirmar**: reproducir y definir alcance (¿afecta api, web, mysql?).
2. **Contener**: rollback del último despliegue o feature flag.
3. **Diagnosticar**: logs de containers (`docker compose logs api`), métricas, DB.
4. **Resolver**: fix en rama, CI verde, despliegue.
5. **Post-mortem**: documentar causa raíz y acciones correctivas sin culpas.

## Comandos útiles

```bash
docker compose -f infrastructure/docker/docker-compose.yml ps
docker compose -f infrastructure/docker/docker-compose.yml logs -f api
docker exec barbers-mysql mysqladmin ping -u root -p
```

## Contactos

- Responsable de guardia: _pendiente_
- Proveedor cloud/hosting: _pendiente_
