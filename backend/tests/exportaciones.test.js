/**
 * GES-513: pruebas de exportación de ventas, inventario y apartados a Excel/CSV.
 * Cada prueba crea su propia base en memoria para no compartir estado.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';

process.env.JWT_SECRET ||= 'pruebas-exportaciones-gestienda-no-usar-en-produccion';
const { default: express } = await import('express');
const { default: jwt } = await import('jsonwebtoken');
const { default: ExcelJS } = await import('exceljs');
const { EstadisticasService } = await import('../src/modulos/reportes/servicios/EstadisticasService.js');
const { ExportacionService } = await import('../src/modulos/reportes/servicios/ExportacionService.js');
const { ExportacionController } = await import('../src/modulos/reportes/presentacion/ExportacionController.js');
const { crearExportacionRoutes } = await import('../src/modulos/reportes/presentacion/exportacionRoutes.js');

function crearBase() {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE users (id INTEGER PRIMARY KEY, username TEXT, role TEXT, status TEXT);
    INSERT INTO users VALUES (1,'admin1','ADMINISTRADOR','ACTIVO'), (2,'vendedor1','VENDEDOR','ACTIVO');

    CREATE TABLE products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      codigo_interno TEXT UNIQUE NOT NULL,
      codigo_barras TEXT,
      nombre TEXT NOT NULL,
      categoria TEXT NOT NULL,
      subcategoria TEXT,
      marca TEXT,
      costo_compra REAL NOT NULL DEFAULT 0,
      precio_venta_unitario REAL NOT NULL DEFAULT 0,
      precio_venta_mayor REAL DEFAULT 0,
      iva_porcentaje REAL DEFAULT 0,
      stock_actual INTEGER NOT NULL DEFAULT 0,
      stock_minimo_alerta INTEGER DEFAULT 10,
      activo INTEGER NOT NULL DEFAULT 1
    );
    INSERT INTO products (codigo_interno, codigo_barras, nombre, categoria, subcategoria, marca, costo_compra, precio_venta_unitario, stock_actual, stock_minimo_alerta, activo)
    VALUES
      ('P-001','770001','Coca Cola 1.5L','Bebidas','Gaseosas','Coca-Cola',3000,5000,10,5,1),
      ('P-002','=1+1','=2+2','Cacharro',NULL,'Ñandú',1000,2000,2,3,1),
      ('P-003','770003','Producto inactivo','Cacharro',NULL,'X',1000,2000,50,5,0);

    CREATE TABLE sales (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      usuario_id INTEGER NOT NULL,
      total REAL NOT NULL,
      medio_pago TEXT NOT NULL,
      monto_efectivo REAL NOT NULL DEFAULT 0,
      monto_nequi REAL NOT NULL DEFAULT 0,
      monto_otro REAL NOT NULL DEFAULT 0,
      cambio REAL NOT NULL DEFAULT 0,
      estado TEXT NOT NULL DEFAULT 'COMPLETADA',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    INSERT INTO sales (usuario_id,total,medio_pago,created_at) VALUES
      (1,10000,'EFECTIVO',datetime('now')),
      (2,2000,'NEQUI',datetime('now'));

    CREATE TABLE sale_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      venta_id INTEGER NOT NULL,
      producto_id INTEGER NOT NULL,
      cantidad INTEGER NOT NULL,
      precio_unitario REAL NOT NULL,
      subtotal REAL NOT NULL
    );
    INSERT INTO sale_items (venta_id,producto_id,cantidad,precio_unitario,subtotal) VALUES
      (1,1,2,5000,10000),
      (2,2,1,2000,2000);

    CREATE TABLE facturas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      venta_id INTEGER NOT NULL,
      consecutivo TEXT NOT NULL UNIQUE,
      nombre_cliente TEXT NOT NULL DEFAULT 'Consumidor Final',
      fecha_emision DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      estado TEXT NOT NULL DEFAULT 'EMITIDA',
      reemplaza_a TEXT
    );
    CREATE UNIQUE INDEX idx_facturas_venta_emitida
      ON facturas(venta_id) WHERE estado = 'EMITIDA';
    INSERT INTO facturas (venta_id,consecutivo,nombre_cliente) VALUES
      (1,'F-0001','Cliente Ñandú');

    CREATE TABLE apartados (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      codigo TEXT UNIQUE NOT NULL,
      cliente_nombre TEXT NOT NULL,
      cliente_telefono TEXT,
      usuario_id INTEGER NOT NULL,
      total_productos REAL NOT NULL,
      abono_inicial REAL NOT NULL,
      saldo_pendiente REAL NOT NULL,
      fecha_creacion DATETIME DEFAULT CURRENT_TIMESTAMP,
      fecha_limite TEXT,
      estado TEXT NOT NULL DEFAULT 'ACTIVO'
    );
    INSERT INTO apartados (codigo,cliente_nombre,cliente_telefono,usuario_id,total_productos,abono_inicial,saldo_pendiente,fecha_limite,estado)
    VALUES
      ('AP-0001','Juan Ñáñez','3001234567',1,10000,3000,7000,'2026-12-31','ACTIVO'),
      ('AP-0002','Cliente Completo','3000000000',1,5000,5000,0,'2026-12-31','COMPLETADO'),
      ('AP-0003','Cliente Cancelado','3000000001',1,5000,1000,4000,'2026-12-31','CANCELADO');

    CREATE TABLE apartado_productos (id INTEGER PRIMARY KEY, apartado_id INTEGER, producto_id INTEGER, cantidad INTEGER, precio_unitario REAL, subtotal REAL);
    CREATE TABLE apartado_abonos (id INTEGER PRIMARY KEY, apartado_id INTEGER, usuario_id INTEGER, monto REAL, medio_pago TEXT, saldo_restante REAL, created_at DATETIME DEFAULT CURRENT_TIMESTAMP);
  `);
  return db;
}

async function crearEscenario() {
  const db = crearBase();
  const estadisticasService = new EstadisticasService(db);
  const exportacionService = new ExportacionService(db, estadisticasService);
  const app = express();
  app.use('/api/exportaciones', crearExportacionRoutes(new ExportacionController(exportacionService)));

  const server = await new Promise(resolve => {
    const referencia = app.listen(0, '127.0.0.1', () => resolve(referencia));
  });

  return {
    db,
    estadisticasService,
    url: `http://127.0.0.1:${server.address().port}/api/exportaciones`,
    close: async () => {
      await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
      db.close();
    }
  };
}

function token(role) {
  return role ? jwt.sign({ id: role === 'ADMINISTRADOR' ? 1 : 2, username: role === 'ADMINISTRADOR' ? 'admin1' : 'vendedor1', role }, process.env.JWT_SECRET) : null;
}

async function pedir(escenario, ruta, role) {
  const cabeceras = role ? { Authorization: `Bearer ${token(role)}` } : {};
  const response = await fetch(`${escenario.url}${ruta}`, { headers: cabeceras });
  return {
    status: response.status,
    headers: response.headers,
    buffer: Buffer.from(await response.arrayBuffer())
  };
}

function leerResumen(libro) {
  const resumen = libro.getWorksheet('Resumen');
  const valores = new Map();
  resumen.eachRow((fila, numero) => {
    if (numero === 1) return;
    const concepto = fila.getCell(1).value;
    if (concepto) valores.set(String(concepto), fila.getCell(2).value);
  });
  return valores;
}

test('GES-513: sin token responde 401', async () => {
  const escenario = await crearEscenario();
  try {
    const r = await pedir(escenario, '/ventas?periodo=MES&formato=csv');
    assert.equal(r.status, 401);
  } finally { await escenario.close(); }
});

test('GES-513: VENDEDOR no puede descargar (403)', async () => {
  const escenario = await crearEscenario();
  try {
    for (const ruta of ['/ventas?periodo=MES&formato=csv', '/inventario?formato=csv', '/apartados?formato=csv']) {
      const r = await pedir(escenario, ruta, 'VENDEDOR');
      assert.equal(r.status, 403, ruta);
    }
  } finally { await escenario.close(); }
});

test('GES-513: ADMINISTRADOR descarga ventas en Excel con tipo correcto', async () => {
  const escenario = await crearEscenario();
  try {
    const r = await pedir(escenario, '/ventas?periodo=MES&formato=xlsx', 'ADMINISTRADOR');
    assert.equal(r.status, 200);
    assert.match(r.headers.get('content-type'), /spreadsheetml\.sheet/);
    assert.match(r.headers.get('content-disposition'), /attachment; filename="ventas_MES_\d{4}-\d{2}-\d{2}\.xlsx"/);
    assert.equal(r.buffer.subarray(0, 2).toString('latin1'), 'PK');
  } finally { await escenario.close(); }
});

test('GES-513: CSV conserva BOM, tildes y neutraliza fórmulas', async () => {
  const escenario = await crearEscenario();
  try {
    const r = await pedir(escenario, '/ventas?periodo=MES&formato=csv', 'ADMINISTRADOR');
    assert.equal(r.status, 200);
    assert.match(r.headers.get('content-type'), /text\/csv/);
    assert.deepEqual([...r.buffer.subarray(0, 3)], [0xEF, 0xBB, 0xBF]);

    const texto = r.buffer.toString('utf8').replace(/^\uFEFF/, '');
    assert.match(texto, /"Categoría"/);
    assert.match(texto, /Cliente Ñandú/);
    assert.match(texto, /"'=2\+2"/);
    assert.ok(!texto.includes('TOTAL VENDIDO'));
  } finally { await escenario.close(); }
});

test('GES-513: inventario incluye costo_compra y excluye inactivos', async () => {
  const escenario = await crearEscenario();
  try {
    const r = await pedir(escenario, '/inventario?formato=csv', 'ADMINISTRADOR');
    const texto = r.buffer.toString('utf8').replace(/^\uFEFF/, '');
    assert.match(texto, /"Costo de compra"/);
    assert.match(texto, /"P-001"/);
    assert.ok(!texto.includes('P-003'), 'No debe exportar productos inactivos');
    assert.match(texto, /"'=1\+1"/);
    assert.ok(!texto.includes('TOTAL PRODUCTOS'));

    const rx = await pedir(escenario, '/inventario?formato=xlsx', 'ADMINISTRADOR');
    const libro = new ExcelJS.Workbook();
    await libro.xlsx.load(rx.buffer);
    const datos = libro.getWorksheet('Inventario');
    assert.ok(!datos.getColumn(1).values.includes('TOTAL PRODUCTOS'));
    assert.equal(Number(leerResumen(libro).get('TOTAL PRODUCTOS')), 2);
  } finally { await escenario.close(); }
});

test('GES-513: apartados exporta solo ACTIVOS y calcula el abonado', async () => {
  const escenario = await crearEscenario();
  try {
    const r = await pedir(escenario, '/apartados?formato=csv', 'ADMINISTRADOR');
    const texto = r.buffer.toString('utf8').replace(/^\uFEFF/, '');
    assert.match(texto, /"AP-0001"/);
    assert.ok(!texto.includes('AP-0002'));
    assert.ok(!texto.includes('AP-0003'));
    assert.match(texto, /"AP-0001";"Juan Ñáñez";"3001234567";10000,00;3000,00;7000,00/);
    assert.ok(!texto.includes('TOTAL APARTADOS ACTIVOS'));

    const rx = await pedir(escenario, '/apartados?formato=xlsx', 'ADMINISTRADOR');
    const libro = new ExcelJS.Workbook();
    await libro.xlsx.load(rx.buffer);
    const datos = libro.getWorksheet('Apartados activos');
    assert.ok(!datos.getColumn(1).values.includes('TOTAL APARTADOS ACTIVOS'));
    assert.equal(Number(leerResumen(libro).get('SALDO PENDIENTE')), 7000);
  } finally { await escenario.close(); }
});

test('GES-513: período sin ventas devuelve solo los encabezados', async () => {
  const escenario = await crearEscenario();
  try {
    escenario.db.exec('DELETE FROM sale_items; DELETE FROM sales; DELETE FROM facturas;');
    const r = await pedir(escenario, '/ventas?periodo=MES&formato=csv', 'ADMINISTRADOR');
    const texto = r.buffer.toString('utf8').replace(/^\uFEFF/, '').trim();
    const lineas = texto.split(/\r\n/).filter(Boolean);
    assert.equal(lineas.length, 1);
    assert.match(lineas[0], /^"Consecutivo";/);
    assert.ok(!texto.includes('TOTAL VENDIDO'));
  } finally { await escenario.close(); }
});

test('GES-513: período inválido responde 400 con mensaje claro', async () => {
  const escenario = await crearEscenario();
  try {
    const r = await pedir(escenario, '/ventas?periodo=AYER&formato=csv', 'ADMINISTRADOR');
    assert.equal(r.status, 400);
    const cuerpo = JSON.parse(r.buffer.toString('utf8'));
    assert.equal(cuerpo.success, false);
    assert.match(cuerpo.message, /DIA, SEMANA, MES o AÑO/);
  } finally { await escenario.close(); }
});

test('GES-513: los totales del archivo coinciden con Estadísticas', async () => {
  const escenario = await crearEscenario();
  try {
    const esperado = await escenario.estadisticasService.consultarVentasPorPeriodo('MES');
    const r = await pedir(escenario, '/ventas?periodo=MES&formato=xlsx', 'ADMINISTRADOR');
    const libro = new ExcelJS.Workbook();
    await libro.xlsx.load(r.buffer);
    const valores = leerResumen(libro);
    assert.equal(Number(valores.get('Total vendido')), esperado.totalVentas);
    assert.equal(Number(valores.get('Transacciones')), esperado.numeroTransacciones);
  } finally { await escenario.close(); }
});

test('GES-513: el .xlsx se puede releer y trae hoja Resumen', async () => {
  const escenario = await crearEscenario();
  try {
    const r = await pedir(escenario, '/ventas?periodo=MES&formato=xlsx', 'ADMINISTRADOR');
    const libro = new ExcelJS.Workbook();
    await libro.xlsx.load(r.buffer);

    const ventas = libro.getWorksheet('Ventas');
    assert.ok(ventas, 'Falta la hoja Ventas');
    assert.equal(ventas.getRow(1).getCell(1).value, 'Consecutivo');
    assert.equal(ventas.getRow(1).getCell(6).value, 'Categoría');
    assert.ok(ventas.rowCount >= 3);
    assert.ok(!ventas.getColumn(1).values.includes('TOTAL VENDIDO'), 'La hoja de datos no debe tener totales');

    const resumen = libro.getWorksheet('Resumen');
    assert.ok(resumen, 'Falta la hoja Resumen');
    const conceptos = resumen.getColumn(1).values.filter(Boolean);
    assert.ok(conceptos.includes('Total vendido'));
  } finally { await escenario.close(); }
});

test('GES-513: una factura editada (ANULADA + EMITIDA) no duplica filas', async () => {
  const escenario = await crearEscenario();
  try {
    escenario.db.exec(`
      UPDATE facturas SET estado = 'ANULADA' WHERE consecutivo = 'F-0001';
      INSERT INTO facturas (venta_id, consecutivo, nombre_cliente, estado, reemplaza_a)
      VALUES (1, 'F-0002', 'Cliente Ñandú', 'EMITIDA', 'F-0001');
    `);

    const r = await pedir(escenario, '/ventas?periodo=MES&formato=csv', 'ADMINISTRADOR');
    const texto = r.buffer.toString('utf8').replace(/^\uFEFF/, '');
    assert.equal((texto.match(/"F-0002"/g) || []).length, 1);
    assert.ok(!texto.includes('"F-0001"'), 'No debe exportar la factura anulada');
  } finally { await escenario.close(); }
});

test('GES-513: una venta anulada no aparece en filas ni en medios de pago', async () => {
  const escenario = await crearEscenario();
  try {
    escenario.db.exec("UPDATE sales SET estado = 'ANULADA' WHERE id = 2");

    const r = await pedir(escenario, '/ventas?periodo=MES&formato=csv', 'ADMINISTRADOR');
    const texto = r.buffer.toString('utf8').replace(/^\uFEFF/, '');
    assert.ok(!texto.includes("'=2+2"), 'No debe exportar el producto de la venta anulada');
    assert.ok(!texto.includes('"NEQUI"'), 'No debe exportar el medio de pago de la venta anulada');
    assert.match(texto, /"F-0001"/);
  } finally { await escenario.close(); }
});

test('GES-513: los totales coinciden con Estadísticas aunque haya anuladas', async () => {
  const escenario = await crearEscenario();
  try {
    escenario.db.exec("UPDATE sales SET estado = 'ANULADA' WHERE id = 2");
    const esperado = await escenario.estadisticasService.consultarVentasPorPeriodo('MES');
    assert.equal(esperado.totalVentas, 10000);
    assert.equal(esperado.numeroTransacciones, 1);

    const r = await pedir(escenario, '/ventas?periodo=MES&formato=xlsx', 'ADMINISTRADOR');
    const libro = new ExcelJS.Workbook();
    await libro.xlsx.load(r.buffer);
    const valores = leerResumen(libro);
    assert.equal(Number(valores.get('Total vendido')), 10000);
    assert.equal(Number(valores.get('Transacciones')), 1);
  } finally { await escenario.close(); }
});
