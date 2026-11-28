const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { elegirEjecutable, entornoServidor, resumirLog } = require('../backendLauncher.cjs');

test('desarrollo usa Node del sistema, no el ejecutable gráfico Electron', () => {
  assert.deepEqual(elegirEjecutable({ isPackaged:false, execPath:'electron.exe' }), { comando:'node', runAsNode:false });
});
test('versión instalada usa el runtime interno de Electron', () => {
  assert.deepEqual(elegirEjecutable({ isPackaged:true, execPath:'Gestienda.exe' }), { comando:'Gestienda.exe', runAsNode:true });
});
test('entorno para Node local no hereda el modo gráfico ni opciones no controladas', () => {
  const env = entornoServidor({ ELECTRON_RUN_AS_NODE:'1', NODE_OPTIONS:'--bad-flag', PATH:'C:\\Tools' }, { PORT:'1234' }, false);
  assert.equal(env.ELECTRON_RUN_AS_NODE,undefined);
  assert.equal(env.NODE_OPTIONS,undefined);
  assert.equal(env.PATH,'C:\\Tools');
  assert.equal(env.PORT,'1234');
});
test('modo instalado activa ELECTRON_RUN_AS_NODE', () => {
  const env = entornoServidor({}, { PORT:'1234' }, true);
  assert.equal(env.ELECTRON_RUN_AS_NODE,'1');
});
test('mensaje de error muestra solo el final del registro', () => {
  assert.equal(resumirLog('abcdefghijklmnopqrstuvwxyz',7),'…tuvwxyz');
  assert.equal(resumirLog('    '),'');
});
test('el paquete de Windows incluye el nuevo archivo de arranque', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(__dirname,'..','package.json'),'utf8'));
  assert.ok(pkg.build.files.includes('backendLauncher.cjs'));
});
