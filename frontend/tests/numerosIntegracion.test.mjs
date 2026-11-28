import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const raiz=new URL('../src/',import.meta.url);
const leer=(f)=>readFileSync(new URL(f,raiz),'utf8');
test('Venta usa campo formateado sin tocar API',()=>{
  for(const f of ['modulos/ventas/presentacion/componentes/PanelCobro.jsx','modulos/ventas/presentacion/componentes/CarritoVenta.jsx']) {
    const s=leer(f);assert.match(s,/<InputNumero/);assert.doesNotMatch(s,/<input\s+[^>]*type="number"/);
  }
});
test('Inventario y Apartados tienen formato numérico',()=>{
  for(const f of ['modulos/inventario/presentacion/ProductoModal.jsx','modulos/inventario/presentacion/EntradaStockModal.jsx','modulos/apartados/presentacion/CrearApartadoModal.jsx','modulos/apartados/presentacion/RegistrarAbonoModal.jsx']) {
    assert.match(leer(f),/<InputNumero/);
  }
});
test('Los códigos conservan campos de texto',()=>{
  const s=leer('modulos/inventario/presentacion/ProductoModal.jsx');
  assert.match(s,/value=\{codigoBarras\}/);
  assert.match(s,/maxLength=\{64\}/);
});
