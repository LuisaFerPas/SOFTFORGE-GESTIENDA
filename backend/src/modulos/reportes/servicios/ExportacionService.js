import ExcelJS from 'exceljs';

const PERIODOS_VALIDOS = ['DIA', 'SEMANA', 'MES', 'AÑO'];
const FORMATOS_VALIDOS = ['xlsx', 'csv'];

const TIPOS_CONTENIDO = {
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  csv: 'text/csv; charset=utf-8'
};

/**
 * GES-513: genera los reportes de ventas, inventario y apartados en Excel/CSV.
 * Reutiliza EstadisticasService para calcular el inicio del período (UTC-5),
 * de modo que los totales coincidan con la vista de Estadísticas.
 */
export class ExportacionService {
  constructor(db, estadisticasService) {
    this.db = db;
    this.estadisticasService = estadisticasService;
  }

  async generarVentas(periodo = 'MES', formato = 'xlsx') {
    const periodoNormalizado = this.normalizarPeriodo(periodo);
    const formatoNormalizado = this.normalizarFormato(formato);

    const resumenPeriodo = await this.estadisticasService.consultarVentasPorPeriodo(periodoNormalizado);
    const fechaInicio = resumenPeriodo.fechaInicio;

    const filas = this.db.prepare(`
      SELECT
        COALESCE(f.consecutivo, '') AS consecutivo,
        strftime('%Y-%m-%d %H:%M:%S', s.created_at, '-5 hours') AS fecha_local,
        COALESCE(u.username, '') AS vendedor,
        COALESCE(f.nombre_cliente, 'Consumidor Final') AS cliente,
        COALESCE(p.nombre, '') AS producto,
        COALESCE(p.categoria, '') AS categoria,
        si.cantidad AS cantidad,
        si.precio_unitario AS precio_unitario,
        si.subtotal AS subtotal,
        s.medio_pago AS medio_pago
      FROM sale_items si
      JOIN sales s ON s.id = si.venta_id
      LEFT JOIN products p ON p.id = si.producto_id
      LEFT JOIN facturas f ON f.venta_id = s.id AND f.estado = 'EMITIDA'
      LEFT JOIN users u ON u.id = s.usuario_id
      WHERE date(s.created_at, '-5 hours') >= ?
        AND COALESCE(s.estado, 'COMPLETADA') <> 'ANULADA'
      ORDER BY s.created_at ASC, s.id ASC, si.id ASC
    `).all(fechaInicio);

    const porMedioPago = this.db.prepare(`
      SELECT medio_pago, COUNT(*) AS transacciones, COALESCE(SUM(total), 0) AS total
      FROM sales
      WHERE date(created_at, '-5 hours') >= ?
        AND COALESCE(estado, 'COMPLETADA') <> 'ANULADA'
      GROUP BY medio_pago
      ORDER BY medio_pago ASC
    `).all(fechaInicio).map(fila => ({
      medioPago: fila.medio_pago,
      transacciones: Number(fila.transacciones) || 0,
      total: this.redondear(fila.total)
    }));

    const resumen = {
      periodo: periodoNormalizado,
      fechaInicio,
      totalVentas: Number(resumenPeriodo.totalVentas) || 0,
      numeroTransacciones: Number(resumenPeriodo.numeroTransacciones) || 0,
      ticketPromedio: Number(resumenPeriodo.ticketPromedio) || 0,
      porMedioPago
    };

    const columnas = [
      { clave: 'consecutivo', titulo: 'Consecutivo', tipo: 'texto' },
      { clave: 'fecha_local', titulo: 'Fecha y hora (UTC-5)', tipo: 'texto' },
      { clave: 'vendedor', titulo: 'Vendedor', tipo: 'texto' },
      { clave: 'cliente', titulo: 'Cliente', tipo: 'texto' },
      { clave: 'producto', titulo: 'Producto', tipo: 'texto' },
      { clave: 'categoria', titulo: 'Categoría', tipo: 'texto' },
      { clave: 'cantidad', titulo: 'Cantidad', tipo: 'entero' },
      { clave: 'precio_unitario', titulo: 'Precio unitario', tipo: 'moneda' },
      { clave: 'subtotal', titulo: 'Subtotal', tipo: 'moneda' },
      { clave: 'medio_pago', titulo: 'Medio de pago', tipo: 'texto' }
    ];

    const nombreArchivo = this.nombreArchivo('ventas', periodoNormalizado, formatoNormalizado);

    if (formatoNormalizado === 'csv') {
      return this.respuestaCSV(columnas, filas, nombreArchivo);
    }
    return this.respuestaXLSXVentas(columnas, filas, resumen, nombreArchivo);
  }

