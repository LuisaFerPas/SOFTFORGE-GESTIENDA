import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const RAIZ_PROYECTO = path.resolve(__dirname, '../..');

/**
 * Busca la base de datos activa de Gestienda en orden de prioridad:
 * ruta explícita/env -> Electron instalado -> Electron desarrollo -> raíz del proyecto.
 * @param {string} [origenExplicito]
 * @returns {string}
 */
export function resolverRutaOrigen(origenExplicito) {
  if (origenExplicito) return path.resolve(origenExplicito);
  if (process.env.DB_PATH) return path.resolve(process.env.DB_PATH);

  const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
  const candidatas = [
    path.join(appData, 'Gestienda Don Mati', 'datos', 'gestienda.db'),
    path.join(appData, 'gestienda-desktop', 'datos', 'gestienda.db'),
    path.join(RAIZ_PROYECTO, 'gestienda.db')
  ];

  for (const ruta of candidatas) {
    if (fs.existsSync(ruta)) return ruta;
  }
  return candidatas[2];
}

/**
 * Resuelve la carpeta de respaldos priorizando OneDrive local en Windows.
 * @param {string} [destinoExplicito]
 * @returns {{ carpeta: string, usaOneDrive: boolean }}
 */
export function resolverCarpetaRespaldo(destinoExplicito) {
  if (destinoExplicito) {
    return { carpeta: path.resolve(destinoExplicito), usaOneDrive: false };
  }
  if (process.env.BACKUP_DIR) {
    return { carpeta: path.resolve(process.env.BACKUP_DIR), usaOneDrive: false };
  }

  const basesOneDrive = [
    process.env.OneDrive,
    process.env.OneDriveConsumer,
    process.env.OneDriveCommercial,
    path.join(os.homedir(), 'OneDrive')
  ].filter(Boolean);

  for (const base of basesOneDrive) {
    if (fs.existsSync(base)) {
      return {
        carpeta: path.join(base, 'Respaldos-Gestienda'),
        usaOneDrive: true
      };
    }
  }

  return {
    carpeta: path.join(RAIZ_PROYECTO, 'respaldos-gestienda'),
    usaOneDrive: false
  };
}

/**
 * Formatea fecha local como YYYY-MM-DD_HH-mm-ss para nombres de archivo ordenables.
 * @param {Date} [fecha]
 * @returns {string}
 */
export function formatearTimestamp(fecha = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return [
    fecha.getFullYear(),
    pad(fecha.getMonth() + 1),
    pad(fecha.getDate())
  ].join('-') + '_' + [
    pad(fecha.getHours()),
    pad(fecha.getMinutes()),
    pad(fecha.getSeconds())
  ].join('-');
}

/**
 * Elimina respaldos antiguos conservando los N más recientes.
 * @param {string} carpeta
 * @param {number} conservar
 * @returns {string[]} Archivos eliminados
 */
export function rotarRespaldos(carpeta, conservar = 30) {
  if (!Number.isInteger(conservar) || conservar < 1 || !fs.existsSync(carpeta)) {
    return [];
  }
  const archivos = fs.readdirSync(carpeta)
    .filter((nombre) => /^gestienda_\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}(?:_\d+)?\.db$/i.test(nombre))
    .sort()
    .reverse();

  const eliminados = [];
  for (const viejo of archivos.slice(conservar)) {
    const ruta = path.join(carpeta, viejo);
    fs.unlinkSync(ruta);
    eliminados.push(ruta);
  }
  return eliminados;
}

/**
 * Genera un respaldo consistente con SQLite WAL mediante VACUUM INTO y verifica su integridad.
 * @param {{ origen?: string, destino?: string, conservar?: number }} [opciones]
 */
