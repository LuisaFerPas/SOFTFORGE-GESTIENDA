import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const leer = (ruta) => readFileSync(new URL(`../src/${ruta}`, import.meta.url), 'utf8');

test('App.jsx restringe rutas administrativas solo a ADMINISTRADOR', () => {
  const appJsx = leer('App.jsx');
  const bloqueAdmin = appJsx.match(/allowedRoles=\{\['ADMINISTRADOR'\]\}[\s\S]*?<\/Route>/);
  assert.ok(bloqueAdmin, 'Debe existir un ProtectedRoute exclusivo para ADMINISTRADOR');
  assert.ok(bloqueAdmin[0].includes('path="/inventario"'), 'Inventario debe estar protegido para ADMINISTRADOR');
  assert.ok(bloqueAdmin[0].includes('path="/usuarios"'), 'Usuarios debe estar protegido para ADMINISTRADOR');
  assert.ok(bloqueAdmin[0].includes('path="/estadisticas"'), 'Estadísticas debe estar protegido para ADMINISTRADOR');
});

test('Sidebar oculta menús de Inventario, Usuarios y Estadísticas para Vendedor', () => {
  const sidebar = leer('compartido/componentes/Sidebar.jsx');
  assert.match(sidebar, /\{isAdmin\s*&&\s*\([\s\S]*?to="\/inventario"/, 'Enlace Inventario debe condicionarse a isAdmin');
  assert.match(sidebar, /\{isAdmin\s*&&\s*\([\s\S]*?to="\/usuarios"/, 'Enlace Usuarios debe condicionarse a isAdmin');
  assert.match(sidebar, /\{isAdmin\s*&&\s*<div className="nav-section-label">Reportes<\/div>\}/, 'Encabezado Reportes debe condicionarse a isAdmin');
  assert.match(sidebar, /\{isAdmin\s*&&\s*\([\s\S]*?to="\/estadisticas"/, 'Enlace Estadísticas debe condicionarse a isAdmin');
});

test('Dashboard y TarjetasKPI ocultan ganancias, costos y alertas de stock para Vendedor', () => {
  const dashboard = leer('modulos/dashboard/presentacion/DashboardPage.jsx');
  const kpi = leer('modulos/dashboard/presentacion/TarjetasKPI.jsx');
  const hook = leer('modulos/dashboard/hooks/useDashboardData.js');

  assert.match(dashboard, /useAlertasStock\(isAdmin\)/, 'Solo debe consultar alertas de stock si isAdmin es true');
  assert.match(dashboard, /\{isAdmin\s*&&\s*<PanelStockBajo/, 'PanelStockBajo solo debe renderizarse para Admin');
  assert.match(dashboard, /\{isAdmin\s*&&\s*\([\s\S]*?navigate\('\/inventario'\)/, 'Botón Agregar producto solo visible para Admin');
  assert.match(dashboard, /\{isAdmin\s*&&\s*\([\s\S]*?navigate\('\/estadisticas'\)/, 'Botón Ver reportes solo visible para Admin');

  assert.match(kpi, /\{isAdmin\s*&&\s*\([\s\S]*?Ganancia estimada/, 'Tarjeta Ganancia estimada exclusiva de Admin');
  assert.match(kpi, /\{isAdmin\s*&&\s*\([\s\S]*?Stock bajo/, 'Tarjeta Stock bajo exclusiva de Admin');

  assert.match(hook, /if\s*\(isAdmin\)\s*\{[\s\S]*?consultarResumenFinanciero\('DIA'\)/, 'Resumen financiero solo se consulta cuando isAdmin es true');
});

test('HistorialFacturasPage oculta edición y reutilización a Vendedor', () => {
  const historial = leer('modulos/ventas/presentacion/HistorialFacturasPage.jsx');
  assert.match(historial, /\{isAdmin\s*&&\s*<EditarFacturaButton/, 'EditarFacturaButton debe condicionarse a isAdmin');
  assert.match(historial, /\{isAdmin\s*&&\s*<ReutilizarVentaButton/, 'ReutilizarVentaButton debe condicionarse a isAdmin');
});

test('VentasPage verifica tipo numérico antes de evaluar stockActual', () => {
  const ventas = leer('modulos/ventas/presentacion/VentasPage.jsx');
  assert.match(ventas, /typeof producto\.stockActual === 'number' && producto\.stockActual <= 0/);
});
