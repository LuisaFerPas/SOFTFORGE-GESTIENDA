import { db } from './conexion.js';
import bcrypt from 'bcryptjs';
import { seedProductos } from './seedProductos.js';
import { migrarMedioPagoOtro } from './migrarMedioPagoOtro.js';

export function inicializarEsquema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('ADMINISTRADOR', 'VENDEDOR')),
      status TEXT NOT NULL DEFAULT 'ACTIVO' CHECK(status IN ('ACTIVO', 'INACTIVO')),
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      codigo_interno TEXT UNIQUE NOT NULL COLLATE NOCASE,
      codigo_barras TEXT UNIQUE COLLATE NOCASE,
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
      fecha_ultima_compra TEXT,
      fecha_ultima_venta TEXT,
      activo INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS stock_movements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      producto_id INTEGER NOT NULL,
      tipo TEXT NOT NULL CHECK(tipo IN ('ENTRADA', 'SALIDA_VENTA', 'AJUSTE_POSITIVO', 'AJUSTE_NEGATIVO', 'MERMA')),
      cantidad INTEGER NOT NULL,
      stock_anterior INTEGER NOT NULL,
      stock_nuevo INTEGER NOT NULL,
      costo_unitario REAL DEFAULT 0,
      motivo TEXT,
      usuario_id INTEGER,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (producto_id) REFERENCES products(id) ON DELETE RESTRICT,
      FOREIGN KEY (usuario_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS sales (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      usuario_id INTEGER NOT NULL,
      total REAL NOT NULL,
      medio_pago TEXT NOT NULL CHECK(medio_pago IN ('EFECTIVO','NEQUI','OTRO','MIXTO')),
      monto_efectivo REAL NOT NULL DEFAULT 0,
      monto_nequi REAL NOT NULL DEFAULT 0,
      monto_otro REAL NOT NULL DEFAULT 0,
      cambio REAL NOT NULL DEFAULT 0,
      estado TEXT NOT NULL DEFAULT 'COMPLETADA',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (usuario_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS sale_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      venta_id INTEGER NOT NULL,
      producto_id INTEGER NOT NULL,
      cantidad INTEGER NOT NULL CHECK(cantidad > 0),
      precio_unitario REAL NOT NULL,
      subtotal REAL NOT NULL,
      FOREIGN KEY (venta_id) REFERENCES sales(id),
      FOREIGN KEY (producto_id) REFERENCES products(id) ON DELETE RESTRICT
    );

    CREATE TABLE IF NOT EXISTS facturas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      venta_id INTEGER NOT NULL UNIQUE,
      consecutivo TEXT NOT NULL UNIQUE,
      nombre_cliente TEXT NOT NULL DEFAULT 'Consumidor Final',
      fecha_emision DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      estado TEXT NOT NULL DEFAULT 'EMITIDA' CHECK(estado IN ('EMITIDA','ANULADA')),
      FOREIGN KEY (venta_id) REFERENCES sales(id)
    );

    CREATE TABLE IF NOT EXISTS apartados (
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
      estado TEXT NOT NULL DEFAULT 'ACTIVO' CHECK(estado IN ('ACTIVO','COMPLETADO','CANCELADO')),
      FOREIGN KEY (usuario_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS apartado_productos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      apartado_id INTEGER NOT NULL,
      producto_id INTEGER NOT NULL,
      cantidad INTEGER NOT NULL CHECK(cantidad > 0),
      precio_unitario REAL NOT NULL,
      subtotal REAL NOT NULL,
      FOREIGN KEY (apartado_id) REFERENCES apartados(id) ON DELETE CASCADE,
      FOREIGN KEY (producto_id) REFERENCES products(id) ON DELETE RESTRICT
    );

    CREATE TABLE IF NOT EXISTS apartado_abonos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      apartado_id INTEGER NOT NULL,
      usuario_id INTEGER NOT NULL,
      monto REAL NOT NULL CHECK(monto > 0),
      medio_pago TEXT NOT NULL DEFAULT 'EFECTIVO',
      saldo_restante REAL NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (apartado_id) REFERENCES apartados(id) ON DELETE CASCADE,
      FOREIGN KEY (usuario_id) REFERENCES users(id)
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_apartados_codigo ON apartados(codigo);
    CREATE INDEX IF NOT EXISTS idx_apartados_estado ON apartados(estado);
    CREATE INDEX IF NOT EXISTS idx_apartados_fecha ON apartados(fecha_creacion);
    CREATE INDEX IF NOT EXISTS idx_apartado_productos_apartado ON apartado_productos(apartado_id);
    CREATE INDEX IF NOT EXISTS idx_apartado_abonos_apartado ON apartado_abonos(apartado_id);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_facturas_consecutivo ON facturas(consecutivo);
    CREATE INDEX IF NOT EXISTS idx_sales_created_at ON sales(created_at);
    CREATE INDEX IF NOT EXISTS idx_sale_items_venta ON sale_items(venta_id);
    CREATE INDEX IF NOT EXISTS idx_products_codigo_barras ON products(codigo_barras);
    CREATE INDEX IF NOT EXISTS idx_products_codigo_interno ON products(codigo_interno);
    CREATE INDEX IF NOT EXISTS idx_products_categoria ON products(categoria);
    CREATE INDEX IF NOT EXISTS idx_stock_movements_producto ON stock_movements(producto_id);
    CREATE INDEX IF NOT EXISTS idx_stock_movements_fecha ON stock_movements(created_at);
  `);

  // MigraciÃƒÂ³n de pago OTRO conservando todas las ventas y sus relaciones.
  migrarMedioPagoOtro(db);

  try {
    const columnas = db.prepare('PRAGMA table_info(products)').all();
    if (!columnas.some(c => c.name === 'activo')) {
      db.exec('ALTER TABLE products ADD COLUMN activo INTEGER NOT NULL DEFAULT 1');
    }
  } catch (e) {
    // Compatibilidad defensiva con BD locales anteriores.
  }

  // La tabla facturas ya se asegura mediante CREATE TABLE IF NOT EXISTS.

  // Nunca insertar productos de demostraciÃƒÂ³n en producciÃƒÂ³n.
  if (process.env.NODE_ENV !== 'production' && process.env.GESTIENDA_SEED_DEMO === 'true') {
    seedProductos(db);
  }

  const usuariosSemilla = [
    { username: 'admin1', password: 'admin123', role: 'ADMINISTRADOR' },
    { username: 'admin2', password: 'admin123', role: 'ADMINISTRADOR' },
    { username: 'vendedor', password: 'vendedor123', role: 'VENDEDOR' }
  ];
  const insertarUsuario = db.prepare(`
    INSERT INTO users (username, password_hash, role, status)
    VALUES (?, ?, ?, 'ACTIVO')
    ON CONFLICT(username) DO UPDATE SET
      password_hash = excluded.password_hash,
      status = 'ACTIVO'

  `);
  for (const usuario of usuariosSemilla) {
    insertarUsuario.run(usuario.username, bcrypt.hashSync(usuario.password, bcrypt.genSaltSync(10)), usuario.role);
  }
}