export function ejecutarRespaldo({ origen, destino, conservar = 30 } = {}) {
  const rutaOrigen = resolverRutaOrigen(origen);
  if (!fs.existsSync(rutaOrigen)) {
    throw new Error(`No se encontró la base de datos origen en: ${rutaOrigen}`);
  }

  const { carpeta, usaOneDrive } = resolverCarpetaRespaldo(destino);
  fs.mkdirSync(carpeta, { recursive: true });

  const stamp = formatearTimestamp();
  let nombreArchivo = `gestienda_${stamp}.db`;
  let rutaDestino = path.join(carpeta, nombreArchivo);
  if (fs.existsSync(rutaDestino)) {
    nombreArchivo = `gestienda_${stamp}_${Date.now()}.db`;
    rutaDestino = path.join(carpeta, nombreArchivo);
  }

  const dbOrigen = new DatabaseSync(rutaOrigen);
  try {
    dbOrigen.exec('PRAGMA busy_timeout = 5000;');
    const rutaEscapada = rutaDestino.replace(/'/g, "''");
    dbOrigen.exec(`VACUUM INTO '${rutaEscapada}';`);
  } finally {
    dbOrigen.close();
  }

  const dbCopia = new DatabaseSync(rutaDestino);
  try {
    const check = dbCopia.prepare('PRAGMA integrity_check;').get();
    if (!check || check.integrity_check !== 'ok') {
      throw new Error(`Falló la verificación de integridad del respaldo: ${JSON.stringify(check)}`);
    }
  } finally {
    dbCopia.close();
  }

  const eliminados = rotarRespaldos(carpeta, conservar);
  const { size } = fs.statSync(rutaDestino);

  return {
    rutaOrigen,
    rutaDestino,
    carpeta,
    usaOneDrive,
    tamanoBytes: size,
    rotados: eliminados.length
  };
}

/**
 * Restaura una copia de seguridad validando previamente su integridad y limpiando WAL/SHM antiguos.
 * @param {string} archivoRespaldo
 * @param {string} rutaDestino
 */
export function restaurarRespaldo(archivoRespaldo, rutaDestino) {
  const origen = path.resolve(archivoRespaldo);
  const destino = path.resolve(rutaDestino);

  if (!fs.existsSync(origen)) {
    throw new Error(`El archivo de respaldo no existe: ${origen}`);
  }

  const dbCheck = new DatabaseSync(origen);
  try {
    const check = dbCheck.prepare('PRAGMA integrity_check;').get();
    if (!check || check.integrity_check !== 'ok') {
      throw new Error('El archivo de respaldo está corrupto y no se puede restaurar.');
    }
  } finally {
    dbCheck.close();
  }

  fs.mkdirSync(path.dirname(destino), { recursive: true });
  for (const sufijo of ['-wal', '-shm']) {
    const archivoWal = `${destino}${sufijo}`;
    if (fs.existsSync(archivoWal)) {
      fs.unlinkSync(archivoWal);
    }
  }

  fs.copyFileSync(origen, destino);
  return { restauradoDesde: origen, rutaDestino: destino };
}

function parsearArgs(argv) {
  const args = {};
  for (const item of argv) {
    if (item.startsWith('--source=')) args.origen = item.slice('--source='.length);
    else if (item.startsWith('--dest=')) args.destino = item.slice('--dest='.length);
    else if (item.startsWith('--keep=')) args.conservar = Number(item.slice('--keep='.length));
    else if (item.startsWith('--restore=')) args.restaurar = item.slice('--restore='.length);
    else if (item.startsWith('--target=')) args.objetivo = item.slice('--target='.length);
  }
  return args;
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  try {
    const args = parsearArgs(process.argv.slice(2));
    if (args.restaurar) {
      const target = resolverRutaOrigen(args.objetivo);
      const res = restaurarRespaldo(args.restaurar, target);
      console.log(`[Gestienda Backup] Restauración exitosa: ${res.restauradoDesde} -> ${res.rutaDestino}`);
    } else {
      const res = ejecutarRespaldo({
        origen: args.origen,
        destino: args.destino,
        conservar: Number.isInteger(args.conservar) && args.conservar > 0 ? args.conservar : 30
      });
      console.log(`[Gestienda Backup] Copia generada (${res.tamanoBytes} bytes): ${res.rutaDestino}`);
      console.log(`[Gestienda Backup] Origen: ${res.rutaOrigen} | OneDrive: ${res.usaOneDrive ? 'SI' : 'Carpeta local'}`);
    }
    process.exit(0);
  } catch (error) {
    console.error(`[Gestienda Backup] ERROR: ${error.message}`);
    process.exit(1);
  }
}