  async generarInventario(formato = 'xlsx') {
    const formatoNormalizado = this.normalizarFormato(formato);

    const filas = this.db.prepare(`
      SELECT
        codigo_interno,
        COALESCE(codigo_barras, '') AS codigo_barras,
        nombre,
        categoria,
        COALESCE(subcategoria, '') AS subcategoria,
        COALESCE(marca, '') AS marca,
        COALESCE(costo_compra, 0) AS costo_compra,
        COALESCE(precio_venta_unitario, 0) AS precio_venta_unitario,
        COALESCE(stock_actual, 0) AS stock_actual,
        COALESCE(stock_minimo_alerta, 0) AS stock_minimo_alerta
      FROM products
      WHERE activo = 1
      ORDER BY categoria ASC, nombre ASC
    `).all().map(fila => ({
      ...fila,
      estado: Number(fila.stock_actual) <= 0
        ? 'AGOTADO'
        : Number(fila.stock_actual) <= Number(fila.stock_minimo_alerta)
          ? 'STOCK BAJO'
          : 'DISPONIBLE'
    }));

    const resumen = filas.reduce((acumulado, fila) => ({
      productos: acumulado.productos + 1,
      unidades: acumulado.unidades + Number(fila.stock_actual || 0),
      valorCosto: acumulado.valorCosto + Number(fila.stock_actual || 0) * Number(fila.costo_compra || 0),
      valorVenta: acumulado.valorVenta + Number(fila.stock_actual || 0) * Number(fila.precio_venta_unitario || 0)
    }), { productos: 0, unidades: 0, valorCosto: 0, valorVenta: 0 });

    const columnas = [
      { clave: 'codigo_interno', titulo: 'Código interno', tipo: 'texto' },
      { clave: 'codigo_barras', titulo: 'Código de barras', tipo: 'texto' },
      { clave: 'nombre', titulo: 'Nombre', tipo: 'texto' },
      { clave: 'categoria', titulo: 'Categoría', tipo: 'texto' },
      { clave: 'subcategoria', titulo: 'Subcategoría', tipo: 'texto' },
      { clave: 'marca', titulo: 'Marca', tipo: 'texto' },
      { clave: 'costo_compra', titulo: 'Costo de compra', tipo: 'moneda' },
      { clave: 'precio_venta_unitario', titulo: 'Precio de venta', tipo: 'moneda' },
      { clave: 'stock_actual', titulo: 'Stock actual', tipo: 'entero' },
      { clave: 'stock_minimo_alerta', titulo: 'Stock mínimo', tipo: 'entero' },
      { clave: 'estado', titulo: 'Estado', tipo: 'texto' }
    ];

    const resumenLineas = [
      ['TOTAL PRODUCTOS', resumen.productos, 'entero'],
      ['UNIDADES EN STOCK', resumen.unidades, 'entero'],
      ['VALOR INVENTARIO (COSTO)', this.redondear(resumen.valorCosto), 'moneda'],
      ['VALOR INVENTARIO (VENTA)', this.redondear(resumen.valorVenta), 'moneda']
    ];

    const nombreArchivo = this.nombreArchivo('inventario', null, formatoNormalizado);

    if (formatoNormalizado === 'csv') {
      return this.respuestaCSV(columnas, filas, nombreArchivo);
    }
    return this.respuestaXLSX(columnas, filas, resumenLineas, 'Inventario', nombreArchivo);
  }

