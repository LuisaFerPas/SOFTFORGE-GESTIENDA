/**
 * GES-513: controlador de exportaciones (solo Administrador).
 */
export class ExportacionController {
  constructor(exportacionService) {
    this.exportacionService = exportacionService;
  }

  async descargarVentas(req, res) {
    return this.responder(
      res,
      () => this.exportacionService.generarVentas(req.query.periodo || 'MES', req.query.formato || 'xlsx'),
      'No se pudo generar el reporte de ventas.'
    );
  }

  async descargarInventario(req, res) {
    return this.responder(
      res,
      () => this.exportacionService.generarInventario(req.query.formato || 'xlsx'),
      'No se pudo generar el reporte de inventario.'
    );
  }

  async descargarApartados(req, res) {
    return this.responder(
      res,
      () => this.exportacionService.generarApartados(req.query.formato || 'xlsx'),
      'No se pudo generar el reporte de apartados.'
    );
  }

  async responder(res, generar, mensajeError) {
    try {
      const { buffer, contentType, nombreArchivo } = await generar();
      res.status(200);
      res.setHeader('Content-Type', contentType);
      res.setHeader('Content-Disposition', this.disposicion(nombreArchivo));
      res.setHeader('Content-Length', buffer.length);
      return res.send(buffer);
    } catch (error) {
      if (error instanceof RangeError) {
        return res.status(400).json({ success: false, message: error.message });
      }
      console.error('Error en ExportacionController:', error);
      return res.status(500).json({ success: false, message: mensajeError });
    }
  }

  disposicion(nombreArchivo) {
    const ascii = nombreArchivo
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^\x20-\x7E]/g, '_');
    return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(nombreArchivo)}`;
  }
}
