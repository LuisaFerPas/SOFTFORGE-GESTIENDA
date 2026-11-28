import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

/**
 * Evita que regrese el fallo de pantalla blanca: la ruta GET genérica de
 * Ventas devuelve una factura resumida sin `items`. El historial debe atender
 * primero GET /api/ventas/facturas/:consecutivo con detalle de sale_items.
 */
test('historial detallado tiene prioridad sobre la ruta antigua de ventas', () => {
  const app = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  const consulta = "app.use('/api/ventas/facturas', crearConsultaFacturasRoutes(db))";
  const general = "app.use('/api/ventas', crearVentasRoutes(ventaController))";
  assert.notEqual(app.indexOf(consulta), -1, 'Falta registrar la consulta detallada.');
  assert.notEqual(app.indexOf(general), -1, 'Falta registrar las rutas generales de ventas.');
  assert.ok(app.indexOf(consulta) < app.indexOf(general),
    'Las consultas de facturas deben ir ANTES que las rutas generales de Ventas.');
});