  async generarApartados(formato = 'xlsx') {
    const formatoNormalizado = this.normalizarFormato(formato);

    const filas = this.db.prepare(`
      SELECT
        codigo,
        cliente_nombre,
        COALESCE(cliente_telefono, '') AS cliente_telefono,
        COALESCE(total_productos, 0) AS total_productos,
        COALESCE(saldo_pendiente, 0) AS saldo_pendiente,
        strftime('%Y-%m-%d %H:%M:%S', fecha_creacion, '-5 hours') AS fecha_creacion,
        COALESCE(fecha_limite, '') AS fecha_limite,
        estado
      FROM apartados
      WHERE estado = 'ACTIVO'
      ORDER BY fecha_creacion ASC, id ASC
    `).all().map(fila => {
      const total = Number(fila.total_productos) || 0;
      const saldo = Number(fila.saldo_pendiente) || 0;
      return {
        ...fila,
        abonado: this.redondear(total - saldo)
      };
    });

    const resumen = filas.reduce((acumulado, fila) => ({
      total: acumulado.total + Number(fila.total_productos || 0),
      abonado: acumulado.abonado + Number(fila.abonado || 0),
      saldo: acumulado.saldo + Number(fila.saldo_pendiente || 0)
    }), { total: 0, abonado: 0, saldo: 0 });

    const columnas = [
      { clave: 'codigo', titulo: 'Código', tipo: 'texto' },
      { clave: 'cliente_nombre', titulo: 'Cliente', tipo: 'texto' },
      { clave: 'cliente_telefono', titulo: 'Teléfono', tipo: 'texto' },
      { clave: 'total_productos', titulo: 'Total', tipo: 'moneda' },
      { clave: 'abonado', titulo: 'Abonado', tipo: 'moneda' },
      { clave: 'saldo_pendiente', titulo: 'Saldo pendiente', tipo: 'moneda' },
      { clave: 'fecha_creacion', titulo: 'Fecha de creación (UTC-5)', tipo: 'texto' },
      { clave: 'fecha_limite', titulo: 'Fecha límite', tipo: 'texto' },
      { clave: 'estado', titulo: 'Estado', tipo: 'texto' }
    ];

    const resumenLineas = [
      ['TOTAL APARTADOS ACTIVOS', filas.length, 'entero'],
      ['TOTAL APARTADO', this.redondear(resumen.total), 'moneda'],
      ['TOTAL ABONADO', this.redondear(resumen.abonado), 'moneda'],
      ['SALDO PENDIENTE', this.redondear(resumen.saldo), 'moneda']
    ];

    const nombreArchivo = this.nombreArchivo('apartados', null, formatoNormalizado);

    if (formatoNormalizado === 'csv') {
      return this.respuestaCSV(columnas, filas, nombreArchivo);
    }
    return this.respuestaXLSX(columnas, filas, resumenLineas, 'Apartados activos', nombreArchivo);
  }

  normalizarPeriodo(periodo) {
    const valor = String(periodo || 'MES').toUpperCase().trim();
    const normalizado = valor === 'ANIO' ? 'AÑO' : valor;
    if (!PERIODOS_VALIDOS.includes(normalizado)) {
      throw new RangeError('El período debe ser DIA, SEMANA, MES o AÑO.');
    }
    return normalizado;
  }

  normalizarFormato(formato) {
    const valor = String(formato || 'xlsx').toLowerCase().trim();
    if (!FORMATOS_VALIDOS.includes(valor)) {
      throw new RangeError('El formato debe ser xlsx o csv.');
    }
    return valor;
  }

  nombreArchivo(reporte, periodo, formato) {
    const fecha = this.fechaHoyLocal();
    const partes = [reporte];
    if (periodo) partes.push(periodo.replace('Ñ', 'N'));
    partes.push(fecha);
    return `${partes.join('_')}.${formato}`;
  }

  fechaHoyLocal() {
    const fila = this.db.prepare("SELECT date('now', '-5 hours') AS fecha").get();
    return fila?.fecha || new Date().toISOString().slice(0, 10);
  }

  redondear(valor) {
    return Math.round(((Number(valor) || 0) + Number.EPSILON) * 100) / 100;
  }

  /**
   * Neutraliza la inyección de fórmulas en celdas de texto.
   * Los valores numéricos no se alteran.
   */
  neutralizarCelda(valor) {
    if (valor === null || valor === undefined) return '';
    const texto = String(valor);
    return /^[=+\-@]/.test(texto) ? `'${texto}` : texto;
  }

  valorCSV(valor, tipo) {
    if (valor === null || valor === undefined || valor === '') return '';
    if (tipo === 'texto') {
      return `"${this.neutralizarCelda(valor).replace(/"/g, '""')}"`;
    }
    const numero = Number(valor);
    if (!Number.isFinite(numero)) return '';
    if (tipo === 'entero') return String(Math.trunc(numero));
    return numero.toFixed(2).replace('.', ',');
  }

  respuestaCSV(columnas, filas, nombreArchivo) {
    const lineas = [];
    lineas.push(columnas.map(columna => `"${columna.titulo.replace(/"/g, '""')}"`).join(';'));

    for (const fila of filas) {
      lineas.push(columnas.map(columna => this.valorCSV(fila[columna.clave], columna.tipo)).join(';'));
    }

    const csv = `\uFEFF${lineas.join('\r\n')}\r\n`;
    return {
      buffer: Buffer.from(csv, 'utf8'),
      contentType: TIPOS_CONTENIDO.csv,
      nombreArchivo
    };
  }

