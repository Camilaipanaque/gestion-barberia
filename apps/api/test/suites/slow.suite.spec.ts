// Eje de tiempo Slow: integración/E2E. External DB debe terminar en _test;
// los hooks de integración pueden borrar esa base de pruebas al finalizar.
import '../integration/identidad.integration.spec';
import '../integration/profesionales.integration.spec';
import '../e2e-api/identidad.e2e-api.spec';
import '../e2e-api/profesionales.e2e-api.spec';
