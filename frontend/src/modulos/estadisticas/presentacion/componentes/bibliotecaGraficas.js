/**
 * Mini biblioteca de normalización para gráficas de Gestienda.
 * Sin dependencias pesadas, sin CDN, compatible con React + Vite y operación offline.
 * Nunca genera barras o porcentajes con NaN/Infinity ni inventa ventas.
 */
export const COLORES_GRAFICAS = Object.freeze([
  '#c65305', '#855024', '#176b57', '#235e98', '#8b4c88', '#746214', '#46515e'
]);

export function numeroGrafica(valor) {
  const n = Number(valor);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/** Solo incluye categorías con ingresos positivos, con máximo de 7 segmentos. */
export function prepararCategorias(filas) {
  const fuente = Array.isArray(filas) ? filas : [];
  const porNombre = new Map();
  for (const fila of fuente) {
    if (!fila || typeof fila !== 'object') continue;
    const nombre = String(fila.categoria ?? 'Sin categoría').trim().slice(0, 100) || 'Sin categoría';
    const ingresos = numeroGrafica(fila.ingresos);
    if (!ingresos) continue;
    porNombre.set(nombre, (porNombre.get(nombre) || 0) + ingresos);
  }
  const ordenadas = [...porNombre.entries()].sort((a, b) => b[1] - a[1]);
  const visibles = ordenadas.slice(0, 6);
  const restantes = ordenadas.slice(6).reduce((s, [,v]) => s+v, 0);
  if (restantes) visibles.push(['Otras categorías', restantes]);
  const total = visibles.reduce((s, [,v]) => s + v, 0);
  if (!Number.isFinite(total) || total <= 0) return { categorias: [], total: 0, max: 1, gradiente: '' };
  let acumulado = 0;
  const categorias = visibles.map(([categoria, ingresos], i) => {
    const inicio = acumulado / total * 100;
    acumulado += ingresos;
    const fin = i === visibles.length-1 ? 100 : acumulado / total * 100;
    return { categoria, ingresos, porcentaje: Math.round(ingresos / total * 100),
      inicio, fin, color: COLORES_GRAFICAS[i % COLORES_GRAFICAS.length] };
  });
  const gradiente = categorias.map(c => `${c.color} ${c.inicio}% ${c.fin}%`).join(', ');
  return { categorias, total, max: Math.max(1, ...categorias.map(c=>c.ingresos)), gradiente };
}

export function prepararPeriodos(filas) {
  const periodos = new Set(['DIA', 'SEMANA', 'MES', 'AÑO']);
  const nombres = { DIA: 'Hoy', SEMANA: 'Últimos 7 días', MES: 'Este mes', AÑO: 'Este año' };
  const valores = (Array.isArray(filas) ? filas : [])
    .filter(fila => fila && periodos.has(fila.periodo))
    .map(fila => ({ periodo: fila.periodo, etiqueta: nombres[fila.periodo], total: numeroGrafica(fila.total) }));
  const max = Math.max(1, ...valores.map(v=>v.total));
  return { valores, max, hayVentas: valores.some(v=>v.total > 0) };
}
