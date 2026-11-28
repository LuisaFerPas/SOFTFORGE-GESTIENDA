import React, { useState } from 'react';
import { 
  PlusCircle, 
  Clock, 
  Search, CircleHelp, X, Download, LoaderCircle, FileSpreadsheet
} from 'lucide-react';
import { useAuth } from '../../../compartido/contexto/AuthContext';
import { ListaApartadosActivos } from './ListaApartadosActivos';
import { CrearApartadoModal } from './CrearApartadoModal';
import { descargarApartados } from '../../reportes/servicios/exportacionesService';
import './apartadosResponsive.css';

export function ApartadosPage() {
  const { user } = useAuth();
  const esAdmin = user?.role === 'ADMINISTRADOR';
  const [tabActiva, setTabActiva] = useState('activos');
  const [filtroBusqueda, setFiltroBusqueda] = useState('');
  const [mostrarAyudaListado, setMostrarAyudaListado] = useState(false);
  const [refresh, setRefresh] = useState(0); // Para recargar la lista
  const [descargandoFormato, setDescargandoFormato] = useState(null);
  const [errorDescarga, setErrorDescarga] = useState('');

  const manejarDescargaApartados = async (formato) => {
    setDescargandoFormato(formato);
    setErrorDescarga('');
    try {
      await descargarApartados(formato);
    } catch (error) {
      setErrorDescarga(error?.message || 'No se pudo generar el archivo. Intenta de nuevo.');
    } finally {
      setDescargandoFormato(null);
    }
  };

  const handleApartadoCreado = () => {
    setRefresh(prev => prev + 1);
    setTabActiva('activos'); // Redirigir a pestaña Activos
  };

  return (
    <div className="apartados-container apartados-page">
      <div className="panel-header apartados-page-header">
        <div>
          <h1 className="header-title">
            Don Mati — Apartados
          </h1>
          <p style={{ color: '#6B7280', fontSize: '0.9rem', marginTop: '4px' }}>
            Control de separados con abonos parciales y reserva de mercancía
          </p>
        </div>
        {esAdmin && (
          <div className="apartados-header-actions">
            <button
              type="button"
              className="apartados-header-action-btn"
              onClick={() => manejarDescargaApartados('xlsx')}
              disabled={Boolean(descargandoFormato)}
              aria-busy={descargandoFormato === 'xlsx'}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                padding: '10px 16px',
                borderRadius: '12px',
                border: 'none',
                backgroundColor: '#FF6600',
                color: '#FFFFFF',
                fontWeight: 700,
                fontSize: '0.88rem',
                cursor: descargandoFormato ? 'progress' : 'pointer',
                opacity: descargandoFormato ? 0.65 : 1,
                boxShadow: '0 0 5px rgba(255, 102, 0, 0.3)'
              }}
            >
              {descargandoFormato === 'xlsx' ? <LoaderCircle size={18} className="pos-spin" /> : <FileSpreadsheet size={18} />}
              <span>{descargandoFormato === 'xlsx' ? 'Generando…' : 'Descargar Excel'}</span>
            </button>
            <button
              type="button"
              className="apartados-header-action-btn"
              onClick={() => manejarDescargaApartados('csv')}
              disabled={Boolean(descargandoFormato)}
              aria-busy={descargandoFormato === 'csv'}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                padding: '10px 16px',
                borderRadius: '12px',
                border: '1.5px solid #D4A373',
                backgroundColor: '#FFFDF7',
                color: '#532009',
                fontWeight: 700,
                fontSize: '0.88rem',
                cursor: descargandoFormato ? 'progress' : 'pointer',
                opacity: descargandoFormato ? 0.65 : 1
              }}
            >
              {descargandoFormato === 'csv' ? <LoaderCircle size={18} className="pos-spin" /> : <Download size={18} />}
              <span>{descargandoFormato === 'csv' ? 'Generando…' : 'Descargar CSV'}</span>
            </button>
          </div>
        )}
      </div>

      <div className="apartados-tabs" role="tablist" aria-label="Secciones de apartados">
        <button
          type="button"
          role="tab"
          aria-selected={tabActiva === 'activos'}
          onClick={() => setTabActiva('activos')}
          style={{
            display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 18px', fontSize: '0.95rem', fontWeight: 600,
            border: 'none', borderBottom: tabActiva === 'activos' ? '3px solid #FF6600' : '3px solid transparent',
            backgroundColor: tabActiva === 'activos' ? '#FFFDF7' : 'transparent', color: tabActiva === 'activos' ? '#FF6600' : '#4B5563',
            cursor: 'pointer', transition: 'all 0.2s ease', borderRadius: '6px 6px 0 0'
          }}
        >
          <Clock size={18} />
          <span>Apartados Activos</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={tabActiva === 'nuevo'}
          onClick={() => setTabActiva('nuevo')}
          style={{
            display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 18px', fontSize: '0.95rem', fontWeight: 600,
            border: 'none', borderBottom: tabActiva === 'nuevo' ? '3px solid #FF6600' : '3px solid transparent',
            backgroundColor: tabActiva === 'nuevo' ? '#FFFDF7' : 'transparent', color: tabActiva === 'nuevo' ? '#FF6600' : '#4B5563',
            cursor: 'pointer', transition: 'all 0.2s ease', borderRadius: '6px 6px 0 0'
          }}
        >
          <PlusCircle size={18} />
          <span>Nuevo Apartado</span>
        </button>
      </div>

      {tabActiva === 'activos' && (
        <div>
          <div className="apx-list-toolbar">
            <button type="button" aria-expanded={mostrarAyudaListado} onClick={() => setMostrarAyudaListado(v=>!v)}>
              <CircleHelp size={17}/> {mostrarAyudaListado ? 'Ocultar guía' : 'Ayuda para apartados'}
            </button>
          </div>
          {mostrarAyudaListado && <div className="apx-list-help" role="note">
            <strong>Gestión de apartados activos</strong>
            <p><b>Registrar abono:</b> añade un pago parcial o liquida el saldo. <b>Ver detalles:</b> consulta productos y pagos en móvil.
              <b> Cancelar apartado:</b> libera las unidades reservadas y es irreversible; el historial se conserva.</p>
          </div>}
          <div className="apartados-search-row">
            <div className="apartados-search-field">
              <Search size={18} style={{ position: 'absolute', left: '12px', top: '10px', color: '#9CA3AF' }} />
              <input
                type="search"
                aria-label="Buscar apartado por cliente o código"
                placeholder="Buscar por cliente o código AP-XXXX..."
                value={filtroBusqueda}
                onChange={(e) => setFiltroBusqueda(e.target.value)}
                style={{ width: '100%', padding: filtroBusqueda ? '9px 40px 9px 38px' : '9px 12px 9px 38px', borderRadius: '8px', border: '1px solid #D1D5DB', fontSize: '0.9rem', outline: 'none', backgroundColor: '#FFFDF7' }}
              />
              {filtroBusqueda && <button type="button" className="apx-search-clear" onClick={() => setFiltroBusqueda('')} aria-label="Limpiar búsqueda" title="Limpiar búsqueda"><X size={16}/></button>}
            </div>
          </div>

          {/* Le pasamos la key para forzar el re-render al crear un apartado */}
          <ListaApartadosActivos key={refresh} filtro={filtroBusqueda} onCrear={() => setTabActiva('nuevo')} />
        </div>
      )}

      {/* Componente para creación de apartados */}
      {tabActiva === 'nuevo' && (
        <CrearApartadoModal onCreado={handleApartadoCreado} />
      )}
      {errorDescarga && <p role="alert" style={{ color: '#DC2626', fontSize: '0.85rem', marginTop: '8px', textAlign: 'right' }}>{errorDescarga}</p>}
    </div>
  );
}

export default ApartadosPage;
