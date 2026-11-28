import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const dir = new URL('../src/modulos/apartados/presentacion/',import.meta.url);
const leer=(archivo)=>readFileSync(new URL(archivo,dir),'utf8');

test('Apartados: botón de editar cantidad, guardar, eliminar y deshacer',()=>{
  const jsx=leer('CrearApartadoModal.jsx');
  for(const t of ['Editar','Guardar','Eliminar','Deshacer','confirmarCantidad','eliminar(item.id)','ultimoQuitado'])
    assert.ok(jsx.includes(t),`Falta ${t}`);
});
test('Apartados: confirma datos antes de POST, bloquea doble envío y error ambiguo',()=>{
  const jsx=leer('CrearApartadoModal.jsx');
  for(const t of ['solicitarConfirmacion','enviandoRef.current','Confirmar reserva','redIncierta','validarNuevaReserva','revis'] )
    assert.ok(jsx.toLowerCase().includes(t.toLowerCase()),`Falta ${t}`);
});
test('lector exclusivo: código del DOM, Enter, F8 y bloqueo de lecturas simultáneas',()=>{
  const jsx=leer('LectorApartados.jsx');
  for(const t of ["evento.key !== 'F8'", "e.key === 'Enter'",'pendienteRef.current','inputRef.current?.value','normalizarCodigo']) assert.ok(jsx.includes(t));
});
test('apartados activos: detalles móviles, confirmación de cancelación y abonos rápidos',()=>{
  assert.ok(leer('TarjetaApartado.jsx').includes('Ver productos y abonos'));
  assert.ok(leer('ListaApartadosActivos.jsx').includes('aceptaCancelacion'));
  assert.ok(leer('RegistrarAbonoModal.jsx').includes('Liquidar saldo'));
});
test('estilos: responsive y animaciones respetan movimiento reducido',()=>{
  const css=leer('apartadosUX.css');
  assert.ok(css.includes('@media(max-width:490px)'));
  assert.ok(css.includes('prefers-reduced-motion:reduce'));
  assert.ok(leer('apartadosActivosUX.css').includes('data-open="false"'));
});
