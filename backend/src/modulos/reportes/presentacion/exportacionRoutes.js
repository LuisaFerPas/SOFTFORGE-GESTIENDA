import { Router } from 'express';
import { verifyToken, requireRole } from '../../usuarios/presentacion/authMiddleware.js';

/**
 * GES-513: rutas de exportación a Excel/CSV, exclusivas del Administrador.
 */
export function crearExportacionRoutes(exportacionController) {
  const router = Router();

  router.use(verifyToken, requireRole(['ADMINISTRADOR']));

  router.get('/ventas', (req, res) => exportacionController.descargarVentas(req, res));
  router.get('/inventario', (req, res) => exportacionController.descargarInventario(req, res));
  router.get('/apartados', (req, res) => exportacionController.descargarApartados(req, res));

  return router;
}
