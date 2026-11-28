import express from 'express';
import path from 'node:path';
import cors from 'cors';
import { db } from './infraestructura/database/conexion.js';
import { inicializarEsquema } from './infraestructura/database/esquema.js';
import { eventBus } from './shared/EventBus.js';
import { ImpresoraTermicaAdapter } from './infraestructura/impresora/impresoraTermica.js';
import { ImpresoraMockAdapter } from './modulos/ventas/infraestructura/impresora/impresoraMock.js';
import { obtenerIpLocal } from './compartido/utilidades/red.js';

// Módulo: Usuarios & Auth
import { UsuarioRepository } from './modulos/usuarios/dominio/UsuarioRepository.js';
import { AuthService } from './modulos/usuarios/aplicacion/AuthService.js';
import { UsuarioService } from './modulos/usuarios/aplicacion/UsuarioService.js';
import { AuthController } from './modulos/usuarios/presentacion/authController.js';
import { UsuarioController } from './modulos/usuarios/presentacion/usuarioController.js';
import { crearAuthRoutes } from './modulos/usuarios/presentacion/authRoutes.js';
import { crearUsuarioRoutes } from './modulos/usuarios/presentacion/usuarioRoutes.js';

// Módulo: Inventario & Catálogo
import { ProductoRepository } from './modulos/inventario/dominio/ProductoRepository.js';
import { ProductoService } from './modulos/inventario/aplicacion/ProductoService.js';
import { StockService } from './modulos/inventario/aplicacion/StockService.js';
import { ProductoController } from './modulos/inventario/presentacion/productoController.js';
import { StockController } from './modulos/inventario/presentacion/stockController.js';
import { crearInventarioRoutes } from './modulos/inventario/presentacion/inventarioRoutes.js';

// Módulo: Ventas & Facturación
import { SQLiteVentaRepository } from './modulos/ventas/infraestructura/persistencia/SQLiteVentaRepository.js';
import { SQLiteSalidaVentaStockRepository } from './modulos/ventas/infraestructura/persistencia/SQLiteSalidaVentaStockRepository.js';
import { VentaService } from './modulos/ventas/servicios/VentaService.js';
import { FacturacionService } from './modulos/ventas/servicios/FacturacionService.js';
import { VentaController } from './modulos/ventas/presentacion/ventaController.js';
import { crearVentasRoutes } from './modulos/ventas/presentacion/ventasRoutes.js';
import { crearConsultaFacturasRoutes } from './modulos/ventas/presentacion/consultaFacturasRoutes.js';
import { crearEdicionFacturasRoutes } from './modulos/ventas/presentacion/edicionFacturasRoutes.js';

// Módulo: Apartados
import { SQLiteApartadoRepository } from './modulos/apartados/infraestructura/persistencia/SQLiteApartadoRepository.js';
import { ApartadoService } from './modulos/apartados/servicios/ApartadoService.js';
import { ApartadoController } from './modulos/apartados/presentacion/apartadoController.js';
import { crearApartadosRoutes } from './modulos/apartados/presentacion/apartadosRoutes.js';

// Módulo: Reportes & Estadísticas
import { EstadisticasService } from './modulos/reportes/servicios/EstadisticasService.js';
import { ReporteController } from './modulos/reportes/presentacion/reporteController.js';
import { crearReportesRoutes } from './modulos/reportes/presentacion/reportesRoutes.js';
import { crearTotalesCajaRoutes } from './modulos/reportes/presentacion/totalesCajaRoutes.js';
import { crearPagosRoutes } from './modulos/reportes/presentacion/pagosRoutes.js';
import { ExportacionService } from './modulos/reportes/servicios/ExportacionService.js';
import { ExportacionController } from './modulos/reportes/presentacion/ExportacionController.js';
import { crearExportacionRoutes } from './modulos/reportes/presentacion/exportacionRoutes.js';

// 1. Inicializar esquema de Base de Datos SQLite
inicializarEsquema();

export const app = express();
app.use(cors({
  origin: '*',
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  exposedHeaders: ['Content-Disposition']
}));
app.use(express.json());

app.get('/api/health', (req, res) => {
  const ipLocal = obtenerIpLocal();
  const PORT = process.env.PORT || 3000;
  const FRONTEND_PORT = process.env.GESTIENDA_SERVE_WEB_DIR ? PORT : (process.env.FRONTEND_PORT || 5173);
  res.json({
    status: 'OK',
    app: 'Gestienda Backend API Modular',
    database: 'SQLite (better-sqlite3)',
    red: {
      ipLocal,
      puerto: PORT,
      puertoFrontend: FRONTEND_PORT,
      urlMovil: `http://${ipLocal}:${FRONTEND_PORT}/`
    },
    timestamp: new Date().toISOString()
  });
});

