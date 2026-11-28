import { useEffect, useState } from 'react';
import { Printer } from 'lucide-react';
import './ControlImpresionComprobante.css';

/**
 * Emite una orden de impresión del comprobante ya existente.
 * No vuelve a registrar factura ni modifica datos del servidor.
 * En navegador conserva window.print(); en Electron usa el diálogo nativo de Windows.
 */
export function ControlImpresionComprobante({ permitido }) {
  const escritorio = typeof window !== 'undefined' && typeof window.gestiendaDesktop?.imprimirFactura === 'function';
  const [impresoras, setImpresoras] = useState([]);
  const [seleccionada, setSeleccionada] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [mensaje, setMensaje] = useState('');

  useEffect(() => {
    if (!escritorio) return undefined;
    let activo = true;
    window.gestiendaDesktop.listarImpresoras()
      .then(lista => { if (activo) setImpresoras(Array.isArray(lista) ? lista : []); })
      .catch(() => { if (activo) setMensaje('No se pudo consultar las impresoras. Windows permitirá escoger una en el diálogo.'); });
    return () => { activo = false; };
  }, [escritorio]);

  async function imprimir() {
    if (!permitido || enviando) return;
    setMensaje('');
    if (!escritorio) {
      window.print();
      return;
    }
    setEnviando(true);
    try {
      const resultado = await window.gestiendaDesktop.imprimirFactura({ impresora: seleccionada });
      if (!resultado?.accepted) throw new Error(resultado?.message || 'Windows no aceptó el trabajo de impresión.');
      setMensaje('Trabajo enviado al controlador. Verifica que el comprobante haya salido físicamente.');
    } catch (error) {
      setMensaje(error?.message || 'No se pudo enviar el ticket. Revisa la impresora en Windows.');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="gi-printer-control">
      {escritorio && impresoras.length > 0 && (
        <label className="gi-printer-control__label">
          Impresora
          <select value={seleccionada} onChange={e => setSeleccionada(e.target.value)} aria-label="Seleccionar impresora Windows">
            <option value="">Predeterminada de Windows</option>
            {impresoras.map(p => <option key={p.name} value={p.name}>{p.displayName || p.name}</option>)}
          </select>
        </label>
      )}
      <button type="button" className="fh-btn fh-btn--primary" onClick={imprimir} disabled={!permitido || enviando}>
        <Printer size={18} /> {enviando ? 'Enviando…' : 'Imprimir comprobante'}
      </button>
      {mensaje && <span className="gi-printer-control__mensaje" role="status">{mensaje}</span>}
    </div>
  );
}
