import test from 'node:test';
import assert from 'node:assert/strict';
import { numeroGrafica, prepararCategorias, prepararPeriodos } from '../src/modulos/estadisticas/presentacion/componentes/bibliotecaGraficas.js';

test('SD-175: período sin ventas no genera NaN ni gradientes inválidos', () => {
  const resultado = prepararCategorias([{categoria:'Aseo', ingresos:0}, {categoria:'Juguetes', ingresos:null}]);
  assert.equal(resultado.total, 0);
  assert.deepEqual(resultado.categorias, []);
  assert.equal(resultado.gradiente, '');
});
test('SD-173: distribución proporcional y total coherente', () => {
  const resultado = prepararCategorias([{categoria:'Aseo', ingresos:7500}, {categoria:'Juguetes', ingresos:2500}]);
  assert.equal(resultado.total, 10000);
  assert.equal(resultado.categorias[0].porcentaje, 75);
  assert.equal(resultado.categorias[1].porcentaje, 25);
  assert.ok(resultado.gradiente.includes('100%'));
});
test('SD-173: agrega categorías repetidas y limita la leyenda de móvil', () => {
  const filas = Array.from({length:15}, (_, i) => ({categoria:`Categoria${i}`, ingresos:100+i}));
  filas.push({categoria:'Categoria0', ingresos:20});
  const resultado = prepararCategorias(filas);
  assert.equal(resultado.categorias.length, 7);
  assert.equal(resultado.categorias.at(-1).categoria, 'Otras categorías');
});
test('SD-172: barras con números finitos y período reconocido', () => {
  const r = prepararPeriodos([{periodo:'DIA', total:5000},{periodo:'MES', total:'6000'},{periodo:'INVALIDO',total:9}]);
  assert.equal(r.valores.length, 2);
  assert.equal(r.max, 6000);
  assert.equal(r.hayVentas, true);
});
test('SD-175: no inventa ingresos a partir de valores inválidos', () => {
  for (const n of [undefined, null, 'abc', NaN, Infinity, -20]) assert.equal(numeroGrafica(n), 0);
  const r=prepararPeriodos([{periodo:'DIA',total:'error'}]);
  assert.equal(r.hayVentas,false);
});
test('SD-175: tolera datos indefinidos', () => {
  assert.deepEqual(prepararCategorias(), {categorias:[],total:0,max:1,gradiente:''});
  assert.deepEqual(prepararPeriodos().valores, []);
});
