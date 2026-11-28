const { test } = require('node:test');
const assert = require('node:assert/strict');
const { nombreImpresora, validarImpresora } = require('../printContract.cjs');
test('permite seleccionar una impresora de Windows publicada por el sistema', () => {
 assert.equal(validarImpresora('DIG-E200I', [{name:'DIG-E200I'}]), 'DIG-E200I');
});
test('permite predeterminada sin nombre', () => {
 assert.equal(validarImpresora('', []), '');
});
test('rechaza nombre inyectado o inexistente', () => {
 assert.throws(() => nombreImpresora('DIG\nmaliciosa'));
 assert.throws(() => validarImpresora('inventada', [{name:'DIG-E200I'}]));
});
