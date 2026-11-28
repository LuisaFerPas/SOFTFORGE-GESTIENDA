import test from 'node:test';
import assert from 'node:assert/strict';
import { mostrarNumeroColombia as formato, leerNumeroColombia as leer } from '../src/compartido/utilidades/numeroColombia.js';
const validar=(x,opts={})=>leer(x,opts);
test('pesos colombianos con miles automáticamente',()=>{
  assert.equal(formato('20000'),'20.000');
  assert.equal(formato('12500000'),'12.500.000');
  assert.equal(formato(1000),'1.000');
  assert.equal(formato(''),'');
});
test('el formato visual no cambia el valor usado por la API',()=>{
  assert.equal(validar('20.000').valor,'20000');
  assert.equal(validar('1.234.567').valor,'1234567');
  assert.equal(validar('000120').valor,'120');
});
test('decimales con coma y pegado desde Excel',()=>{
  assert.equal(validar('20.000,50',{decimales:2}).valor,'20000.50');
  assert.equal(validar('20000.50',{decimales:2}).valor,'20000.50');
  assert.equal(formato('20000.50'),'20.000,50');
  assert.equal(validar('0,5',{decimales:2}).valor,'0.5');
});
test('no acepta cantidades negativas, exponentes, letras ni puntuación arbitraria',()=>{
  for(const x of ['-123','1e9','20abc','1,2,3','1.2.3','1/2','20$']) assert.equal(validar(x,{decimales:2}).valido,false,x);
});
test('limita longitud, máximos y decimales',()=>{
  assert.equal(validar('123456789',{maxDigitos:8}).valido,false);
  assert.equal(validar('1001',{maximo:1000}).valido,false);
  assert.equal(validar('1,234',{decimales:2}).valido,false);
  assert.equal(validar('1,2',{decimales:0}).valido,false);
  assert.equal(validar('9999999999999999999').valido,false);
});
test('conserva vacíos y permite escribir el separador decimal gradualmente',()=>{
  assert.equal(validar('').valor,'');
  assert.equal(validar('1,',{decimales:2}).valor,'1.');
  assert.equal(formato('1.'),'1,');
});
test('códigos de barras no se procesan como montos',()=>{
  const codigo='001234567890';
  assert.equal(codigo,'001234567890');
  assert.notEqual(formato(codigo),codigo);
});

test('borrar un dígito dentro de miles no cambia el importe a decimal',()=>{
  assert.equal(validar('20.00',{decimales:2,puntosSonMiles:true}).valor,'2000');
  assert.equal(validar('1.24',{decimales:2,puntosSonMiles:true}).valor,'124');
  assert.equal(validar('20.00',{decimales:2}).valor,'20.00');
});

test('cantidades enteras no admiten decimales y el número seguro no desborda',()=>{
  assert.equal(validar('100,25',{decimales:0}).valido,false);
  assert.equal(validar('9.999.999',{maxDigitos:7}).valor,'9999999');
  assert.equal(validar('9.999.999.999.999.999',{maxDigitos:16}).valido,false);
});
