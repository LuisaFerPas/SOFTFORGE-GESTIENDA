import React, { useState, useEffect } from 'react';
import { 
  BarChart2, 
  TrendingUp, 
  DollarSign, 
  ShoppingBag, 
  Wallet, 
  AlertTriangle,
  LoaderCircle,
  FileSpreadsheet,
  Download
} from 'lucide-react';
import { useAuth } from '../../../compartido/contexto/AuthContext';
import { ResumenCaja } from './componentes/ResumenCaja';
import { ListadoPagosDia } from './componentes/ListadoPagosDia';
import { consultarDesempenioProductos, consultarVentasPorPeriodo, consultarResumenFinanciero } from '../servicios/estadisticasService';
import { descargarVentas } from '../../reportes/servicios/exportacionesService';
import { formatCOP } from '../../inventario/utilidades/formatoMoneda.js';
import { GraficasVentas } from './componentes/GraficasVentas.jsx';
import './estadisticasAvanzadas.css';
import { MobileDetailCard, CampoDetalle } from '../../../compartido/componentes/MobileDetailCard';
import './estadisticasEntrega.css';

export function EstadisticasPage() {
  const { isAdmin } = useAuth();
  const [periodoSeleccionado, setPeriodoSeleccionado] = useState('MES');
  const [seccionActiva, setSeccionActiva] = useState('ventas');
  const [reintentosFinanciero, setReintentosFinanciero] = useState(0);

  // GES-513: descarga del reporte de ventas del período seleccionado.
  const [descargandoFormato, setDescargandoFormato] = useState(null);
  const [errorDescarga, setErrorDescarga] = useState('');

  const manejarDescargaVentas = async (formato) => {
    setDescargandoFormato(formato);
    setErrorDescarga('');
    try {
      await descargarVentas(periodoSeleccionado, formato);
    } catch (error) {
      setErrorDescarga(error?.message || 'No se pudo generar el archivo. Intenta de nuevo.');
    } finally {
      setDescargandoFormato(null);
    }
  };

  const [financiero, setFinanciero] = useState(null);
  const [cargandoFinanciero, setCargandoFinanciero] = useState(false);
  const [errorFinanciero, setErrorFinanciero] = useState('');

  useEffect(() => {
    if (!isAdmin || !['financiero', 'graficas'].includes(seccionActiva)) return;
    let vigente = true;
    setCargandoFinanciero(true);
    setErrorFinanciero('');
    consultarResumenFinanciero(periodoSeleccionado)
      .then(respuesta => { if (vigente) setFinanciero(respuesta.data); })
      .catch(error => { if (vigente) setErrorFinanciero(error.message || 'No se pudo cargar el resumen financiero.'); })
      .finally(() => { if (vigente) setCargandoFinanciero(false); });
    return () => { vigente = false; };
  }, [isAdmin, seccionActiva, periodoSeleccionado, reintentosFinanciero]);

  const [ventasComparadas, setVentasComparadas] = useState([]);
  const [cargandoComparacion, setCargandoComparacion] = useState(false);
  useEffect(() => {
    if (!isAdmin || seccionActiva !== 'graficas') return;
    let vigente = true;
    setCargandoComparacion(true);
    Promise.all(['DIA', 'SEMANA', 'MES', 'AÑO'].map(periodo =>
      consultarVentasPorPeriodo(periodo).then(respuesta => ({ periodo, total: Number(respuesta?.data?.totalVentas) || 0 }))
    )).then(datos => { if (vigente) setVentasComparadas(datos); })
      .catch(() => { if (vigente) setVentasComparadas([]); })
      .finally(() => { if (vigente) setCargandoComparacion(false); });
    return () => { vigente = false; };
  }, [isAdmin, seccionActiva]);

  // Estados para HU-0902.4
  const [datosProductos, setDatosProductos] = useState(null);
  const [cargandoProductos, setCargandoProductos] = useState(false);
  const [errorProductos, setErrorProductos] = useState('');

  // Estados para HU-0901.4: Ventas por período
  const [datosVentas, setDatosVentas] = useState(null);
  const [cargandoVentas, setCargandoVentas] = useState(false);
  const [errorVentas, setErrorVentas] = useState('');

  // Cargar métricas de ventas cuando se activa la pestaña de ventas o cambia el período (HU-0901.4)
  useEffect(() => {
    if (seccionActiva === 'ventas') {
      cargarVentasPeriodo(periodoSeleccionado);
    }
  }, [seccionActiva, periodoSeleccionado]);

  const cargarVentasPeriodo = async (periodo) => {
    setCargandoVentas(true);
    setErrorVentas('');
    try {
      const respuesta = await consultarVentasPorPeriodo(periodo);
      setDatosVentas(respuesta?.data || null);
    } catch (err) {
      setErrorVentas(err?.message || 'Error al cargar las métricas de ventas.');
    } finally {
      setCargandoVentas(false);
    }
  };

  // Cargar datos cuando se abre la pestaña de productos
  useEffect(() => {
    if (seccionActiva === 'productos' && !datosProductos) {
      cargarDesempenioProductos();
    }
  }, [seccionActiva]);

  const cargarDesempenioProductos = async () => {
    setCargandoProductos(true);
    setErrorProductos('');
    try {
      const respuesta = await consultarDesempenioProductos();
      setDatosProductos(respuesta.data);
    } catch (err) {
      setErrorProductos(err.message || 'Error al cargar los datos.');
    } finally {
      setCargandoProductos(false);
    }
  };

  if (!isAdmin) {
    return (
      <div style={{ padding: '40px', textAlign: 'center', backgroundColor: '#FEF2F2', borderRadius: '12px', border: '1px solid #FCA5A5', margin: '20px' }}>
        <AlertTriangle size={48} style={{ color: '#DC2626', margin: '0 auto 12px auto' }} />
        <h2 style={{ color: '#991B1B', fontWeight: 700 }}>Acceso Restringido</h2>
        <p style={{ color: '#7F1D1D', fontSize: '0.95rem' }}>El módulo de estadísticas es exclusivo para Administradores.</p>
      </div>
    );
  }

  const periodos = [
    { id: 'DIA', label: 'Hoy (Día)' },
    { id: 'SEMANA', label: 'Esta Semana' },
    { id: 'MES', label: 'Este Mes' },
    { id: 'AÑO', label: 'Este Año' }
  ];

  return (
    <div className="est-page">
      <div className="panel-header est-page-header">
        <div>
          <h1 className="header-title" style={{ fontSize: '1.6rem', color: '#1F2937' }}>Don Mati — Estadísticas y Reportes</h1>
          <p style={{ color: '#6B7280', fontSize: '0.9rem', marginTop: '4px' }}>Métricas de ventas, rendimiento de catálogo, balance financiero y caja</p>
        </div>

        <div className="est-periods" role="group" aria-label="Filtrar por período">
          {periodos.map(p => (
            <button
              key={p.id}
              type="button"
              aria-pressed={periodoSeleccionado === p.id}
              onClick={() => setPeriodoSeleccionado(p.id)}
              style={{
                border: 'none', padding: '6px 12px', borderRadius: '6px', fontSize: '0.85rem', fontWeight: 600, cursor: 'pointer',
                backgroundColor: periodoSeleccionado === p.id ? '#FF6600' : 'transparent', color: periodoSeleccionado === p.id ? '#FFFFFF' : '#4B5563'
              }}
            >
              {p.label}
            </button>
          ))}
        </div>

        {seccionActiva === 'ventas' && (
          <div className="est-downloads" role="group" aria-label="Descargar reporte de ventas">
            <button
              type="button"
              className="est-download-btn est-download-btn--primary"
              onClick={() => manejarDescargaVentas('xlsx')}
              disabled={Boolean(descargandoFormato)}
              aria-busy={descargandoFormato === 'xlsx'}
            >
              {descargandoFormato === 'xlsx' ? <LoaderCircle size={16} className="pos-spin" /> : <FileSpreadsheet size={16} />}
              <span>{descargandoFormato === 'xlsx' ? 'Generando…' : 'Descargar Excel'}</span>
            </button>
            <button
              type="button"
              className="est-download-btn"
              onClick={() => manejarDescargaVentas('csv')}
              disabled={Boolean(descargandoFormato)}
              aria-busy={descargandoFormato === 'csv'}
            >
              {descargandoFormato === 'csv' ? <LoaderCircle size={16} className="pos-spin" /> : <Download size={16} />}
              <span>{descargandoFormato === 'csv' ? 'Generando…' : 'Descargar CSV'}</span>
            </button>
            {errorDescarga && <p role="alert" className="est-download-error">{errorDescarga}</p>}
          </div>
        )}
      </div>

      <div className="est-tabs" role="tablist" aria-label="Secciones de estadísticas">
        {[
          { id: 'ventas', label: 'Ventas', icon: TrendingUp },
          { id: 'productos', label: 'Productos', icon: ShoppingBag },
          { id: 'financiero', label: 'Financiero', icon: DollarSign },
          { id: 'graficas', label: 'Gráficas', icon: BarChart2 },
          { id: 'caja', label: 'Cierre de Caja', icon: Wallet }
        ].map(item => {
          const IconComponent = item.icon;
          const activa = seccionActiva === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSeccionActiva(item.id)}
              role="tab" aria-selected={activa}
              style={{
                display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 16px', fontSize: '0.9rem', fontWeight: 600, border: 'none',
                borderBottom: activa ? '3px solid #FF6600' : '3px solid transparent', backgroundColor: activa ? '#FFFDF7' : 'transparent',
                color: activa ? '#FF6600' : '#4B5563', cursor: 'pointer', borderRadius: '6px 6px 0 0', whiteSpace: 'nowrap'
              }}
            >
              <IconComponent size={17} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* HU-0901.4: Sección de Ventas por período */}
      {seccionActiva === 'ventas' && (
        <div>
          {cargandoVentas ? (
            <div style={{ textAlign: 'center', padding: '40px', color: '#6B7280' }}>
              <LoaderCircle size={32} className="pos-spin" style={{ margin: '0 auto 12px auto' }} />
              <p>Cargando métricas de ventas...</p>
            </div>
          ) : errorVentas ? (
            <div role="alert" className="est-error est-error-card">
              <strong>No fue posible cargar las ventas.</strong><p>{errorVentas}</p>
              <button type="button" onClick={() => cargarVentasPeriodo(periodoSeleccionado)}>Volver a intentar</button>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px' }}>
              <div style={{ backgroundColor: '#FFFDF7', border: '1px solid #E5E7EB', borderRadius: '12px', padding: '20px' }}>
                <div style={{ fontSize: '0.85rem', color: '#6B7280', marginBottom: '6px' }}>
                  Total Ventas ({periodos.find(p => p.id === periodoSeleccionado)?.label || periodoSeleccionado})
                </div>
                <div style={{ fontSize: '1.8rem', fontWeight: 800, color: '#059669' }}>
                  {formatCOP.format(datosVentas?.totalVentas ?? 0)}
                </div>
              </div>

              <div style={{ backgroundColor: '#FFFDF7', border: '1px solid #E5E7EB', borderRadius: '12px', padding: '20px' }}>
                <div style={{ fontSize: '0.85rem', color: '#6B7280', marginBottom: '6px' }}>
                  Transacciones Realizadas
                </div>
                <div style={{ fontSize: '1.8rem', fontWeight: 800, color: '#1F2937' }}>
                  {datosVentas?.numeroTransacciones ?? 0}
                </div>
              </div>

              <div style={{ backgroundColor: '#FFFDF7', border: '1px solid #E5E7EB', borderRadius: '12px', padding: '20px' }}>
                <div style={{ fontSize: '0.85rem', color: '#6B7280', marginBottom: '6px' }}>
                  Ticket Promedio
                </div>
                <div style={{ fontSize: '1.8rem', fontWeight: 800, color: '#FF6600' }}>
                  {formatCOP.format(datosVentas?.ticketPromedio ?? 0)}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* HU-0902.4: Sección de Productos */}
      {seccionActiva === 'productos' && (
        <div>
          {cargandoProductos ? (
            <div style={{ textAlign: 'center', padding: '40px', color: '#6B7280' }}>
              <LoaderCircle size={32} className="pos-spin" style={{ margin: '0 auto 12px auto' }} />
              <p>Cargando desempeño de productos...</p>
            </div>
          ) : errorProductos ? (
            <div role="alert" className="est-error est-error-card">
              <strong>No fue posible cargar los productos.</strong><p>{errorProductos}</p>
              <button type="button" onClick={cargarDesempenioProductos}>Volver a intentar</button>
            </div>
          ) : datosProductos ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
              
              {/* Tabla 1: TOP 10 Productos */}
              <div style={{ backgroundColor: '#FFFDF7', border: '1px solid #E5E7EB', borderRadius: '12px', padding: '20px' }}>
                <h3 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <TrendingUp size={20} color="#FF6600" /> Top 10 Productos Más Vendidos
                </h3>
                <div className="gest-table-scroll dm-desktop-only" role="region" tabIndex={0} aria-label="Desplazar tabla de productos"><table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.9rem' }}>
                  <thead>
                    <tr style={{ borderBottom: '2px solid #E5E7EB', textAlign: 'left', color: '#6B7280' }}>
                      <th style={{ padding: '10px 8px' }}>Producto</th>
                      <th style={{ padding: '10px 8px' }}>Unidades Vendidas</th>
                      <th style={{ padding: '10px 8px' }}>Ingreso Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {datosProductos.masVendidos.map((p, i) => (
                      <tr key={i} style={{ borderBottom: '1px solid #F3F4F6' }}>
                        <td style={{ padding: '10px 8px', fontWeight: 500 }}>{p.nombre}</td>
                        <td style={{ padding: '10px 8px' }}>{p.total_unidades}</td>
                        <td style={{ padding: '10px 8px', color: '#059669', fontWeight: 600 }}>${p.ingreso_total}</td>
                      </tr>
                    ))}
                  </tbody>
                </table></div>
                <div className="dm-mobile-list est-mobile-table" aria-label="Productos más vendidos">
                  {datosProductos.masVendidos.map((p, i) => <MobileDetailCard key={`${p.nombre}-${i}`} indice={i}
                    titulo={p.nombre} monto={formatCOP.format(Number(p.ingreso_total) || 0)}
                    subtitulo={`${p.total_unidades} unidades vendidas`}>
                    <dl className="dm-card__fields"><CampoDetalle etiqueta="Unidades vendidas">{p.total_unidades}</CampoDetalle>
                      <CampoDetalle etiqueta="Ingreso total">{formatCOP.format(Number(p.ingreso_total) || 0)}</CampoDetalle></dl>
                  </MobileDetailCard>)}
                </div>
              </div>

              {/* Tabla 2: Ventas por Categoría */}
              <div style={{ backgroundColor: '#FFFDF7', border: '1px solid #E5E7EB', borderRadius: '12px', padding: '20px' }}>
                <h3 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <ShoppingBag size={20} color="#FF6600" /> Ventas por Categoría
                </h3>
                <div className="gest-table-scroll dm-desktop-only" role="region" tabIndex={0} aria-label="Desplazar tabla de productos"><table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.9rem' }}>
                  <thead>
                    <tr style={{ borderBottom: '2px solid #E5E7EB', textAlign: 'left', color: '#6B7280' }}>
                      <th style={{ padding: '10px 8px' }}>Categoría</th>
                      <th style={{ padding: '10px 8px' }}>Unidades</th>
                      <th style={{ padding: '10px 8px' }}>Ingreso Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {datosProductos.porCategoria.map((c, i) => (
                      <tr key={i} style={{ borderBottom: '1px solid #F3F4F6' }}>
                        <td style={{ padding: '10px 8px', fontWeight: 500 }}>{c.categoria}</td>
                        <td style={{ padding: '10px 8px' }}>{c.total_unidades}</td>
                        <td style={{ padding: '10px 8px', color: '#059669', fontWeight: 600 }}>${c.ingreso_total}</td>
                      </tr>
                    ))}
                  </tbody>
                </table></div>
                <div className="dm-mobile-list est-mobile-table" aria-label="Ventas por categorías">
                  {datosProductos.porCategoria.map((c, i) => <MobileDetailCard key={`${c.categoria}-${i}`} indice={i}
                    titulo={c.categoria || 'Sin categoría'} monto={formatCOP.format(Number(c.ingreso_total) || 0)}
                    subtitulo={`${c.total_unidades} unidades`}>
                    <dl className="dm-card__fields"><CampoDetalle etiqueta="Unidades">{c.total_unidades}</CampoDetalle>
                      <CampoDetalle etiqueta="Ingresos">{formatCOP.format(Number(c.ingreso_total) || 0)}</CampoDetalle></dl>
                  </MobileDetailCard>)}
                </div>
              </div>

              {/* Tabla 3: Alertas de Stock */}
              <div style={{ backgroundColor: '#FFFDF7', border: '1px solid #E5E7EB', borderRadius: '12px', padding: '20px' }}>
                <h3 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <AlertTriangle size={20} color="#DC2626" /> Alertas de Stock
                </h3>
                {datosProductos.alertasStock.length === 0 ? (
                  <p style={{ color: '#6B7280' }}>No hay productos con alertas de stock.</p>
                ) : (
                  <div className="gest-table-scroll dm-desktop-only" role="region" tabIndex={0} aria-label="Desplazar tabla de productos"><table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.9rem' }}>
                    <thead>
                      <tr style={{ borderBottom: '2px solid #E5E7EB', textAlign: 'left', color: '#6B7280' }}>
                        <th style={{ padding: '10px 8px' }}>Producto</th>
                        <th style={{ padding: '10px 8px' }}>Stock Actual</th>
                        <th style={{ padding: '10px 8px' }}>Mínimo</th>
                        <th style={{ padding: '10px 8px' }}>Estado</th>
                      </tr>
                    </thead>
                    <tbody>
                      {datosProductos.alertasStock.map((a, i) => (
                        <tr key={i} style={{ borderBottom: '1px solid #F3F4F6' }}>
                          <td style={{ padding: '10px 8px', fontWeight: 500 }}>{a.nombre}</td>
                          <td style={{ padding: '10px 8px' }}>{a.stock_actual}</td>
                          <td style={{ padding: '10px 8px' }}>{a.stock_minimo_alerta}</td>
                          <td style={{ padding: '10px 8px' }}>
                            <span style={{ 
                              padding: '4px 8px', borderRadius: '12px', fontSize: '0.75rem', fontWeight: 600,
                              backgroundColor: a.estado === 'AGOTADO' ? '#FEE2E2' : '#FEF3C7',
                              color: a.estado === 'AGOTADO' ? '#DC2626' : '#D97706'
                            }}>
                              {a.estado}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table></div>
                )}
                {datosProductos.alertasStock.length > 0 && (
                  <div className="dm-mobile-list est-mobile-table" aria-label="Alertas de existencias">
                    {datosProductos.alertasStock.map((a,i) => <MobileDetailCard key={`${a.nombre}-${i}`} indice={i}
                      titulo={a.nombre} estado={<span className="est-mobile-badge">{a.estado}</span>}
                      subtitulo={`Existencias: ${a.stock_actual}`}>
                      <dl className="dm-card__fields"><CampoDetalle etiqueta="Existencias actuales">{a.stock_actual}</CampoDetalle>
                        <CampoDetalle etiqueta="Mínimo configurado">{a.stock_minimo_alerta}</CampoDetalle>
                        <CampoDetalle etiqueta="Estado">{a.estado}</CampoDetalle></dl>
                    </MobileDetailCard>)}
                  </div>
                )}
              </div>

            </div>
          ) : null}
        </div>
      )}

      {seccionActiva === 'financiero' && (
        <section aria-label="Resumen financiero" className="est-finance">
          {cargandoFinanciero ? <p role="status">Cargando información financiera…</p> :
           errorFinanciero ? <div role="alert" className="est-error est-error-card"><strong>No fue posible cargar el resumen financiero.</strong><p>{errorFinanciero}</p><button type="button" onClick={() => setReintentosFinanciero(v => v + 1)}>Volver a intentar</button></div> : financiero ? <>
            <div className="est-finance-cards">
              <div className="est-panel"><span>Ingresos brutos</span><strong>{formatCOP.format(financiero.ingresosBrutos)}</strong></div>
              <div className="est-panel"><span>Costos estimados</span><strong>{formatCOP.format(financiero.costoProductos)}</strong></div>
              <div className="est-panel"><span>Utilidad bruta estimada</span><strong>{formatCOP.format(financiero.utilidadEstimada)}</strong></div>
            </div>
            <p className="est-hint">{financiero.advertencia}</p>
            <div className="est-panel est-table-wrap"><h3>Desglose por categoría</h3>
              {financiero.porCategoria.length ? <><table className="dm-desktop-only"><thead><tr><th>Categoría</th><th>Ingresos</th><th>Costos</th><th>Utilidad estimada</th></tr></thead>
              <tbody>{financiero.porCategoria.map(c => <tr key={c.categoria}><th scope="row">{c.categoria}</th><td>{formatCOP.format(c.ingresos)}</td><td>{formatCOP.format(c.costos)}</td><td>{formatCOP.format(c.utilidad)}</td></tr>)}</tbody></table>
                <div className="dm-mobile-list est-mobile-table" aria-label="Balance por categoría">
                  {financiero.porCategoria.map((c,i) => <MobileDetailCard key={`${c.categoria}-${i}`} indice={i}
                    titulo={c.categoria} monto={formatCOP.format(c.utilidad)} subtitulo={`Ingresos: ${formatCOP.format(c.ingresos)}`}>
                    <dl className="dm-card__fields">
                      <CampoDetalle etiqueta="Ingresos">{formatCOP.format(c.ingresos)}</CampoDetalle>
                      <CampoDetalle etiqueta="Costos">{formatCOP.format(c.costos)}</CampoDetalle>
                      <CampoDetalle etiqueta="Utilidad estimada">{formatCOP.format(c.utilidad)}</CampoDetalle>
                    </dl>
                  </MobileDetailCard>)}
                </div></>
              : <p>No hay ventas en el período seleccionado.</p>}</div>
          </> : <p>No hay datos disponibles.</p>}
        </section>
      )}

      {seccionActiva === 'graficas' && (
        <GraficasVentas financiero={financiero} cargando={cargandoFinanciero} error={errorFinanciero}
          ventasComparadas={ventasComparadas} cargandoComparacion={cargandoComparacion}
          onReintentar={() => { setSeccionActiva('ventas'); requestAnimationFrame(() => setSeccionActiva('graficas')); }} />
      )}

      {seccionActiva === 'caja' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div style={{ backgroundColor: '#FFFDF7', border: '1px solid #E5E7EB', borderRadius: '12px', padding: '24px' }}>
            <h3 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '8px' }}>Resumen de Caja Diaria</h3>
            <ResumenCaja />
          </div>

          <div style={{ backgroundColor: '#FFFDF7', border: '1px solid #E5E7EB', borderRadius: '12px', padding: '24px' }}>
            <ListadoPagosDia />
          </div>
        </div>
      )}
    </div>
  );
}

export default EstadisticasPage;