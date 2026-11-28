import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Focus, LoaderCircle, ScanBarcode, SearchX } from 'lucide-react';
import { normalizarCodigo } from './apartadosCarrito.js';

/** Lector tipo teclado USB. Enter o botón Buscar, serializados y sin perder ceros iniciales. */
export function LectorApartados({ onEscanear, deshabilitado = false }) {
  const [valor, setValor] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [error, setError] = useState('');
  const [procesando, setProcesando] = useState(false);
  const pendienteRef = useRef(false);
  const inputRef = useRef(null);

  useEffect(() => {
    function tecla(evento) {
      if (evento.key !== 'F8' || evento.ctrlKey || evento.altKey || evento.metaKey || deshabilitado) return;
      evento.preventDefault();
      inputRef.current?.focus();
      inputRef.current?.select();
    }
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [deshabilitado]);

  async function buscar() {
    const codigo = normalizarCodigo(inputRef.current?.value ?? valor);
    if (pendienteRef.current || deshabilitado) return;
    if (!codigo) { setError('Escanea o escribe un código antes de buscar.'); inputRef.current?.focus(); return; }
    if (codigo.length > 100) { setError('El código es demasiado largo (máximo 100 caracteres).'); return; }
    pendienteRef.current = true;
    setProcesando(true);
    setError('');
    setMensaje('');
    try {
      await onEscanear(codigo);
      setValor('');
      setMensaje(`Código ${codigo} agregado. Listo para el siguiente.`);
    } catch (e) {
      setError(e?.message || 'No se pudo buscar el producto.');
    } finally {
      pendienteRef.current = false;
      setProcesando(false);
      inputRef.current?.focus();
    }
  }

  return (
    <section className="apx-scanner" aria-label="Lector de códigos de barras">
      <div className="apx-scanner-title"><ScanBarcode size={19} aria-hidden="true" />
        <strong>Lector de códigos</strong><span>USB o manual · <kbd>F8</kbd> para enfocar</span></div>
      <div className="apx-scanner-row">
        <input ref={inputRef} type="text" value={valor} maxLength={110} disabled={deshabilitado}
          inputMode="text" autoComplete="off" spellCheck={false} aria-label="Código de barras o código interno"
          placeholder="Escanea el producto y pulsa Enter" onChange={(e) => { setValor(e.target.value); setError(''); setMensaje(''); }}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void buscar(); } }} />
        <button type="button" className="apx-scanner-find" disabled={deshabilitado || procesando} onClick={() => void buscar()}>
          {procesando ? <LoaderCircle size={17} className="apx-spin"/> : <ScanBarcode size={17}/>}<span>{procesando ? 'Buscando' : 'Agregar'}</span>
        </button>
        <button type="button" className="apx-scanner-focus" disabled={deshabilitado} aria-label="Enfocar lector" title="Enfocar lector (F8)"
          onClick={() => { inputRef.current?.focus(); inputRef.current?.select(); }}><Focus size={19}/></button>
      </div>
      {error ? <p className="apx-scanner-error" role="alert"><SearchX size={16}/>{error}</p> :
        mensaje ? <p className="apx-scanner-ok" role="status"><CheckCircle2 size={16}/>{mensaje}</p> :
        <p className="apx-scanner-hint">Los lectores USB configurados como teclado envían el código y Enter. También puedes escribirlo manualmente.</p>}
    </section>
  );
}
