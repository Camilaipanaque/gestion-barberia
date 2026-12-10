# SRS — Requerimientos de Software (Barbers Camila)

> Documento inicial (borrador). Cubre también el SAD (Software Architecture Document).

## 1. Propósito y alcance

Sistema de gestión de barbería que cubre: reserva de citas (público y staff),
venta en mostrador (POS), inventario de productos, fidelización de clientes,
reportes de gestión e identidad/auditoría.

## 2. Actores

- **Cliente**: reserva citas desde el canal público (web).
- **Barbero/Profesional**: gestiona su agenda y atiende citas.
- **Cajista/Administrador**: vende, administra inventario y consulta reportes.
- **Sistema**: jobs de recordatorios, cálculo de puntos, auditoría.

## 3. Requisitos funcionales

### 3.1 Agenda (módulo `agenda`)

- RF-AG-01: Catálogo de servicios con duración y precio (precio representado con `Dinero`).
- RF-AG-02: Profesionales con horarios de atención por día (`RangoHorario`).
- RF-AG-03: Crear/consultar/reagendar/cancelar citas evitando solapamientos.
- RF-AG-04: Reserva pública con validación de disponibilidad en tiempo real.
- RF-AG-05: Confirmar y finalizar citas, y consultar agenda por fecha, cliente o profesional.

### 3.2 Clientes

- RF-CL-01: Ficha de cliente (contacto, historial de citas y compras).

### 3.3 Ventas (POS)

- RF-VT-01: Venta de servicios y productos con cálculo de totales e impuestos.
- RF-VT-02: Métodos de pago y anulación con motivo.

### 3.4 Inventario

- RF-IN-01: Alta de productos, stock por sucursal y movimientos (entrada/salida/ajuste).
- RF-IN-02: Alertas de stock mínimo.

### 3.5 Fidelización

- RF-FD-01: Acumulación de puntos por compra y canje por descuentos/servicios.

### 3.6 Reportes (solo lectura)

- RF-RP-01: Ventas por período, por profesional y por servicio.
- RF-RP-02: Ocupación de agenda y ticket promedio.

### 3.7 Identidad

- RF-ID-01: Autenticación JWT y roles (admin, recepción, barbero).
- RF-ID-02: Auditoría de operaciones sensibles.

## 4. Requisitos no funcionales

- RNF-01: Disponibilidad ≥ 99,5% en horario de atención.
- RNF-02: Respuesta API < 300 ms en el 95% de las peticiones (lecturas).
- RNF-03: Multi-idioma no requerido; UI en español.
- RNF-04: Backups diarios y restauración probada (ver `infrastructure/runbooks`).
- RNF-05: Cumplimiento de LGPD/protección de datos de clientes.

## 5. Arquitectura (SAD)

- **Estilo**: modular monolito con clean architecture por módulo
  (`domain` → `application` → `infrastructure`/`interface`), expuesto vía fachadas.
- **Backend**: NestJS + TypeORM sobre MySQL 8.
- **Frontend**: SPA React + Vite; cliente HTTP generado desde `openapi.yaml`.
- **Composición**: Turborepo + pnpm; despliegue con Docker Compose.

### 5.1 Decisiones clave

Ver [docs/adr/](adr/README.md). Pendientes: paginación, manejo de errores de dominio
(`Result<T,E>`), estrategia de concurrencia para citas.

## 6. Fuera de alcance (v1)

- Pasarela de pago en línea (solo pago presencial).
- App móvil nativa.
- Multi-sucursal (diseñado para una sola sucursal; extensible).