app.get('/api/sistema/red', (req, res) => {
  const ipLocal = obtenerIpLocal();
  const PORT = process.env.PORT || 3000;
  const FRONTEND_PORT = process.env.GESTIENDA_SERVE_WEB_DIR ? PORT : (process.env.FRONTEND_PORT || 5173);
  res.json({
    success: true,
    data: {
      ipLocal,
      puerto: PORT,
      puertoFrontend: FRONTEND_PORT,
      urlPc: `http://localhost:${FRONTEND_PORT}/`,
      urlMovil: `http://${ipLocal}:${FRONTEND_PORT}/`
    }
  });
});

// Inyección de Dependencias y Enrutamiento Modular
const usuarioRepository = new UsuarioRepository(db);
const authService = new AuthService(usuarioRepository);
const usuarioService = new UsuarioService(usuarioRepository);
const authController = new AuthController(authService);
const usuarioController = new UsuarioController(usuarioService);
app.use('/api/auth', crearAuthRoutes(authController));
app.use('/api/usuarios', crearUsuarioRoutes(usuarioController));

// Módulo Inventario
const productoRepository = new ProductoRepository(db);
const productoService = new ProductoService(productoRepository);
const stockService = new StockService(productoRepository);
const productoController = new ProductoController(productoService, stockService);
const stockController = new StockController(stockService);
app.use('/api/inventario', crearInventarioRoutes(productoController, stockController));

// Módulo Ventas
// SD-116: StockService comparte la conexión SQLite con ventas, pero delega
// cada salida al adaptador sin transacciones anidadas ni doble descuento.
const salidaVentaRepository = new SQLiteSalidaVentaStockRepository(db);
const stockVentasService = new StockService(salidaVentaRepository);
const ventaRepository = new SQLiteVentaRepository(db, stockVentasService);
const impresoraAdapter = new ImpresoraTermicaAdapter();
const impresoraMockAdapter = new ImpresoraMockAdapter(); // Instancia del Mock para pruebas
const ventaService = new VentaService(ventaRepository, eventBus, stockVentasService);
const facturacionService = new FacturacionService(ventaRepository, impresoraMockAdapter);
const ventaController = new VentaController(ventaService, facturacionService, productoRepository, productoService, db);
app.use('/api/ventas/facturas', crearConsultaFacturasRoutes(db));
app.use('/api/ventas', crearVentasRoutes(ventaController));
app.use('/api/ventas/facturas', crearEdicionFacturasRoutes(db));

// Módulo Apartados
const apartadoRepository = new SQLiteApartadoRepository(db);
const apartadoService = new ApartadoService(apartadoRepository, eventBus, productoRepository);
const apartadoController = new ApartadoController(apartadoService);
app.use('/api/apartados', crearApartadosRoutes(apartadoController));

// Módulo Reportes
const estadisticasService = new EstadisticasService(db);
const reporteController = new ReporteController(estadisticasService);
app.use('/api/reportes', crearReportesRoutes(reporteController));
app.use('/api/estadisticas', crearReportesRoutes(reporteController)); // Alias HE-09
app.use('/api/pagos/dia/totales', crearTotalesCajaRoutes(db)); // HU-0802 (Javier)
app.use('/api/pagos', crearPagosRoutes(db)); // HU-0801

// GES-513: exportación de ventas, inventario y apartados (solo Administrador)
const exportacionService = new ExportacionService(db, estadisticasService);
const exportacionController = new ExportacionController(exportacionService);
app.use('/api/exportaciones', crearExportacionRoutes(exportacionController));

// Modo Electron: servir la compilación de React desde el mismo backend local.
// Fuera de Electron, Vite y las rutas de API mantienen el comportamiento anterior.
if (process.env.GESTIENDA_SERVE_WEB_DIR) {
  const webDir = path.resolve(process.env.GESTIENDA_SERVE_WEB_DIR);
  app.use(express.static(webDir, { index: false }));
  app.get(/.*/, (req, res, next) => {
    if (req.path === '/api' || req.path.startsWith('/api/')) return next();
    return res.sendFile(path.join(webDir, 'index.html'));
  });
}

app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ success: false, message: 'Error interno del servidor' });
});

export default app;