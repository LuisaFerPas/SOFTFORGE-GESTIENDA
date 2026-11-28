const { contextBridge, ipcRenderer } = require('electron');
const argumento = process.argv.find(a => a.startsWith('--gestienda-local-port='));
const port = Number(argumento?.split('=')[1]);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('Puerto de escritorio inválido.');
contextBridge.exposeInMainWorld('gestiendaDesktop', Object.freeze({
  apiBaseUrl: `http://127.0.0.1:${port}/api`,
  listarImpresoras: () => ipcRenderer.invoke('gestienda:list-printers'),
  imprimirFactura: (opciones = {}) => ipcRenderer.invoke('gestienda:print-invoice', { impresora: opciones.impresora || '' })
}));
