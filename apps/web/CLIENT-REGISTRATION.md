# Registro web de clientes

El formulario solicita nombres, apellidos, DNI peruano de ocho dígitos, celular, correo, contraseña de al menos ocho caracteres y confirmación. Incluye controles independientes para mostrar u ocultar las contraseñas y confirmación visible de registro exitoso.

El DNI se envía como cadena y se guarda en `clients.document_number` (VARCHAR existente), con `document_type = dni`. Se conservan los ceros iniciales. El identificador único del cliente es el UUID existente en `clients.id`, relacionado mediante `users.client_id`. No se necesitan cambios de esquema ni migraciones.

Se comprueban duplicados de correo y documento, respetando los índices únicos existentes. Las colisiones simultáneas reciben también un mensaje controlado, sin revelar SQL ni documentos. No se vinculan automáticamente cuentas con clientes que ya tengan ese DNI.

La contraseña usa el servicio existente de hash scrypt con sal aleatoria. La confirmación no se persiste. No se permite usar el propio DNI como contraseña. El DNI, el hash y la confirmación no se incluyen en la respuesta pública de registro ni en el almacenamiento del navegador. La validación del DNI comprueba su formato; no consulta RENIEC.

## Verificación realizada

- 15 pruebas de backend y 15 de frontend aprobadas.
- Compilaciones de API y web aprobadas.
- Registro real local con contraseña de ocho caracteres, DNI con cero inicial, inicio de sesión automático, cierre de sesión y nuevo inicio de sesión comprobados.
- Formulario comprobado en navegador de escritorio y móvil.
- Cuenta temporal y sesiones de prueba eliminadas; no se modificaron cuentas existentes.

Con los servidores locales iniciados, abrir `http://localhost:5173` en Chrome, seleccionar **Ingresar** y después **Crea tu cuenta**. Las capturas del formulario vacío están en `artifacts/registration-1440.png` y `artifacts/registration-390.png`.
