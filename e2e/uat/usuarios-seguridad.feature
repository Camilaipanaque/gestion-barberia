Feature: Cuentas y acceso seguro del equipo
  Como administradora de la barbería
  Quiero controlar las cuentas, los permisos y mi perfil
  Para proteger los datos y habilitar al personal autorizado

  Scenario: La administradora inicia sesión con credenciales válidas
    Given que existe la cuenta "admin.demo@barbers.local" con rol "admin"
    When inicia sesión con la contraseña válida
    Then recibe un token Bearer activo
    And puede consultar su perfil

  Scenario: El personal no puede crear cuentas
    Given que inicié sesión como "barbero.demo@barbers.local" con rol "barbero"
    When intento registrar una cuenta para otra persona
    Then el sistema deniega la operación con estado 403
    And no se crea una cuenta nueva

  Scenario: Cerrar sesión invalida el acceso actual
    Given que inicié sesión con credenciales válidas
    When cierro mi sesión actual
    Then el sistema confirma el cierre
    And el token deja de permitir consultar mi perfil

  Scenario: Una persona actualiza solo su perfil
    Given que inicié sesión como "barbero.demo@barbers.local"
    When actualizo mi teléfono de contacto
    Then el teléfono nuevo aparece en mi perfil
    And mi rol permanece "barbero"
