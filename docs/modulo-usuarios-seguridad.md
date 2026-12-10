# Módulo 1: usuarios y seguridad

El módulo vive en `apps/api/src/modules/identidad`. Las cuentas no tienen registro público: un administrador crea cada cuenta y le asigna su rol. Para el primer arranque puede configurarse un administrador bootstrap.

## Requisitos cubiertos

| Código | Comportamiento implementado                                                                                                                                                                     |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| RF-001 | `POST /api/identidad/usuarios`, solo rol `admin`. Crea cuentas activas y asigna `admin`, `recepcion` o `barbero`. El correo se normaliza y es único.                                            |
| RF-002 | `POST /api/identidad/sesiones`. Contraseña validada contra hash scrypt. La respuesta entrega un token Bearer con vigencia configurable.                                                         |
| RF-003 | `POST /api/identidad/sesiones/cerrar`, autenticado. Revoca la sesión en base de datos; el token deja de servir inmediatamente.                                                                  |
| RF-004 | `AuthGuard` comprueba sesión, estado de cuenta y token. `RolesGuard` aplica permisos por rol con `@Roles(...)`. Los endpoints de perfil requieren sesión; crear cuentas requiere administrador. |
| RF-005 | `GET /api/identidad/perfil` y `PATCH /api/identidad/perfil`. El usuario modifica su nombre, correo y teléfono; no puede cambiar su rol ni otros perfiles.                                       |

## Persistencia y seguridad

- `users` conserva correo, nombre, teléfono, rol, estado y hash de contraseña. El hash se calcula con `scrypt`, salt aleatorio y comparación de tiempo constante; la contraseña original nunca se devuelve.
- `user_sessions` vincula cada token a una sesión con vencimiento y marca de revocación. El guard consulta su vigencia en cada petición autenticada, por lo que la revocación aplica enseguida.
- El JWT se firma con HS256 y contiene identificador de usuario, sesión, rol y vencimiento. Las autorizaciones usan el rol actual recuperado del usuario persistido.
- Los errores de inicio de sesión no revelan si el correo existe.
- Contraseña inicial y creación de cuentas exigen mínimo 12 caracteres. Se deben usar conexiones TLS al exponer API fuera del entorno local y proteger contra intentos automatizados en el borde de despliegue.

## Arranque inicial

1. Copiar `apps/api/.env.example` a `apps/api/.env` y configurar la conexión MySQL.
2. Reemplazar `JWT_SECRET` por un secreto aleatorio de al menos 32 caracteres. No reutilizar la clave de ejemplo.
3. Definir `BOOTSTRAP_ADMIN_EMAIL` y `BOOTSTRAP_ADMIN_PASSWORD` (mínimo 12 caracteres). El servicio crea esa cuenta como `admin` únicamente si la tabla `users` está vacía. Al crearla, retirar ambas variables del entorno.
4. Ejecutar la migración: `pnpm --filter @barbers/api migration:run`.
5. Iniciar la API. El arranque bootstrap requiere que la migración ya haya creado las tablas.

El bootstrap no cambia ninguna cuenta si ya existe un usuario. No es un mecanismo de recuperación de contraseña ni una ruta pública.

### Cuentas ficticias para desarrollo

Para poblar una base vacía con un usuario por rol, activar `SEED_DEMO_USERS=true` en el entorno local y reiniciar la API. El seed se rechaza cuando `NODE_ENV=production`, no hace nada si ya existe alguna cuenta y no se ejecuta junto al bootstrap administrativo.

| Rol           | Correo                         | Contraseña de demostración |
| ------------- | ------------------------------ | -------------------------- |
| Administrador | `admin.demo@barbers.local`     | `DemoAdmin2026!`           |
| Recepción     | `recepcion.demo@barbers.local` | `DemoRecepcion2026!`       |
| Barbero       | `barbero.demo@barbers.local`   | `DemoBarbero2026!`         |

Estas credenciales son públicas y solo sirven para desarrollo local. Mantener `SEED_DEMO_USERS=false` en cualquier entorno compartido o productivo. Para volver a generarlas después de haber creado usuarios, usar una base de datos local vacía.

## Rutas

Todas las rutas están bajo el prefijo `/api` (configurable con `API_PREFIX`). El cierre de sesión y las rutas protegidas reciben `Authorization: Bearer <accessToken>`.

| Método y ruta                     | Acceso      | Uso                                                                                                                          |
| --------------------------------- | ----------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `POST /identidad/sesiones`        | Público     | `{ "email": "admin@barbers.local", "password": "..." }`                                                                      |
| `POST /identidad/sesiones/cerrar` | Autenticado | Revoca la sesión del token actual; devuelve `204`.                                                                           |
| `POST /identidad/usuarios`        | Solo admin  | `{ "fullName": "Ana Pérez", "email": "ana@barbers.local", "password": "...", "phone": "+51999999999", "role": "recepcion" }` |
| `GET /identidad/perfil`           | Autenticado | Devuelve el perfil propio sin datos sensibles.                                                                               |
| `PATCH /identidad/perfil`         | Autenticado | Cambia al menos uno de `fullName`, `email` o `phone`.                                                                        |

La especificación de entradas y respuestas está en [`openapi.yaml`](openapi.yaml). Las cuentas actualmente se crean desde la API por un administrador o desde el bootstrap inicial; todavía no existe pantalla de administración en la web.
