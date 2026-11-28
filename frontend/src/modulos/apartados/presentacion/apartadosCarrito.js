// Carrito de reservas: funciones puras sin efectos sobre SQLite ni el inventario.
export const dineroApartados = (numero) => new Intl.NumberFormat('es-CO', {
  style: 'currency', currency: 'COP', maximumFractionDigits: 0
}).format(Number(numero) || 0);

export const normalizarBusqueda = (texto) => String(texto ?? '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es').trim();

// Conserva ceros iniciales de EAN, UPC y códigos internos.
export function normalizarCodigo(texto) {
  return String(texto ?? '').replace(/[\r\n\t]+$/g, '').trim().toUpperCase();
}

export function productoCatalogo(producto) {
  const precioVentaUnitario = Number(producto?.precioVentaUnitario ?? producto?.precio_venta_unitario);
  const stockCrudo = producto?.stockActual ?? producto?.stock_actual;
  const stockActual = stockCrudo == null ? null : Number(stockCrudo);
  return {
    id: Number(producto?.id),
    nombre: String(producto?.nombre ?? ''),
    codigoInterno: String(producto?.codigoInterno ?? producto?.codigo_interno ?? ''),
    codigoBarras: String(producto?.codigoBarras ?? producto?.codigo_barras ?? ''),
    categoria: String(producto?.categoria ?? 'General'),
    precioVentaUnitario,
    stockActual: stockActual === null ? null : (Number.isFinite(stockActual) ? Math.max(0, Math.trunc(stockActual)) : 0),
    activo: producto?.activo !== false && producto?.activo !== 0 && producto?.activo !== '0'
  };
}

export function buscarEnCatalogo(catalogo, busqueda) {
  const consulta = normalizarBusqueda(busqueda);
  return catalogo.filter((p) => p.activo && normalizarBusqueda([
    p.nombre, p.codigoInterno, p.codigoBarras, p.categoria
  ].join(' ')).includes(consulta));
}

export function resolverProductoPorCodigo(catalogo, codigo) {
  const buscado = normalizarCodigo(codigo);
  if (!buscado) return null;
  const coincidencias = catalogo.filter((p) => p.activo && (
    normalizarCodigo(p.codigoBarras) === buscado || normalizarCodigo(p.codigoInterno) === buscado
  ));
  // Nunca elegir arbitrariamente un producto cuando dos comparten el mismo código.
  if (coincidencias.length > 1) throw new Error('Hay productos con el mismo código. Corrige el catálogo en Inventario.');
  return coincidencias[0] || null;
}

function verificarProducto(p) {
  if (!Number.isSafeInteger(p.id) || p.id <= 0 || !p.activo ||
      !Number.isFinite(p.precioVentaUnitario) || p.precioVentaUnitario <= 0 ||
      !p.nombre.trim()) {
    throw new Error('El producto no está disponible para apartar. Revisa su precio y estado.');
  }
}

function verificarCantidad(cantidad) {
  const n = Number(cantidad);
  if (!Number.isSafeInteger(n) || n <= 0 || n > 100000) {
    throw new Error('La cantidad debe ser un entero entre 1 y 100.000.');
  }
  return n;
}

export function agregarAlApartado(actual, producto, cantidad = 1) {
  const p = productoCatalogo(producto);
  verificarProducto(p);
  const unidades = verificarCantidad(cantidad);
  const existente = actual.find((item) => item.id === p.id);
  const nuevoTotal = (existente?.cantidad ?? 0) + unidades;
  verificarCantidad(nuevoTotal);
  if (p.stockActual !== null && nuevoTotal > p.stockActual) {
    throw new Error(`Solo hay ${p.stockActual} unidades disponibles de ${p.nombre}.`);
  }
  // La consulta más reciente prevalece sobre una tarjeta previamente seleccionada.
  return existente
    ? actual.map((item) => item.id === p.id ? { ...item, ...p, cantidad: nuevoTotal } : item)
    : [...actual, { ...p, cantidad: unidades }];
}

export function ajustarCantidadApartado(actual, productoId, cantidad) {
  const unidades = verificarCantidad(cantidad);
  if (!actual.some((item) => item.id === productoId)) throw new Error('El producto ya no está en la reserva.');
  return actual.map((item) => {
    if (item.id !== productoId) return item;
    if (item.stockActual !== null && unidades > item.stockActual) {
      throw new Error(`Solo hay ${item.stockActual} unidades disponibles de ${item.nombre}.`);
    }
    return { ...item, cantidad: unidades };
  });
}

export function quitarDelApartado(actual, productoId) {
  return actual.filter((item) => item.id !== productoId);
}

export function resumenApartado(items, abono) {
  const total = items.reduce((suma, item) => suma + item.precioVentaUnitario * item.cantidad, 0);
  const recibido = Number(abono);
  return {
    unidades: items.reduce((suma, item) => suma + item.cantidad, 0),
    total,
    abono: Number.isFinite(recibido) ? recibido : 0,
    saldo: Math.max(0, total - (Number.isFinite(recibido) ? recibido : 0))
  };
}

export function validarNuevaReserva({ clienteNombre, telefono = '', carrito = [], abonoInicial }) {
  const nombre = String(clienteNombre ?? '').replace(/\s+/g, ' ').trim();
  if (nombre.length < 1 || nombre.length > 150) return 'Escribe el nombre del cliente (máximo 150 caracteres).';
  if (String(telefono ?? '').trim().length > 30) return 'El teléfono es demasiado largo.';
  if (!Array.isArray(carrito) || !carrito.length) return 'Agrega al menos un producto.';
  const ids = new Set();
  for (const item of carrito) {
    try { verificarProducto(productoCatalogo(item)); verificarCantidad(item.cantidad); }
    catch (e) { return e.message; }
    if (ids.has(item.id)) return 'El carrito contiene un producto repetido. Recarga el catálogo.';
    ids.add(item.id);
    if (item.stockActual !== null && item.cantidad > item.stockActual) {
      return `No hay suficientes existencias de ${item.nombre}.`;
    }
  }
  const { total } = resumenApartado(carrito, abonoInicial);
  if (!Number.isSafeInteger(total) || total <= 0) return 'El total supera el límite permitido o no es válido.';
  if (String(abonoInicial ?? '').trim() === '') return 'Indica el abono inicial.';
  const abono = Number(abonoInicial);
  if (!Number.isSafeInteger(abono) || abono <= 0 || abono > total) {
    return `El abono debe ser un valor entero entre $1 y ${dineroApartados(total)}.`;
  }
  return null;
}
