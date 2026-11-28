import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import request from 'supertest';
import { app } from '../src/app.js';
import { db } from '../src/infraestructura/database/conexion.js';
import { SQLiteProductoRepository } from '../src/modulos/inventario/infraestructura/persistencia/SQLiteProductoRepository.js';
import { TipoMovimientoStock } from '../src/modulos/inventario/dominio/MovimientoStock.js';

describe('Concurrencia SQLite (WAL, busy_timeout y BEGIN IMMEDIATE)', () => {
  let tmpDir = '';
  let dbPathTemp = '';
  let tokenAdmin = '';
  let tokenVendedor = '';
  let productoIdTemp = 0;
  let productoPrecio = 5000;

  before(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gestienda-conc-'));
    dbPathTemp = path.join(tmpDir, 'concurrencia.db');

    const resAdmin = await request(app)
      .post('/api/auth/login')
      .send({ username: 'admin1', password: 'admin123' });
    tokenAdmin = resAdmin.body.data?.token || resAdmin.body.token;

    const resVend = await request(app)
      .post('/api/auth/login')
      .send({ username: 'vendedor', password: 'vendedor123' });
    tokenVendedor = resVend.body.data?.token || resVend.body.token;

    const codigo = `CONC-${Date.now()}`;
    const info = db.prepare(`
      INSERT INTO products (codigo_interno, codigo_barras, nombre, categoria, costo_compra, precio_venta_unitario, stock_actual, activo)
      VALUES (?, ?, 'Producto Concurrencia', 'Aseo', 2500, ?, 50, 1)
    `).run(codigo, codigo, productoPrecio);
    productoIdTemp = Number(info.lastInsertRowid);
  });

  after(() => {
    if (productoIdTemp) {
      db.prepare('DELETE FROM stock_movements WHERE producto_id = ?').run(productoIdTemp);
      db.prepare('DELETE FROM apartado_abonos WHERE apartado_id IN (SELECT apartado_id FROM apartado_productos WHERE producto_id = ?)').run(productoIdTemp);
      db.prepare('DELETE FROM apartado_productos WHERE producto_id = ?').run(productoIdTemp);
      db.prepare('DELETE FROM apartados WHERE id NOT IN (SELECT DISTINCT apartado_id FROM apartado_productos)').run();
      db.prepare('DELETE FROM facturas WHERE venta_id IN (SELECT venta_id FROM sale_items WHERE producto_id = ?)').run(productoIdTemp);
      db.prepare('DELETE FROM sale_items WHERE producto_id = ?').run(productoIdTemp);
      db.prepare('DELETE FROM sales WHERE id NOT IN (SELECT DISTINCT venta_id FROM sale_items)').run();
      db.prepare('DELETE FROM products WHERE id = ?').run(productoIdTemp);
    }
    if (tmpDir && fs.existsSync(tmpDir)) {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('La conexión principal tiene activados WAL, foreign_keys y busy_timeout >= 5000', () => {
    const wal = db.prepare('PRAGMA journal_mode;').get();
    const fk = db.prepare('PRAGMA foreign_keys;').get();
    const timeout = db.prepare('PRAGMA busy_timeout;').get();

    assert.strictEqual(String(wal.journal_mode).toLowerCase(), 'wal');
    assert.strictEqual(Number(fk.foreign_keys), 1);
    assert.ok(Number(timeout.timeout) >= 5000, `busy_timeout esperado >= 5000, actual ${timeout.timeout}`);
  });

  it('Soporta escrituras paralelas entre dos conexiones separadas sin SQLITE_BUSY ni pérdida de stock', async () => {
    const conn1 = new DatabaseSync(dbPathTemp);
    const conn2 = new DatabaseSync(dbPathTemp);
    for (const conn of [conn1, conn2]) {
      conn.exec('PRAGMA foreign_keys = ON;');
      conn.exec('PRAGMA journal_mode = WAL;');
      conn.exec('PRAGMA busy_timeout = 5000;');
    }

    try {
      conn1.exec(`
        CREATE TABLE users (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT UNIQUE);
        CREATE TABLE products (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          codigo_interno TEXT UNIQUE,
          nombre TEXT,
          costo_compra REAL DEFAULT 0,
          stock_actual INTEGER NOT NULL DEFAULT 0,
          fecha_ultima_compra TEXT
        );
        CREATE TABLE stock_movements (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          producto_id INTEGER NOT NULL,
          tipo TEXT NOT NULL,
          cantidad INTEGER NOT NULL,
          stock_anterior INTEGER NOT NULL,
          stock_nuevo INTEGER NOT NULL,
          costo_unitario REAL DEFAULT 0,
          motivo TEXT,
          usuario_id INTEGER,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
        INSERT INTO users (username) VALUES ('admin1');
        INSERT INTO products (codigo_interno, nombre, stock_actual) VALUES ('P-CONC', 'Prueba WAL', 100);
      `);

      const repo1 = new SQLiteProductoRepository(conn1);
      const repo2 = new SQLiteProductoRepository(conn2);

      const tareas = [];
      for (let i = 0; i < 10; i++) {
        const repo = i % 2 === 0 ? repo1 : repo2;
        tareas.push(repo.registrarMovimientoEnTransaccion({
          productoId: 1,
          tipo: TipoMovimientoStock.ENTRADA,
          cantidad: 2,
          motivo: `Entrada concurrente ${i + 1}`,
          usuarioId: 1
        }));
      }

      const resultados = await Promise.all(tareas);
      assert.strictEqual(resultados.length, 10);

      const stockFinal = conn1.prepare('SELECT stock_actual FROM products WHERE id = 1').get().stock_actual;
      const totalMovs = conn1.prepare('SELECT COUNT(*) AS c FROM stock_movements WHERE producto_id = 1').get().c;
      assert.strictEqual(stockFinal, 120, 'Todas las entradas concurrentes deben acumularse exactamente');
      assert.strictEqual(totalMovs, 10);
    } finally {
      conn1.close();
      conn2.close();
    }
  });

  it('Ejecuta ventas, apartados y lecturas simultáneas vía HTTP manteniendo consistencia exacta del stock', async () => {
    const stockInicial = db.prepare('SELECT stock_actual FROM products WHERE id = ?').get(productoIdTemp).stock_actual;

    const peticiones = [
      request(app).post('/api/ventas').set('Authorization', `Bearer ${tokenVendedor}`).send({
        items: [{ productoId: productoIdTemp, cantidad: 2 }],
        medioPago: 'EFECTIVO',
        montoRecibido: productoPrecio * 2
      }),
      request(app).post('/api/ventas').set('Authorization', `Bearer ${tokenVendedor}`).send({
        items: [{ productoId: productoIdTemp, cantidad: 3 }],
        medioPago: 'NEQUI'
      }),
      request(app).post('/api/apartados').set('Authorization', `Bearer ${tokenVendedor}`).send({
        clienteNombre: 'Cliente Concurrencia 1',
        productos: [{ productoId: productoIdTemp, cantidad: 4 }],
        abonoInicial: 5000
      }),
      request(app).get('/api/inventario/productos').set('Authorization', `Bearer ${tokenAdmin}`),
      request(app).get('/api/pagos/dia').set('Authorization', `Bearer ${tokenVendedor}`),
      request(app).get('/api/estadisticas/ventas?periodo=DIA').set('Authorization', `Bearer ${tokenAdmin}`)
    ];

    const respuestas = await Promise.all(peticiones);
    for (let i = 0; i < respuestas.length; i++) {
      assert.ok(
        respuestas[i].status === 200 || respuestas[i].status === 201,
        `Petición paralela #${i + 1} devolvió ${respuestas[i].status}: ${JSON.stringify(respuestas[i].body)}`
      );
    }

    const stockFinal = db.prepare('SELECT stock_actual FROM products WHERE id = ?').get(productoIdTemp).stock_actual;
    assert.strictEqual(stockFinal, stockInicial - (2 + 3 + 4), 'El descuento acumulado de ventas y apartado debe ser exacto');
  });
});
