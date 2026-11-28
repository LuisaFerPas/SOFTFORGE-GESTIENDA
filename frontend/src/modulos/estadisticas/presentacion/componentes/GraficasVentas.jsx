import React from 'react';
import { formatCOP } from '../../../inventario/utilidades/formatoMoneda.js';
import { COLORES_GRAFICAS, prepararCategorias, prepararPeriodos } from './bibliotecaGraficas.js';
import '../estadisticasAvanzadas.css';

const dinero = valor => formatCOP.format(valor);

function Barra({ etiqueta, valor, max, color, id }) {
  const porcentaje = max > 0 ? Math.min(100, valor / max * 100) : 0;
  return (
    <div className="est-bar-row" key={id}>
      <div className="est-bar-top"><strong>{etiqueta}</strong><span>{dinero(valor)}</span></div>
      <div className="est-bar-track" role="meter" aria-label={`Ingresos de ${etiqueta}`} aria-valuemin={0}
           aria-valuemax={max} aria-valuenow={valor}>
        <div className="est-bar-fill" style={{width:`${porcentaje}%`, background:color}} />
      </div>
    </div>
  );
}

/** Gráficas sin conectividad externa, diseñadas para móvil y escritorio. */
export function GraficasVentas({ financiero, cargando, error, onReintentar,
  ventasComparadas = [], cargandoComparacion = false }) {
  if (cargando) return <div className="est-estado" role="status" aria-live="polite">Cargando gráficas…</div>;
  if (error) return <div className="est-estado est-error" role="alert">
    <strong>No se pudieron cargar las gráficas.</strong>
    <p>{error}</p><button type="button" onClick={onReintentar}>Volver a intentar</button>
  </div>;

  const categorias = prepararCategorias(financiero?.porCategoria);
  const periodos = prepararPeriodos(ventasComparadas);

  if (!categorias.categorias.length && !periodos.hayVentas && !cargandoComparacion) {
    return <div className="est-estado" role="status">
      <strong>Aún no hay ventas registradas para mostrar en gráficas.</strong>
      <p>Registra una venta o selecciona otro período. No se inventan datos para completar las gráficas.</p>
    </div>;
  }

  return <div className="est-chart-grid">
    <section className="est-panel">
      <h3>Ventas por período</h3>
      <p className="est-hint">Ingresos acumulados hoy, últimos siete días, este mes y este año. Estos períodos se superponen.</p>
      {cargandoComparacion ? <p role="status">Consultando períodos…</p> : periodos.hayVentas ?
        <div aria-label="Ventas acumuladas por período">
          {periodos.valores.map((v, i) => <Barra key={v.periodo} id={v.periodo} etiqueta={v.etiqueta}
            valor={v.total} max={periodos.max} color={COLORES_GRAFICAS[i % COLORES_GRAFICAS.length]} />)}
        </div> : <p>Sin ventas acumuladas por período. Comprueba los datos o vuelve a intentar.</p>}
    </section>
    <section className="est-panel">
      <h3>Ventas por categoría</h3>
      <p className="est-hint">Ingresos por categoría para el período seleccionado.</p>
      {categorias.categorias.length ? <div aria-label="Ventas por categoría">
        {categorias.categorias.map(c => <Barra key={c.categoria} id={c.categoria}
          etiqueta={c.categoria} valor={c.ingresos} max={categorias.max} color={c.color}/>)}
      </div> : <p>Sin ventas por categoría en este período.</p>}
    </section>
    <section className="est-panel">
      <h3>Distribución de ventas por categoría</h3>
      <p className="est-hint">Participación de cada categoría en los ingresos.</p>
      {categorias.categorias.length ?
        <div className="est-donut-layout">
          <div className="est-donut" role="img"
            aria-label={`Distribución de ${categorias.categorias.length} categorías`}
            style={{ background: `conic-gradient(${categorias.gradiente})` }}>
            <div className="est-donut-hole"><small>Total</small><strong>{dinero(categorias.total)}</strong></div>
          </div>
          <ul className="est-legend">
            {categorias.categorias.map(c => <li key={c.categoria}>
              <span className="est-legend-dot" style={{background:c.color}} />
              <span>{c.categoria}</span><strong>{c.porcentaje}%</strong>
            </li>)}
          </ul>
        </div>
        : <p>La distribución aparecerá cuando existan ingresos en las categorías.</p>}
    </section>
  </div>;
}
