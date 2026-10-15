# UAT: usuarios y seguridad

Ejecutar contra un entorno no productivo con cuentas demo. El Product Owner registra evidencia y marca cada punto **Aprobado / Rechazado**.

| ID      | Acción del usuario                           | Criterio de aceptación                                                                                        | Evidencia                               |
| ------- | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| UAT-001 | Iniciar sesión con credenciales válidas      | Respuesta aceptada, perfil y rol correctos; nunca aparece el hash de contraseña.                              | Captura de pantalla o respuesta saneada |
| UAT-002 | Iniciar sesión con contraseña incorrecta     | Respuesta 401 con mensaje genérico, sin confirmar si el correo está registrado.                               | Respuesta HTTP                          |
| UAT-003 | Intentar crear una cuenta como barbero       | Respuesta 403 y cuenta no creada.                                                                             | Respuesta HTTP / revisión de usuarios   |
| UAT-004 | Crear una cuenta como administrador          | Cuenta aparece activa con el rol elegido; la contraseña no se puede recuperar de la respuesta ni de la tabla. | Perfil creado / respuesta saneada       |
| UAT-005 | Actualizar nombre, correo o teléfono propios | Los datos actualizados se muestran; el rol sigue igual.                                                       | Perfil antes/después                    |
| UAT-006 | Cerrar sesión y reutilizar el token          | Cierre 204; una ruta protegida responde 401 inmediatamente.                                                   | Respuestas HTTP                         |

**Aprobación:** todos los puntos obligatorios aprobados, sin defectos críticos/altos abiertos. Registrar versión, ambiente, fecha, aprobador y vínculo a evidencia antes de liberar.