  async respuestaXLSXVentas(columnas, filas, resumen, nombreArchivo) {
    const libro = new ExcelJS.Workbook();
    libro.creator = 'Gestienda';
    libro.created = new Date();

    const hoja = this.hojaConEncabezado(libro, 'Ventas', columnas);
    this.agregarFilas(hoja, columnas, filas);

    const hojaResumen = libro.addWorksheet('Resumen');
    hojaResumen.columns = [
      { header: 'Concepto', key: 'concepto', width: 32 },
      { header: 'Valor', key: 'valor', width: 18 }
    ];
    hojaResumen.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    hojaResumen.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFF6600' } };

    hojaResumen.addRow({ concepto: 'Período', valor: resumen.periodo });
    hojaResumen.addRow({ concepto: 'Fecha de inicio (UTC-5)', valor: resumen.fechaInicio });
    hojaResumen.addRow({ concepto: 'Total vendido', valor: resumen.totalVentas });
    hojaResumen.addRow({ concepto: 'Transacciones', valor: resumen.numeroTransacciones });
    hojaResumen.addRow({ concepto: 'Ticket promedio', valor: resumen.ticketPromedio });
    hojaResumen.addRow([]);
    hojaResumen.addRow({ concepto: 'Totales por medio de pago', valor: '' }).font = { bold: true };
    for (const item of resumen.porMedioPago) {
      hojaResumen.addRow({ concepto: item.medioPago, valor: item.total });
    }
    for (let i = 2; i <= hojaResumen.rowCount; i += 1) {
      const celda = hojaResumen.getRow(i).getCell(2);
      if (typeof celda.value === 'number') celda.numFmt = '#,##0.00';
    }

    return this.cerrarLibro(libro, nombreArchivo);
  }

  async respuestaXLSX(columnas, filas, resumenLineas, nombreHoja, nombreArchivo) {
    const libro = new ExcelJS.Workbook();
    libro.creator = 'Gestienda';
    libro.created = new Date();

    const hoja = this.hojaConEncabezado(libro, nombreHoja, columnas);
    this.agregarFilas(hoja, columnas, filas);

    const hojaResumen = libro.addWorksheet('Resumen');
    hojaResumen.columns = [
      { header: 'Concepto', key: 'concepto', width: 32 },
      { header: 'Valor', key: 'valor', width: 18 }
    ];
    hojaResumen.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    hojaResumen.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFF6600' } };
    for (const [etiqueta, valor, tipo] of resumenLineas) {
      const fila = hojaResumen.addRow({ concepto: etiqueta });
      fila.getCell(2).value = tipo === 'texto'
        ? (valor === null || valor === undefined ? '' : String(valor))
        : Number(valor) || 0;
      fila.getCell(2).numFmt = tipo === 'moneda' ? '#,##0.00' : '#,##0';
    }

    return this.cerrarLibro(libro, nombreArchivo);
  }

  hojaConEncabezado(libro, nombreHoja, columnas) {
    const hoja = libro.addWorksheet(nombreHoja);
    hoja.columns = columnas.map(columna => ({
      header: columna.titulo,
      key: columna.clave,
      width: Math.min(Math.max(columna.titulo.length + 4, 14), 40)
    }));

    const encabezado = hoja.getRow(1);
    encabezado.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    encabezado.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFF6600' } };
    encabezado.alignment = { vertical: 'middle' };
    hoja.views = [{ state: 'frozen', ySplit: 1 }];
    return hoja;
  }

  agregarFilas(hoja, columnas, filas) {
    for (const fila of filas) {
      const filaHoja = hoja.addRow({});
      columnas.forEach((columna, indice) => {
        const celda = filaHoja.getCell(indice + 1);
        const valor = fila[columna.clave];
        if (columna.tipo === 'texto') {
          celda.value = valor === null || valor === undefined ? '' : String(valor);
          celda.numFmt = '@';
        } else {
          const numero = Number(valor);
          celda.value = Number.isFinite(numero) ? numero : 0;
          celda.numFmt = columna.tipo === 'moneda' ? '#,##0.00' : '#,##0';
        }
      });
    }
  }

  async cerrarLibro(libro, nombreArchivo) {
    const buffer = await libro.xlsx.writeBuffer();
    return {
      buffer: Buffer.from(buffer),
      contentType: TIPOS_CONTENIDO.xlsx,
      nombreArchivo
    };
  }
}
