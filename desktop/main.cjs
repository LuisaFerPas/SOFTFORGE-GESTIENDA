const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const net = require('node:net');
const os = require('node:os');
const { spawn } = require('node:child_process');
const { validarImpresora } = require('./printContract.cjs');
const { elegirEjecutable, entornoServidor, resumirLog } = require('./backendLauncher.cjs');
let principal = null;
let servidor = null;
let puerto = null;
let errorArranque = null;
let salidaReciente = '';
let resultadoProceso = null;
let archivoLog = null;

function registrar(tipo, mensaje) {
  const texto = `[${new Date().toISOString()}] ${tipo}: ${String(mensaje).trimEnd()}\n`;
  salidaReciente = (salidaReciente + texto).slice(-12000);
  try { if (archivoLog) fs.appendFileSync(archivoLog, texto, 'utf8'); } catch { /* No bloquear el inicio si falla el registro */ }
}


function carpetaRecursos(nombre) {
  return app.isPackaged
    ? path.join(process.resourcesPath, nombre)
    : path.join(__dirname, '..', nombre === 'web' ? 'frontend/dist' : nombre);
}
function obtenerIpRedLocal() {
  try {
    const interfaces = os.networkInterfaces();
    for (const name of Object.keys(interfaces)) {
      for (const iface of interfaces[name] || []) {
        if (iface.family === 'IPv4' && !iface.internal) {
          return iface.address;
        }
      }
    }
  } catch { /* continuar si no hay red */ }
  return 'localhost';
}
function puertoDisponible(preferido = 3000) {
  return new Promise((resolve) => {
    const listener = net.createServer();
    listener.once('error', () => {
      const fallback = net.createServer();
      fallback.listen(0, '0.0.0.0', () => {
        const candidato = fallback.address().port;
        fallback.close(() => resolve(candidato));
      });
    });
    listener.listen(preferido, '0.0.0.0', () => {
      listener.close(() => resolve(preferido));
    });
  });
}
function secretoLocal() {
  const archivo = path.join(app.getPath('userData'), 'jwt-local.secret');
  if (fs.existsSync(archivo)) return fs.readFileSync(archivo, 'utf8').trim();
  const secreto = crypto.randomBytes(48).toString('hex');
  fs.writeFileSync(archivo, secreto, { flag: 'wx', mode: 0o600 });
  return secreto;
}
function arrancarBackend(localPort) {
  const backendDir = carpetaRecursos('backend');
  const rutaBackend = path.join(backendDir, 'src/server.js');
  if (!fs.existsSync(rutaBackend)) throw new Error('No se encontró backend/src/server.js');
  const dataDir = path.join(app.getPath('userData'), 'datos');
  const logsDir = path.join(app.getPath('userData'), 'logs');
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(logsDir, { recursive: true });
  archivoLog = path.join(logsDir, 'inicio-backend.log');
  // Mantener el registro acotado y no dejar credenciales ni JWT en él.
  try {
    if (fs.existsSync(archivoLog) && fs.statSync(archivoLog).size > 2 * 1024 * 1024) {
      fs.renameSync(archivoLog, archivoLog + '.anterior');
    }
  } catch { /* Registro diagnóstico opcional */ }
  registrar('INFO', 'Iniciando backend local de Gestienda');
  const webDir = carpetaRecursos('web');
  if (!fs.existsSync(path.join(webDir, 'index.html'))) {
    throw new Error('Falta frontend/dist/index.html. Ejecuta npm run build en frontend.');
  }
  if (!fs.existsSync(path.join(backendDir, 'node_modules', 'express'))) {
    throw new Error('Faltan dependencias del backend. Ejecuta npm ci en la carpeta backend antes de iniciar Electron o generar el instalador.');
  }
  const ejecucion = elegirEjecutable({ isPackaged: app.isPackaged, execPath: process.execPath });
  // En desarrollo se utiliza el Node del sistema (ya instalado). Esto evita
  // diferencias entre las funciones nativas de Node y el runtime de Electron.
  // En el .exe se usa el Node incluido en Electron, sin requerir Node externo.
  registrar('INFO', `Modo ${app.isPackaged ? 'instalado' : 'desarrollo'}; ejecutable: ${ejecucion.comando}; puerto: ${localPort}`);
  const env = entornoServidor(process.env, {
    PORT: String(localPort),
    GESTIENDA_BIND_HOST: process.env.GESTIENDA_BIND_HOST || '0.0.0.0', // GESTIENDA_BIND_HOST: '127.0.0.1'
    GESTIENDA_SERVE_WEB_DIR: webDir,
    GESTIENDA_SEED_DEMO: 'false',
    DB_PATH: path.join(dataDir, 'gestienda.db'),
    JWT_SECRET: secretoLocal()
  }, ejecucion.runAsNode);
  errorArranque = null;
  resultadoProceso = null;
  servidor = spawn(ejecucion.comando, [rutaBackend], {
    cwd: backendDir, env, windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe']
  });
  servidor.stdout?.setEncoding('utf8');
  servidor.stderr?.setEncoding('utf8');
  servidor.stdout?.on('data', mensaje => registrar('STDOUT', mensaje));
  servidor.stderr?.on('data', mensaje => registrar('STDERR', mensaje));
  servidor.once('error', error => {
    errorArranque = error;
    registrar('ERROR', `No se pudo iniciar el proceso: ${error.message}`);
  });
  servidor.once('exit', (codigo, senal) => {
    resultadoProceso = { codigo, senal };
    registrar('FIN', `El backend terminó: código ${codigo}, señal ${senal || 'ninguna'}`);
  });
}
function errorDiagnostico(mensaje) {
  const resumen = resumirLog(salidaReciente, 1900);
  return new Error(`${mensaje}${resumen ? `\n\nÚltima salida del backend:\n${resumen}` : ''}${archivoLog ? `\n\nRegistro completo: ${archivoLog}` : ''}`);
}
async function esperarServidor(localPort, maxMs = 20000) {
  const limite = Date.now() + maxMs;
  while (Date.now() < limite) {
    if (errorArranque) throw errorDiagnostico(`No se pudo iniciar el backend: ${errorArranque.message}`);
    if (resultadoProceso || (servidor && servidor.exitCode !== null)) {
      const codigo = resultadoProceso?.codigo ?? servidor?.exitCode;
      throw errorDiagnostico(`El backend terminó inesperadamente (código ${codigo ?? 'desconocido'}).`);
    }
    try {
      const respuesta = await fetch(`http://127.0.0.1:${localPort}/api/health`, { signal: AbortSignal.timeout(1000) });
      if (respuesta.ok) return;
    } catch { /* Continuar esperando */ }
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  throw errorDiagnostico('El backend no respondió antes del tiempo límite de arranque.');
}
function origenSeguro(event) {
  return Boolean(principal && event.sender.id === principal.webContents.id &&
    event.senderFrame?.url?.startsWith(`http://127.0.0.1:${puerto}/`));
}
function crearVentana() {
  const ipRed = obtenerIpRedLocal();
  principal = new BrowserWindow({
    title: `Gestienda Don Mati — Celulares en la misma red: http://${ipRed}:${puerto}/`,
    width: 1320, height: 850, minWidth: 360, minHeight: 600,
    show: false, backgroundColor: '#fff9f3',
    webPreferences: {
      contextIsolation: true, nodeIntegration: false, sandbox: true,
      preload: path.join(__dirname, 'preload.cjs'),
      additionalArguments: [`--gestienda-local-port=${puerto}`]
    }
  });
  principal.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https:') || url.startsWith('http:')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });
  principal.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(`http://127.0.0.1:${puerto}/`)) event.preventDefault();
  });
  principal.once('ready-to-show', () => principal.show());
  principal.loadURL(`http://127.0.0.1:${puerto}/`);
}
function registrarImpresion() {
  ipcMain.handle('gestienda:list-printers', async event => {
    if (!origenSeguro(event)) throw new Error('Origen de impresión no autorizado.');
    const impresoras = await principal.webContents.getPrintersAsync();
    return impresoras.map(p => ({ name: p.name, displayName: p.displayName || p.name }));
  });
  ipcMain.handle('gestienda:print-invoice', async (event, opciones = {}) => {
    if (!origenSeguro(event)) throw new Error('Origen de impresión no autorizado.');
    const impresoras = await principal.webContents.getPrintersAsync();
    const impresora = validarImpresora(opciones.impresora, impresoras);
    // La página solo imprime el elemento #historial-impresion mediante CSS @media print.
    // No se activa impresión silenciosa: la persona confirma en el diálogo de Windows.
    return new Promise((resolve, reject) => principal.webContents.print({
      silent: false, printBackground: true,
      ...(impresora ? { deviceName: impresora } : {})
    }, (success, reason) => {
      if (!success) return reject(new Error(reason === 'Print job canceled' ? 'Impresión cancelada.' : `El controlador no aceptó la impresión: ${reason || 'Error desconocido'}`));
      resolve({ accepted: true, message: 'Trabajo recibido por el controlador de impresión.' });
    }));
  });
}
const instanciaPrincipal = app.requestSingleInstanceLock();
if (!instanciaPrincipal) app.quit();
else app.on('second-instance', () => { if (principal) { if (principal.isMinimized()) principal.restore(); principal.focus(); } });

app.whenReady().then(async () => {
  if (!instanciaPrincipal) return;
  try {
    puerto = await puertoDisponible();
    arrancarBackend(puerto);
    await esperarServidor(puerto);
    registrarImpresion();
    crearVentana();
  } catch (error) {
    dialog.showErrorBox('Gestienda no pudo iniciar', error.message);
    app.quit();
  }
});
app.on('window-all-closed', () => app.quit());
app.on('before-quit', () => { if (servidor && servidor.exitCode === null) servidor.kill(); });
