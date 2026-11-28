import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  ejecutarRespaldo,
  restaurarRespaldo,
  rotarRespaldos
} from '../scripts/backup-sqlite.mjs';

describe('Validación de Backup SQLite WAL y Prueba de Restauración', () => {
  let tmpDir = '';
  let dbOriginalPath = '';
  let carpetaOneDriveSim = '';

  before(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gestienda-backup-test-'));
    dbOriginalPath = path.join(tmpDir, 'gestienda.db');
    carpetaOneDriveSim = path.join(tmpDir, 'OneDrive', 'Respaldos-Gestienda');
  });

  after(() => {
    if (tmpDir && fs.existsSync(tmpDir)) {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('Genera copia íntegra con timestamp estando la BD activa en modo WAL y restaura tras pérdida simulada', () => {
    // 1. Crear BD en modo WAL con datos reales y mantener conexión abierta (simulando tienda en uso)
    const dbActiva = new DatabaseSync(dbOriginalPath);
    dbActiva.exec('PRAGMA journal_mode = WAL;');
    dbActiva.exec(`
      CREATE TABLE products (id INTEGER PRIMARY KEY, codigo_interno TEXT, nombre TEXT, stock_actual INTEGER);
      CREATE TABLE sales (id INTEGER PRIMARY KEY, total REAL, medio_pago TEXT);
      CREATE TABLE apartados (id INTEGER PRIMARY KEY, codigo TEXT, cliente_nombre TEXT, saldo_pendiente REAL);
      INSERT INTO products VALUES (1, 'P-001', 'Juguete Carro', 12);
      INSERT INTO sales VALUES (1, 25000, 'NEQUI');
      INSERT INTO apartados VALUES (1, 'AP-0001', 'Laura Martínez', 10000);
    `);

    let resultadoBackup;
    try {
      // 2. Ejecutar respaldo en caliente hacia carpeta OneDrive simulada
      resultadoBackup = ejecutarRespaldo({
        origen: dbOriginalPath,
        destino: carpetaOneDriveSim,
        conservar: 5
      });
    } finally {
      dbActiva.close();
    }

    assert.ok(fs.existsSync(resultadoBackup.rutaDestino), 'El archivo de respaldo debe haberse creado');
    assert.match(
      path.basename(resultadoBackup.rutaDestino),
      /^gestienda_\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}(?:_\d+)?\.db$/,
      'El nombre debe incluir timestamp válido'
    );
    assert.ok(resultadoBackup.tamanoBytes > 0, 'El respaldo no puede estar vacío');

    // 3. Simular pérdida catastrófica de datos eliminando/corrompiendo DB y archivos WAL/SHM
    fs.writeFileSync(dbOriginalPath, 'DATOS_CORRUPTOS_POR_FALLO_DISCO');
    assert.throws(() => {
      const dbCorrupta = new DatabaseSync(dbOriginalPath);
      try {
        dbCorrupta.prepare('SELECT * FROM products').all();
      } finally {
        dbCorrupta.close();
      }
    });

    // 4. Ejecutar restauración desde la copia de seguridad
    const resRestauracion = restaurarRespaldo(resultadoBackup.rutaDestino, dbOriginalPath);
    assert.strictEqual(resRestauracion.rutaDestino, dbOriginalPath);

    // 5. Certificar que los datos recuperados son exactamente los originales
    const dbRecuperada = new DatabaseSync(dbOriginalPath);
    try {
      const check = dbRecuperada.prepare('PRAGMA integrity_check;').get();
      assert.strictEqual(check.integrity_check, 'ok');

      const producto = dbRecuperada.prepare('SELECT * FROM products WHERE id = 1').get();
      const venta = dbRecuperada.prepare('SELECT * FROM sales WHERE id = 1').get();
      const apartado = dbRecuperada.prepare('SELECT * FROM apartados WHERE id = 1').get();

      assert.strictEqual(producto.nombre, 'Juguete Carro');
      assert.strictEqual(producto.stock_actual, 12);
      assert.strictEqual(venta.total, 25000);
      assert.strictEqual(venta.medio_pago, 'NEQUI');
      assert.strictEqual(apartado.cliente_nombre, 'Laura Martínez');
      assert.strictEqual(apartado.saldo_pendiente, 10000);
    } finally {
      dbRecuperada.close();
    }
  });

  it('Rota respaldos antiguos conservando únicamente los N más recientes', () => {
    const dirRotacion = path.join(tmpDir, 'rotacion');
    fs.mkdirSync(dirRotacion, { recursive: true });
    const nombres = [
      'gestienda_2026-11-20_20-30-00.db',
      'gestienda_2026-11-21_20-30-00.db',
      'gestienda_2026-11-22_20-30-00.db',
      'gestienda_2026-11-23_20-30-00.db'
    ];
    for (const n of nombres) {
      fs.writeFileSync(path.join(dirRotacion, n), 'dummy');
    }

    const eliminados = rotarRespaldos(dirRotacion, 2);
    assert.strictEqual(eliminados.length, 2);

    const restantes = fs.readdirSync(dirRotacion).sort();
    assert.deepEqual(restantes, [
      'gestienda_2026-11-22_20-30-00.db',
      'gestienda_2026-11-23_20-30-00.db'
    ]);
  });
});
