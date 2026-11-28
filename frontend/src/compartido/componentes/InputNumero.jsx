import { forwardRef, useLayoutEffect, useRef, useState } from 'react';
import { leerNumeroColombia, mostrarNumeroColombia } from '../utilidades/numeroColombia.js';

/**
 * Sustituto controlado de input[type=number]. Estado externo siempre SIN separadores,
 * para compatibilidad con Number(valor), servicios y SQLite.
 * Mantiene foco y posición aproximada del cursor al agregar puntos.
 */
export const InputNumero = forwardRef(function InputNumero({
  value = '', onChange, type: _type, step, min, max, maxDigits = 12,
  decimales, inputMode: _inputMode, maxLength: _maxLength,
  onBlur, onKeyDown, style, title, ...props
}, refExterna) {
  const inputRef = useRef(null);
  const cursorRef = useRef(null);
  const [aviso, setAviso] = useState('');
  const dec = decimales === undefined
    ? (step && /^\d*\.\d+$/.test(String(step)) ? Math.min(2, String(step).split('.')[1].length) : 0)
    : decimales;
  const mostrado = mostrarNumeroColombia(value);
  useLayoutEffect(() => {
    const pendiente = cursorRef.current;
    const el = inputRef.current;
    if (pendiente === null || !el || document.activeElement !== el) return;
    cursorRef.current = null;
    let i = 0, digitos = 0;
    for (; i < el.value.length && digitos < pendiente; i++) {
      if (/\d/.test(el.value[i])) digitos++;
    }
    try { el.setSelectionRange(i, i); } catch { /* lector o navegador sin selección */ }
  }, [mostrado]);

  function procesar(evento) {
    const original = evento.currentTarget.value;
    const seleccion = evento.currentTarget.selectionStart ?? original.length;
    // No convertir 1,50 en 150 si el usuario eliminó accidentalmente solo la coma.
    if (mostrado.includes(',') && !original.includes(',')
        && String(evento.nativeEvent?.inputType || '').startsWith('delete')
        && original.replace(/[.,]/g, '') === mostrado.replace(/[.,]/g, '')) {
      setAviso('Para cambiar los decimales, selecciona el importe y escríbelo de nuevo.');
      return;
    }
    const resultado = leerNumeroColombia(original, {
      maxDigitos: maxDigits, decimales: dec, maximo: max,
      puntosSonMiles: mostrado.includes('.') && original.includes('.') && !original.includes(',')
        && evento.nativeEvent?.inputType !== 'insertFromPaste'
    });
    if (!resultado.valido) { setAviso(resultado.error); return; }
    cursorRef.current = (original.slice(0, seleccion).match(/\d/g) || []).length;
    setAviso('');
    // Contrato compatible con los onChange actuales que leen evento.target.value.
    onChange?.({ target: { value: resultado.valor, name: props.name, id: props.id }, currentTarget: { value: resultado.valor } });
  }

  const numero = value === '' || value === undefined || value === null ? NaN : Number(value);
  const fueraDeMinimo = Number.isFinite(numero) && min !== undefined && numero < Number(min);
  const fueraDeMaximo = Number.isFinite(numero) && max !== undefined && numero > Number(max);
  return <input
    {...props}
    ref={(nodo) => {
      inputRef.current = nodo;
      if (typeof refExterna === 'function') refExterna(nodo);
      else if (refExterna) refExterna.current = nodo;
    }}
    type="text"
    inputMode={dec > 0 ? 'decimal' : 'numeric'}
    autoComplete="off"
    value={mostrado}
    maxLength={Math.max(1, maxDigits + Math.floor((maxDigits - 1) / 3) + (dec > 0 ? dec + 1 : 0))}
    onChange={procesar}
    onBlur={onBlur}
    onKeyDown={onKeyDown}
    aria-invalid={props['aria-invalid'] || fueraDeMinimo || fueraDeMaximo || Boolean(aviso)}
    title={aviso || (fueraDeMinimo ? `Mínimo ${min}` : fueraDeMaximo ? `Máximo ${max}` : title)}
    style={{ fontVariantNumeric: 'tabular-nums', ...style, ...(aviso ? { borderColor: '#dc2626', outlineColor: '#dc2626' } : {}) }}
  />;
});
