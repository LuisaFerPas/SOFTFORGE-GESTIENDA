// Solo datos simples cruzan el puente IPC. Nunca se acepta HTML desde React.
'use strict';
function nombreImpresora(value) {
  if (typeof value !== 'string') return '';
  if (value.length > 180 || /[\x00-\x1f]/.test(value)) throw new Error('Nombre de impresora no válido.');
  return value;
}
function validarImpresora(nombre, disponibles) {
  const limpio = nombreImpresora(nombre);
  if (limpio && !disponibles.some(p => p.name === limpio)) throw new Error('La impresora seleccionada ya no está disponible.');
  return limpio;
}
module.exports = { nombreImpresora, validarImpresora };
