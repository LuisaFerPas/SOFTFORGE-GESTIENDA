import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { obtenerItemsFactura, facturaListaParaImprimir } from '../src/modulos/ventas/presentacion/detalleFacturaSeguro.js';

const base = new URL('../src/modulos/ventas/presentacion/', import.meta.url);

test('factura sin items no provoca una excepción al preparar su vista', () => {
  assert.deepEqual(obtenerItemsFactura({ estado: 'EMITIDA', consecutivo: 'F-0006' }), []);
  assert.deepEqual(obtenerItemsFactura({ items: null }), []);
  assert.deepEqual(obtenerItemsFactura(undefined), []);
  assert.deepEqual(obtenerItemsFactura({ items: {} }), []);
});

test('conserva ítems reales sin fabricar productos', () => {
  const item = { productoId: 10, nombre: 'Brillo labial', cantidad: 2, subtotal: 13000 };
  assert.deepEqual(obtenerItemsFactura({ items: [null, item, 42] }), [item]);
});

test('permite imprimir solo facturas emitidas con productos cargados', () => {
  const factura = { estado: 'EMITIDA', items: [{ nombre: 'Producto A' }] };
  assert.equal(facturaListaParaImprimir(factura), true);
  assert.equal(facturaListaParaImprimir({ ...factura, estado: 'ANULADA' }), false);
  assert.equal(facturaListaParaImprimir({ ...factura, items: undefined }), false);
});

test('Historial integra el control de impresión y usa datos seguros', () => {
  const source = fs.readFileSync(new URL('HistorialFacturasPage.jsx', base), 'utf8');
  assert.match(source, /obtenerItemsFactura\(factura\)/);
  assert.match(source, /facturaListaParaImprimir\(factura\)/);
  assert.doesNotMatch(source, /factura\.items\.map\(/);
  assert.match(source, /Sin detalle de productos|No se cargó el detalle de productos/);
});

test('CSS de impresión quita los límites de altura que recortan el ticket', () => {
  const source = fs.readFileSync(new URL('HistorialFacturasPage.css', base), 'utf8');
  assert.match(source, /GESTIENDA_TICKET_PRINT_FIX_V1/);
  assert.match(source, /@media print[\s\S]*?\.fh-modal-body[\s\S]*?overflow:\s*visible\s*!important/);
  assert.match(source, /body > #root \{ display:none !important; \}/);
});
