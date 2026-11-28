/** SD-170 / HU-0903.5 + SD-174: cálculo real, roles y endpoint financiero. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import express from 'express';
import jwt from 'jsonwebtoken';

process.env.JWT_SECRET ||= 'pruebas-estadisticas-locales-no-usar-en-produccion';
const { EstadisticasService } = await import('../src/modulos/reportes/servicios/EstadisticasService.js');
const { ReporteController } = await import('../src/modulos/reportes/presentacion/reporteController.js');
const { crearReportesRoutes } = await import('../src/modulos/reportes/presentacion/reportesRoutes.js');

function contexto() {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE products (id INTEGER PRIMARY KEY, categoria TEXT, costo_compra REAL);
    CREATE TABLE sales (id INTEGER PRIMARY KEY, total REAL, created_at TEXT);
    CREATE TABLE sale_items (id INTEGER PRIMARY KEY, venta_id INTEGER, producto_id INTEGER,
      cantidad INTEGER, subtotal REAL);
    INSERT INTO products VALUES (1,'Aseo',2000), (2,'Juguetes',5000);
    INSERT INTO sales VALUES (1,12000,datetime('now')), (2,8000,datetime('now'));
    INSERT INTO sale_items VALUES (1,1,1,2,12000),(2,2,2,1,8000);
  `);
  const servicio = new EstadisticasService(db);
  const app = express();
  app.use('/api/estadisticas', crearReportesRoutes(new ReporteController(servicio)));
  return {db, servicio, app};
}
async function consultar(app, ruta, role) {
  const server = app.listen(0, '127.0.0.1');
  try {
    // Node puede devolver address() === null mientras el puerto aún se abre.
    await new Promise((resolve, reject) => {
      if (server.listening) return resolve();
      server.once('listening', resolve);
      server.once('error', reject);
    });
    const token = role ? jwt.sign({id:1,role},process.env.JWT_SECRET) : null;
    const headers = token ? {Authorization:`Bearer ${token}`} : {};
    return await fetch(`http://127.0.0.1:${server.address().port}${ruta}`,{headers});
  } finally { await new Promise(resolve=>server.close(resolve)); }
}

test('SD-170: financiero suma ventas una sola vez y calcula utilidad estimada', async()=>{
  const {db,servicio}=contexto();
  try {
    const r=await servicio.consultarResumenFinanciero('MES');
    assert.equal(r.ingresosBrutos,20000);
    assert.equal(r.costoProductos,9000);
    assert.equal(r.utilidadEstimada,11000);
    assert.equal(r.numeroTransacciones,2);
    assert.equal(r.porCategoria.length,2);
  } finally{db.close();}
});
test('SD-170: conjunto vacío produce cifras cero sin divisiones inválidas',async()=>{
  const {db,servicio}=contexto();
  try {db.exec('DELETE FROM sale_items; DELETE FROM sales;');
    const r=await servicio.consultarResumenFinanciero('MES');
    assert.equal(r.ingresosBrutos,0);assert.equal(r.utilidadEstimada,0);assert.deepEqual(r.porCategoria,[]);
  } finally{db.close();}
});
test('SD-170: períodos no permitidos devuelven RangeError',async()=>{
  const {db,servicio}=contexto();
  try {await assert.rejects(()=>servicio.consultarResumenFinanciero('AYER'),RangeError);}finally{db.close();}
});
test('SD-174: sin sesión no puede consultar el resumen financiero',async()=>{
  const {db,app}=contexto();try{const r=await consultar(app,'/api/estadisticas/financiero?periodo=MES');assert.equal(r.status,401);}finally{db.close();}
});
test('SD-174: VENDEDOR no puede consultar el resumen financiero',async()=>{
  const {db,app}=contexto();try{const r=await consultar(app,'/api/estadisticas/financiero?periodo=MES','VENDEDOR');assert.equal(r.status,403);}finally{db.close();}
});
test('SD-174: ADMINISTRADOR recibe los datos financieros',async()=>{
  const {db,app}=contexto();try{
    const r=await consultar(app,'/api/estadisticas/financiero?periodo=MES','ADMINISTRADOR');
    assert.equal(r.status,200);const body=await r.json();
    assert.equal(body.success,true);assert.equal(body.data.ingresosBrutos,20000);
  }finally{db.close();}
});
test('SD-166: período inválido responde 400 sin fallar el servidor',async()=>{
  const {db,app}=contexto();try{
    const r=await consultar(app,'/api/estadisticas/financiero?periodo=AYER','ADMINISTRADOR');
    assert.equal(r.status,400);
  }finally{db.close();}
});
