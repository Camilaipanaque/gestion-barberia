# Runbook: Restore

## Objetivo

Restaurar la base de datos MySQL desde un backup tras una incidencia o pérdida de datos.

## Pre-requisitos

- Archivo `.sql` de backup accesible desde el host.
- Contenedor `barbers-mysql` levantado (o levantarlo con `docker compose`).

## Procedimiento

1. **Detener la API** para evitar escrituras durante el restore:

   ```bash
   docker stop barbers-api
   ```

2. **Restaurar**:

   ```bash
   docker exec -i barbers-mysql sh -c \
     'mysql -u "$MYSQL_USER" -p"$MYSQL_PASSWORD" "$MYSQL_DATABASE"' \
     < backup_AAAA-MM-DD.sql
   ```

3. **Verificar** conteo de tablas y datos críticos (citas, ventas).

4. **Reanudar** la API:

   ```bash
   docker start barbers-api
   ```

5. **Ejecutar migraciones pendientes** si el backup es de una versión anterior:
   `pnpm --filter @barbers/api migration:run`.

## Nota

En una base con datos sensibles, encryptar los backups y restringir el acceso al archivo.
