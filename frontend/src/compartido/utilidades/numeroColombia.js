/** Formato de entrada de números para Colombia. Nunca formatear códigos de barras ni SKU. */
export function mostrarNumeroColombia(valor) {
  if (valor === '' || valor === null || valor === undefined) return '';
  const texto = String(valor);
  if (!/^\d+(?:\.\d*)?$/.test(texto)) return texto;
  const [entero, fraccion] = texto.split('.');
  const miles = entero.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return fraccion === undefined ? miles : `${miles},${fraccion}`;
}

/**
 * Convierte 20.000 y 20.000,50 a los valores internos 20000 y 20000.50.
 * Reconoce también 20000.50 al pegar desde Excel, sin aceptar exponentes.
 * Retorna { valido, valor, error }; los límites se aplican ANTES de enviar a la API.
 */
export function leerNumeroColombia(entrada, { maxDigitos = 12, decimales = 0, maximo, puntosSonMiles = false } = {}) {
  const texto = String(entrada ?? '').trim().replace(/[\s\u00A0\u202F]/g, '');
  if (!texto) return { valido: true, valor: '', error: '' };
  if (!/^[0-9.,]+$/.test(texto)) {
    return { valido: false, valor: '', error: 'Solo se permiten números positivos y separadores válidos.' };
  }
  if ((texto.match(/,/g) || []).length > 1) {
    return { valido: false, valor: '', error: 'Utiliza una sola coma para los decimales.' };
  }
  let entero = texto;
  let fraccion;
  if (texto.includes(',')) {
    if (decimales === 0) return { valido: false, valor: '', error: 'Este campo solo admite números enteros.' };
    const partes = texto.split(',');
    [entero, fraccion] = partes;
    if (entero.includes('.') && !/^\d{1,3}(?:\.\d{3})+$/.test(entero)) {
      return { valido: false, valor: '', error: 'Los puntos deben separar grupos de tres cifras.' };
    }
    entero = entero.replace(/\./g, '');
  } else if (texto.includes('.')) {
    if (puntosSonMiles && /^\d[\d.]*$/.test(texto)) {
      // Si ya había puntos de miles, borrar un dígito no debe convertir 20.00 en 20,00.
      entero = texto.replace(/\./g, '');
    } else if (/^\d{1,3}(?:\.\d{3})+$/.test(texto)) {
      entero = texto.replace(/\./g, '');
    } else if (decimales > 0 && /^\d+\.\d*$/.test(texto)) {
      [entero, fraccion] = texto.split('.');
    } else {
      return { valido: false, valor: '', error: decimales > 0 ? 'Formato inválido: usa coma para los decimales.' : 'Utiliza puntos solo para separar miles.' };
    }
  }
  if (!entero) entero = '0';
  if (!/^\d+$/.test(entero) || (fraccion !== undefined && !/^\d*$/.test(fraccion))) {
    return { valido: false, valor: '', error: 'Número inválido.' };
  }
  if (entero.length > maxDigitos) {
    return { valido: false, valor: '', error: `Máximo ${maxDigitos} dígitos en la parte entera.` };
  }
  if (fraccion !== undefined && fraccion.length > decimales) {
    return { valido: false, valor: '', error: `Máximo ${decimales} decimales.` };
  }
  const sinCeros = entero.replace(/^0+(?=\d)/, '');
  const valor = fraccion === undefined ? sinCeros : `${sinCeros}.${fraccion}`;
  const numero = Number(valor);
  if (!Number.isFinite(numero) || !Number.isSafeInteger(Number(sinCeros))) {
    return { valido: false, valor: '', error: 'El número es demasiado grande.' };
  }
  if (maximo !== undefined && maximo !== null && maximo !== '' && Number.isFinite(Number(maximo)) && numero > Number(maximo)) {
    return { valido: false, valor: '', error: `El máximo permitido es ${mostrarNumeroColombia(String(maximo))}.` };
  }
  return { valido: true, valor, error: '' };
}
