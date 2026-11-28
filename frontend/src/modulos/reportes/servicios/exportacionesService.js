import { apiDescargar } from '../../../compartido/servicios/apiCliente.js';

/**
 * GES-513: descargas de reportes en Excel/CSV.
 * Las funciones devuelven el nombre del archivo y disparan la descarga del navegador,
 * que también funciona en Electron y en el celular.
 */

export function construirUrlVentas(periodo = 'MES', formato = 'xlsx') {
  return `/exportaciones/ventas?periodo=${encodeURIComponent(periodo)}&formato=${encodeURIComponent(formato)}`;
}

export function construirUrlInventario(formato = 'xlsx') {
  return `/exportaciones/inventario?formato=${encodeURIComponent(formato)}`;
}

export function construirUrlApartados(formato = 'xlsx') {
  return `/exportaciones/apartados?formato=${encodeURIComponent(formato)}`;
}

export async function descargarVentas(periodo = 'MES', formato = 'xlsx') {
  const { blob, nombreArchivo } = await apiDescargar(construirUrlVentas(periodo, formato));
  guardarBlob(blob, nombreArchivo);
  return nombreArchivo;
}

export async function descargarInventario(formato = 'xlsx') {
  const { blob, nombreArchivo } = await apiDescargar(construirUrlInventario(formato));
  guardarBlob(blob, nombreArchivo);
  return nombreArchivo;
}

export async function descargarApartados(formato = 'xlsx') {
  const { blob, nombreArchivo } = await apiDescargar(construirUrlApartados(formato));
  guardarBlob(blob, nombreArchivo);
  return nombreArchivo;
}

export function guardarBlob(blob, nombreArchivo) {
  if (typeof document === 'undefined' || typeof URL === 'undefined' || !URL.createObjectURL) return;
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombreArchivo || 'reporte-gestienda';
  enlace.rel = 'noopener';
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
