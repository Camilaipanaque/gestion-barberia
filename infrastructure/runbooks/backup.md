# Runbook: Backup

## Objetivo

Generar una copia de seguridad de la base de datos MySQL (`barbers_camila`).

## Frecuencia

- Automática: diaria (cuando se configure el cron/worker).
- Manual: antes de migraciones riesgosas o despliegues mayores.

## Procedimiento manual

```bash
docker exec barbers-mysql sh -c \
  'mysqldump -u "$MYSQL_USER" -p"$MYSQL_PASSWORD" "$MYSQL_DATABASE"' \
  > backup_$(date +%Y%m%d_%H%M).sql
```

## Verificación

1. Comprobar que el archivo tiene tamaño razonable (> 0 y sin errores al final).
2. Validar restore en un entorno de pruebas (ver `restore.md`).

## Almacenamiento

- Directorio remoto / bucket: _pendiente de definir_.
- Retención sugerida: 30 días diarias + 12 mensuales.
