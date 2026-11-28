const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const raiz = path.join(__dirname,'../..');
test('Electron usa aislamiento y deshabilita Node en la interfaz', () => {
 const main = fs.readFileSync(path.join(raiz,'desktop/main.cjs'),'utf8');
 assert.match(main,/contextIsolation: true, nodeIntegration: false, sandbox: true/);
 assert.match(main,/silent: false/);
 assert.match(main,/GESTIENDA_BIND_HOST: '127.0.0.1'/);
});
test('API usa dirección de puerto dinámico del escritorio', () => {
 const api = fs.readFileSync(path.join(raiz,'frontend/src/compartido/servicios/apiCliente.js'),'utf8');
 assert.match(api,/gestiendaDesktop\?\.apiBaseUrl/);
});
test('Facturas no se emiten de nuevo al imprimir', () => {
 const ui = fs.readFileSync(path.join(raiz,'frontend/src/modulos/ventas/presentacion/HistorialFacturasPage.jsx'),'utf8');
 assert.match(ui,/ControlImpresionComprobante/);
 assert.match(ui,/ControlImpresionComprobante permitido=/);
});
