/**
 * Garantiza que la vista de un comprobante no se caiga si una respuesta
 * antigua/incompleta omite la lista de productos. Nunca inventa líneas.
 */
export function obtenerItemsFactura(factura) {
  if (!Array.isArray(factura?.items)) return [];
  return factura.items.filter(item => item !== null && typeof item === 'object' && !Array.isArray(item));
}

/**
 * Solo permite enviar un comprobante real, emitido y con detalle cargado.
 * No modificar el estado ni generar nuevos consecutivos para imprimir.
 */
export function facturaListaParaImprimir(factura) {
  return factura?.estado === 'EMITIDA' && obtenerItemsFactura(factura).length > 0;
}
