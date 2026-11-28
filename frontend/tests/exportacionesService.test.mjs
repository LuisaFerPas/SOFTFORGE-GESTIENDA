import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const datos = new Map();
const eventos = [];
const sesion = new Map();

globalThis.window = {
  location: { hostname: 'localhost' },
  dispatchEvent: evento => { eventos.push(evento.type); return true; }
};
globalThis.localStorage = {
  getItem: clave => datos.get(clave) ?? null,
  setItem: (clave, valor) => datos.set(clave, String(valor)),
  removeItem: clave => datos.delete(clave)
};
globalThis.sessionStorage = {
  getItem: clave => sesion.get(clave) ?? null,
  setItem: (clave, valor) => sesion.set(clave, String(valor)),
  removeItem: clave => sesion.delete(clave)
};

const { apiDescargar } = await import('../src/compartido/servicios/apiCliente.js');
const {
  construirUrlVentas,
  construirUrlInventario,
  construirUrlApartados,
  guardarBlob
} = await import('../src/modulos/reportes/servicios/exportacionesService.js');

const leer = ruta => readFileSync(new URL(`../src/${ruta}`, import.meta.url), 'utf8');

test('GES-513: las URLs de descarga codifican período y formato', () => {
  assert.equal(construirUrlVentas('AÑO', 'xlsx'), '/exportaciones/ventas?periodo=A%C3%91O&formato=xlsx');
  assert.equal(construirUrlInventario('csv'), '/exportaciones/inventario?formato=csv');
  assert.equal(construirUrlApartados('xlsx'), '/exportaciones/apartados?formato=xlsx');
});

test('GES-513: apiDescargar devuelve el Blob y el nombre del header filename*', async () => {
  datos.set('gestienda_token', 'token-vigente');
  const blob = { tipo: 'archivo' };
  let autorizacion;
  globalThis.fetch = async (_url, opciones) => {
    autorizacion = opciones.headers.Authorization;
    return {
      ok: true,
      status: 200,
      headers: { get: () => `attachment; filename="ventas_ANIO_2026-11-28.xlsx"; filename*=UTF-8''ventas_A%C3%91O_2026-11-28.xlsx` },
      blob: async () => blob
    };
  };

  const resultado = await apiDescargar('/exportaciones/ventas?periodo=A%C3%91O&formato=xlsx');
  assert.equal(resultado.blob, blob);
  assert.equal(resultado.nombreArchivo, 'ventas_AÑO_2026-11-28.xlsx');
  assert.equal(autorizacion, 'Bearer token-vigente');
});

test('GES-513: un 401 en la descarga cierra la sesión y avisa', async () => {
  datos.set('gestienda_token', 'token-vencido');
  datos.set('gestienda_user', '{"username":"admin1"}');
  eventos.length = 0;
  globalThis.fetch = async () => ({
    ok: false,
    status: 401,
    json: async () => ({ message: 'Token inválido o expirado' })
  });

  await assert.rejects(apiDescargar('/exportaciones/inventario?formato=csv'), /La sesión expiró/);
  assert.equal(datos.has('gestienda_token'), false);
  assert.equal(datos.has('gestienda_user'), false);
  assert.ok(eventos.includes('gestienda:sesion-expirada'));
});

test('GES-513: un error del servidor conserva el mensaje y la sesión', async () => {
  datos.set('gestienda_token', 'token-vigente');
  globalThis.fetch = async () => ({
    ok: false,
    status: 400,
    json: async () => ({ message: 'El período debe ser DIA, SEMANA, MES o AÑO.' })
  });

  await assert.rejects(apiDescargar('/exportaciones/ventas?periodo=AYER&formato=csv'), /DIA, SEMANA, MES o AÑO/);
  assert.equal(datos.get('gestienda_token'), 'token-vigente');
});

test('GES-513: guardarBlob usa un enlace temporal y libera la URL', async () => {
  const urlOriginal = globalThis.URL;
  let enlaceCreado;
  let urlLiberada;
  globalThis.URL = {
    createObjectURL: () => 'blob:gestienda',
    revokeObjectURL: url => { urlLiberada = url; }
  };
  globalThis.document = {
    createElement: () => {
      enlaceCreado = { click() { this.clicado = true; }, remove() { this.removido = true; } };
      return enlaceCreado;
    },
    body: { appendChild() {} }
  };

  try {
    guardarBlob({}, 'reporte.csv');
    assert.equal(enlaceCreado.download, 'reporte.csv');
    assert.equal(enlaceCreado.href, 'blob:gestienda');
    assert.equal(enlaceCreado.clicado, true);
    assert.equal(enlaceCreado.removido, true);
    await new Promise(resolve => setTimeout(resolve, 1100));
    assert.equal(urlLiberada, 'blob:gestienda');
  } finally {
    globalThis.URL = urlOriginal;
  }
});

test('GES-513: los botones de descarga existen y tienen estilos móviles', () => {
  const estadisticas = leer('modulos/estadisticas/presentacion/EstadisticasPage.jsx');
  assert.match(estadisticas, /className="est-downloads"/);
  assert.ok(estadisticas.includes('Descargar Excel'));
  assert.ok(estadisticas.includes('Descargar CSV'));

  const cssEstadisticas = leer('modulos/estadisticas/presentacion/estadisticasAvanzadas.css');
  assert.match(cssEstadisticas, /\.est-downloads/);
  assert.match(cssEstadisticas, /@media\(max-width:600px\)/);

  const inventario = leer('modulos/inventario/presentacion/InventarioPage.jsx');
  assert.match(inventario, /className="inv-header-actions"/);
  assert.ok(inventario.includes('Descargar Excel'));
  assert.ok(inventario.includes('Descargar CSV'));

  const cssInventario = leer('modulos/inventario/presentacion/catalogo.css');
  assert.match(cssInventario, /\.inv-header-actions/);
  assert.match(cssInventario, /@media \(max-width: 600px\)/);

  const apartados = leer('modulos/apartados/presentacion/ApartadosPage.jsx');
  assert.match(apartados, /descargarApartados/);
  assert.ok(apartados.includes('Descargar Excel'));
  assert.ok(apartados.includes('Descargar CSV'));
  assert.match(apartados, /esAdmin/);

  const cssApartados = leer('modulos/apartados/presentacion/apartadosResponsive.css');
  assert.match(cssApartados, /\.apartados-header-actions/);
  assert.match(cssApartados, /@media\(max-width:600px\)/);
});
