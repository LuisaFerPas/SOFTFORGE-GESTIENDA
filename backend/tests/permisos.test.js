import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { app } from '../src/app.js';
import { db } from '../src/infraestructura/database/conexion.js';

describe('Auditoría y Matriz de Autorización por Roles (RBAC)', () => {
  let tokenAdmin = '';
  let tokenVendedor = '';
  let productoPrueba = null;
  let productoCreadoParaTest = false;

  before(async () => {
    const resAdmin = await request(app)
      .post('/api/auth/login')
      .send({ username: 'admin1', password: 'admin123' });
    assert.strictEqual(resAdmin.status, 200);
    tokenAdmin = resAdmin.body.data?.token || resAdmin.body.token;
    assert.ok(tokenAdmin);

    const resVendedor = await request(app)
      .post('/api/auth/login')
      .send({ username: 'vendedor', password: 'vendedor123' });
    assert.strictEqual(resVendedor.status, 200);
    tokenVendedor = resVendedor.body.data?.token || resVendedor.body.token;
    assert.ok(tokenVendedor);

    productoPrueba = db.prepare('SELECT * FROM products WHERE activo = 1 LIMIT 1').get();
    if (!productoPrueba) {
      const codigo = `PERM-${Date.now()}`;
      const info = db.prepare(`
        INSERT INTO products (codigo_interno, codigo_barras, nombre, categoria, costo_compra, precio_venta_unitario, stock_actual, activo)
        VALUES (?, ?, 'Producto Auditoria Permisos', 'Aseo', 2000, 4500, 15, 1)
      `).run(codigo, codigo);
      productoPrueba = db.prepare('SELECT * FROM products WHERE id = ?').get(Number(info.lastInsertRowid));
      productoCreadoParaTest = true;
    }
  });

  after(() => {
    if (productoCreadoParaTest && productoPrueba?.id) {
      db.prepare('DELETE FROM products WHERE id = ?').run(productoPrueba.id);
    }
  });

  describe('1. Endpoints protegidos rechazan solicitudes sin autenticación (401)', () => {
    const rutasProtegidas = [
      ['get', '/api/inventario/productos'],
      ['get', '/api/inventario/alertas'],
      ['get', '/api/ventas/recientes'],
      ['get', '/api/ventas/facturas'],
      ['get', '/api/apartados/activos'],
      ['get', '/api/pagos/dia'],
      ['get', '/api/pagos/dia/totales'],
      ['get', '/api/reportes/ventas?periodo=DIA'],
      ['get', '/api/estadisticas/financiero?periodo=MES']
    ];

    for (const [metodo, ruta] of rutasProtegidas) {
      it(`Sin token: ${metodo.toUpperCase()} ${ruta} responde 401`, async () => {
        const res = await request(app)[metodo](ruta);
        assert.strictEqual(res.status, 401);
        assert.strictEqual(res.body.success, false);
      });
    }

    it('Token inválido: GET /api/estadisticas/ventas responde 401', async () => {
      const res = await request(app)
        .get('/api/estadisticas/ventas?periodo=DIA')
        .set('Authorization', 'Bearer token-invalido-123');
      assert.strictEqual(res.status, 401);
    });
  });

  describe('2. Rol VENDEDOR recibe 403 Forbidden en estadísticas, reportes, inventario administrativo y edición de facturas', () => {
    const rutasSoloAdmin = [
      ['get', '/api/reportes/resumen'],
      ['get', '/api/reportes/ganancias'],
      ['get', '/api/reportes/categorias'],
      ['get', '/api/reportes/ventas?periodo=MES'],
      ['get', '/api/reportes/productos'],
      ['get', '/api/reportes/financiero?periodo=MES'],
      ['get', '/api/estadisticas/resumen'],
      ['get', '/api/estadisticas/ganancias'],
      ['get', '/api/estadisticas/categorias'],
      ['get', '/api/estadisticas/ventas?periodo=DIA'],
      ['get', '/api/estadisticas/productos'],
      ['get', '/api/estadisticas/financiero?periodo=MES'],
      ['get', '/api/inventario/alertas'],
      ['get', '/api/inventario/stock/entradas'],
      ['post', '/api/inventario/productos'],
      ['post', '/api/inventario/stock/entrada'],
      ['put', '/api/ventas/facturas/F-0001'],
      ['post', '/api/ventas/facturas/F-0001/reutilizar']
    ];

    for (const [metodo, ruta] of rutasSoloAdmin) {
      it(`VENDEDOR bloqueado (403): ${metodo.toUpperCase()} ${ruta}`, async () => {
        const res = await request(app)[metodo](ruta)
          .set('Authorization', `Bearer ${tokenVendedor}`)
          .send({});
        assert.strictEqual(res.status, 403, `Se esperaba 403 en ${metodo.toUpperCase()} ${ruta}, llegó ${res.status}`);
        assert.strictEqual(res.body.success, false);
      });
    }

    it('VENDEDOR bloqueado (403) en GET /api/inventario/productos/:id/stock, PUT y DELETE /api/inventario/productos/:id', async () => {
      const id = productoPrueba.id;
      const rStock = await request(app)
        .get(`/api/inventario/productos/${id}/stock`)
        .set('Authorization', `Bearer ${tokenVendedor}`);
      assert.strictEqual(rStock.status, 403);

      const rPut = await request(app)
        .put(`/api/inventario/productos/${id}`)
        .set('Authorization', `Bearer ${tokenVendedor}`)
        .send({ nombre: 'Intento no autorizado' });
      assert.strictEqual(rPut.status, 403);

      const rDel = await request(app)
        .delete(`/api/inventario/productos/${id}`)
        .set('Authorization', `Bearer ${tokenVendedor}`);
      assert.strictEqual(rDel.status, 403);
    });
  });

  describe('3. Rol VENDEDOR accede a operación permitida SIN exposición de stock ni costos', () => {
    it('GET /api/inventario/productos oculta stockActual, costoCompra y stockMinimoAlerta al VENDEDOR', async () => {
      const res = await request(app)
        .get('/api/inventario/productos')
        .set('Authorization', `Bearer ${tokenVendedor}`);

      assert.strictEqual(res.status, 200);
      assert.ok(Array.isArray(res.body.data) && res.body.data.length > 0);
      const primero = res.body.data[0];
      assert.strictEqual('stockActual' in primero, false, 'VENDEDOR no debe recibir stockActual');
      assert.strictEqual('costoCompra' in primero, false, 'VENDEDOR no debe recibir costoCompra');
      assert.strictEqual('stockMinimoAlerta' in primero, false, 'VENDEDOR no debe recibir stockMinimoAlerta');
    });

    it('GET /api/ventas/productos/:codigo oculta stockActual al VENDEDOR y lo entrega al ADMINISTRADOR', async () => {
      const codigo = encodeURIComponent(productoPrueba.codigo_interno);

      const resVend = await request(app)
        .get(`/api/ventas/productos/${codigo}`)
        .set('Authorization', `Bearer ${tokenVendedor}`);
      assert.strictEqual(resVend.status, 200);
      assert.strictEqual('stockActual' in resVend.body.data, false, 'Escaneo de VENDEDOR no debe incluir stockActual');

      const resAdmin = await request(app)
        .get(`/api/ventas/productos/${codigo}`)
        .set('Authorization', `Bearer ${tokenAdmin}`);
      assert.strictEqual(resAdmin.status, 200);
      assert.strictEqual('stockActual' in resAdmin.body.data, true, 'Escaneo de ADMINISTRADOR debe incluir stockActual');
    });

    it('VENDEDOR puede consultar ventas recientes, facturas, apartados activos y pagos del día', async () => {
      const rutasPermitidas = [
        '/api/ventas/recientes',
        '/api/ventas/facturas',
        '/api/apartados/activos',
        '/api/pagos/dia',
        '/api/pagos/dia/totales'
      ];
      for (const ruta of rutasPermitidas) {
        const res = await request(app)
          .get(ruta)
          .set('Authorization', `Bearer ${tokenVendedor}`);
        assert.strictEqual(res.status, 200, `VENDEDOR debería poder consultar ${ruta}`);
        assert.strictEqual(res.body.success, true);
      }
    });
  });

  describe('4. Rol ADMINISTRADOR tiene acceso total a estadísticas, reportes e inventario completo', () => {
    it('ADMINISTRADOR consulta con éxito estadísticas, alertas de stock y detalle completo de productos', async () => {
      const rutasAdmin = [
        '/api/estadisticas/ventas?periodo=MES',
        '/api/estadisticas/productos',
        '/api/estadisticas/financiero?periodo=MES',
        '/api/reportes/ventas?periodo=MES',
        '/api/reportes/productos',
        '/api/reportes/financiero?periodo=MES',
        '/api/inventario/alertas',
        '/api/inventario/stock/entradas',
        `/api/inventario/productos/${productoPrueba.id}/stock`
      ];

      for (const ruta of rutasAdmin) {
        const res = await request(app)
          .get(ruta)
          .set('Authorization', `Bearer ${tokenAdmin}`);
        assert.strictEqual(res.status, 200, `ADMINISTRADOR debe recibir 200 en ${ruta}`);
        assert.ok(res.body !== undefined);
      }

      const resProductos = await request(app)
        .get('/api/inventario/productos')
        .set('Authorization', `Bearer ${tokenAdmin}`);
      assert.strictEqual(resProductos.status, 200);
      const primero = resProductos.body.data[0];
      assert.strictEqual('stockActual' in primero, true, 'ADMINISTRADOR debe recibir stockActual');
      assert.strictEqual('costoCompra' in primero, true, 'ADMINISTRADOR debe recibir costoCompra');
    });
  });
});
