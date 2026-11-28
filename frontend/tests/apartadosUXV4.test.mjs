import test from 'node:test';
import assert from 'node:assert/strict';
import {
  agregarAlApartado, ajustarCantidadApartado, buscarEnCatalogo, normalizarCodigo,
  quitarDelApartado, resolverProductoPorCodigo, resumenApartado, validarNuevaReserva
} from '../src/modulos/apartados/presentacion/apartadosCarrito.js';

const producto = {id:10,nombre:'Brillo labial',codigoInterno:'DEMO-MAQ-001',codigoBarras:'0012345678',categoria:'Maquillaje',stockActual:5,precioVentaUnitario:6500,activo:true};
const otro = {id:11,nombre:'Escoba',codigoInterno:'ASE-2',codigoBarras:'998877',categoria:'Aseo',stockActual:2,precioVentaUnitario:13000,activo:true};
const base = [producto,otro];

test('lector: conserva ceros iniciales y elimina espacios, CR, LF y tab final',()=>{
  assert.equal(normalizarCodigo('  0012345678\r\n'), '0012345678');
  assert.equal(normalizarCodigo('DEMO-MAQ-001\t'), 'DEMO-MAQ-001');
  assert.equal(resolverProductoPorCodigo(base,'0012345678'), producto);
  assert.equal(resolverProductoPorCodigo(base,' demo-maq-001 '), producto);
  assert.equal(resolverProductoPorCodigo(base,'NO-EXISTE'), null);
  assert.equal(resolverProductoPorCodigo(base,'  '), null);
});

test('lector: no selecciona productos ambiguos por código',()=>{
  assert.throws(()=>resolverProductoPorCodigo([...base,{...otro,id:12,codigoBarras:'0012345678'}],'0012345678'),/mismo código/);
});

test('búsqueda: ignora tildes y respeta categoría/código',()=>{
  assert.equal(buscarEnCatalogo(base,'maquillaje')[0].id,10);
  assert.equal(buscarEnCatalogo(base,'BRILLO')[0].id,10);
  assert.equal(buscarEnCatalogo(base,'0012345678')[0].id,10);
});

test('carrito: doble escaneo suma sin duplicar filas',()=>{
  let c = agregarAlApartado([],producto);
  c = agregarAlApartado(c,producto);
  assert.equal(c.length,1);
  assert.equal(c[0].cantidad,2);
  assert.equal(resumenApartado(c,1000).total,13000);
});

test('carrito: editar cantidad y eliminar no cambia el catálogo ni muta original',()=>{
  const original = agregarAlApartado([],producto);
  const editado = ajustarCantidadApartado(original,10,4);
  const vacio = quitarDelApartado(editado,10);
  assert.equal(original[0].cantidad,1);
  assert.equal(editado[0].cantidad,4);
  assert.equal(vacio.length,0);
  assert.equal(producto.stockActual,5);
});

test('carrito: no permite 0, negativos, fracciones, exceso de stock o overflow',()=>{
  const c = agregarAlApartado([],producto);
  for(const n of [0,-1,1.4,100001,'xx']) assert.throws(()=>ajustarCantidadApartado(c,10,n),/cantidad/i);
  assert.throws(()=>ajustarCantidadApartado(c,10,6),/Solo hay/);
  assert.throws(()=>agregarAlApartado(c,producto,5),/Solo hay/);
});

test('validación: evita pedidos vacíos, nombres inválidos y abonos erróneos',()=>{
  const c = agregarAlApartado([],producto,2);
  const datos = {clienteNombre:'Laura Martínez',carrito:c,abonoInicial:'5000'};
  assert.equal(validarNuevaReserva(datos),null);
  assert.match(validarNuevaReserva({...datos,clienteNombre:' ' }),/nombre/);
  assert.match(validarNuevaReserva({...datos,carrito:[]}),/producto/);
  for(const monto of ['','0','-1','13001','10.5','NaN']) {
    assert.ok(validarNuevaReserva({...datos,abonoInicial:monto}));
  }
  assert.equal(validarNuevaReserva({...datos,abonoInicial:'13000'}),null);
});

test('validación: detecta duplicados, productos inactivos y cambios de disponibilidad',()=>{
  const c = agregarAlApartado([],producto,4);
  assert.match(validarNuevaReserva({clienteNombre:'Ana',carrito:[c[0],c[0]],abonoInicial:10}),/repetido/);
  assert.match(validarNuevaReserva({clienteNombre:'Ana',carrito:[{...c[0],activo:false}],abonoInicial:10}),/disponible/);
  assert.match(validarNuevaReserva({clienteNombre:'Ana',carrito:[{...c[0],stockActual:3}],abonoInicial:10}),/existencias/);
});

test('validación: no permite totales que exceden el entero seguro de JS',()=>{
  const caro = {id:22,nombre:'Lote',precioVentaUnitario:9000000000000,stockActual:null};
  const c = agregarAlApartado([],caro,10000);
  assert.match(validarNuevaReserva({clienteNombre:'Laura',carrito:c,abonoInicial:1}),/límite/);
});
