'use strict';
// Sin dependencias de Electron; testeable en Node.js.
function elegirEjecutable({ isPackaged, execPath }) {
  if (isPackaged) {
    if (typeof execPath !== 'string' || !execPath.trim()) throw new Error('No se conoce la ubicación del ejecutable Electron');
    return { comando: execPath, runAsNode: true };
  }
  return { comando: process.env.GESTIENDA_NODE_BIN || 'node', runAsNode: false };
}
function entornoServidor(heredado, opciones, runAsNode) {
  const env = { ...heredado, ...opciones };
  delete env.ELECTRON_RUN_AS_NODE;
  delete env.NODE_OPTIONS;
  if (runAsNode) env.ELECTRON_RUN_AS_NODE = '1';
  return env;
}
function resumirLog(salida, max = 1900) {
  if (typeof salida !== 'string') return '';
  const texto = salida.trim();
  if (!texto) return '';
  return texto.length > max ? `…${texto.slice(-max)}` : texto;
}
module.exports = { elegirEjecutable, entornoServidor, resumirLog };
