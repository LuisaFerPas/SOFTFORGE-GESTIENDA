import { InputNumero } from '../../../compartido/componentes/InputNumero.jsx';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle, BadgeCheck, Check, CheckCircle2, ChevronDown, CircleHelp,
  ClipboardCheck, Edit3, LoaderCircle, Minus, Package, Plus, RefreshCw,
  RotateCcw, Search, ShoppingBasket, Trash2, UserRound, X
} from 'lucide-react';
import { listarProductosApi } from '../../inventario/servicios/inventarioService';
import { buscarProductoPorCodigo } from '../../ventas/servicios/ventasService';
import { crearApartado } from '../servicios/apartadosService';
import { LectorApartados } from './LectorApartados';
import {
  agregarAlApartado, ajustarCantidadApartado, buscarEnCatalogo, dineroApartados,
  normalizarCodigo, productoCatalogo, quitarDelApartado, resolverProductoPorCodigo,
  resumenApartado, validarNuevaReserva
} from './apartadosCarrito.js';
import './apartadosCatalogo.css';
import './apartadosUX.css';

/** Reserva: cambios en carrito locales; una única operación POST al confirmar. */
export function CrearApartadoModal({ onCreado }) {
  const [clienteNombre, setClienteNombre] = useState('');
  const [clienteTelefono, setClienteTelefono] = useState('');
  const [catalogo, setCatalogo] = useState([]);
  const [carrito, setCarrito] = useState([]);
  const carritoRef = useRef([]); // Evita perder lecturas consecutivas antes del render de React.
  const [consulta, setConsulta] = useState('');
  const [categoria, setCategoria] = useState('TODAS');
  const [limite, setLimite] = useState(12);
  const [abonoInicial, setAbonoInicial] = useState('');
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [errorCatalogo, setErrorCatalogo] = useState('');
  const [error, setError] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [exito, setExito] = useState(null);
  const [ayudaAbierta, setAyudaAbierta] = useState(false);
  const [revision, setRevision] = useState(0);
  const [ultimoQuitado, setUltimoQuitado] = useState(null);
  const [modal, setModal] = useState(null); // 'registrar' | 'vaciar'
  const [cantidadEditando, setCantidadEditando] = useState({});
  const [redIncierta, setRedIncierta] = useState(false);
  const campoBusquedaRef = useRef(null);
  const modalRef = useRef(null);
  const enviandoRef = useRef(false);

  function actualizarCarrito(nuevo) {
    carritoRef.current = nuevo;
    setCarrito(nuevo);
  }

  useEffect(() => {
    let vigente = true;
    setCargando(true);
    setErrorCatalogo('');
    listarProductosApi().then((respuesta) => {
      if (!vigente) return;
      const lista = Array.isArray(respuesta?.data) ? respuesta.data : [];
      const productos = lista.map(productoCatalogo);
      setCatalogo(productos);
      if (carritoRef.current.length) {
        const porId = new Map(productos.map((p) => [p.id, p]));
        const actualizados = carritoRef.current.map((item) => {
          const nuevo = porId.get(item.id);
          return nuevo ? {...item, ...nuevo, cantidad:item.cantidad} : {...item, activo:false};
        });
        actualizarCarrito(actualizados);
      }
    }).catch((e) => {
      if (vigente) setErrorCatalogo(e?.message || 'No se pudo cargar el catálogo.');
    }).finally(() => { if (vigente) setCargando(false); });
    return () => { vigente = false; };
  }, [revision]);

  useEffect(() => {
    function atajo(evento) {
      if (evento.key !== 'F2' || evento.altKey || evento.ctrlKey || evento.metaKey) return;
      evento.preventDefault();
      campoBusquedaRef.current?.focus();
      campoBusquedaRef.current?.select();
    }
    window.addEventListener('keydown', atajo);
    return () => window.removeEventListener('keydown', atajo);
  }, []);

  useEffect(() => {
    if (!modal) return undefined;
    modalRef.current?.focus();
    function cerrar(evento) {
      if (evento.key === 'Escape' && !guardando) setModal(null);
    }
    window.addEventListener('keydown', cerrar);
    return () => window.removeEventListener('keydown', cerrar);
  }, [modal, guardando]);

  const categorias = useMemo(() => [...new Set(catalogo.filter(p=>p.activo).map(p=>p.categoria).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'es')), [catalogo]);
  const encontrados = useMemo(() => buscarEnCatalogo(catalogo, consulta).filter(p => categoria === 'TODAS' || p.categoria === categoria), [catalogo, consulta, categoria]);
  const visibles = encontrados.slice(0, limite);
  const resumen = useMemo(() => resumenApartado(carrito, abonoInicial), [carrito, abonoInicial]);
  const avisoValidacion = validarNuevaReserva({ clienteNombre, telefono:clienteTelefono, carrito, abonoInicial });
  const puedeCrear = !avisoValidacion && !guardando && !redIncierta;

  function agregar(producto) {
    if (guardando || redIncierta) return;
    try {
      actualizarCarrito(agregarAlApartado(carritoRef.current, producto));
      setUltimoQuitado(null); setError('');
      setMensaje(`${producto.nombre} agregado al apartado.`);
    } catch (e) { setError(e.message); setMensaje(''); }
  }

  function cambiarCantidad(id, cantidad) {
    if (guardando || redIncierta) return;
    try {
      actualizarCarrito(ajustarCantidadApartado(carritoRef.current, id, cantidad));
      setError(''); setMensaje('Cantidad actualizada.');
    } catch (e) { setError(e.message); }
  }

  function editarCantidad(id, entrada) {
    setCantidadEditando((prev) => ({...prev, [id]: entrada}));
  }

  function confirmarCantidad(id, entrada) {
    setCantidadEditando((prev) => { const siguiente = {...prev}; delete siguiente[id]; return siguiente; });
    const actual = carritoRef.current.find((p) => p.id === id);
    if (actual && String(entrada).trim() !== '' && Number(entrada) !== actual.cantidad) cambiarCantidad(id, entrada);
    else if (actual && !String(entrada).trim()) setError('Escribe una cantidad válida o usa los botones + y −.');
  }

  function eliminar(id) {
    if (guardando || redIncierta) return;
    const item = carritoRef.current.find((p) => p.id === id);
    if (!item) return;
    actualizarCarrito(quitarDelApartado(carritoRef.current, id));
    setUltimoQuitado(item);
    setMensaje(`${item.nombre} eliminado de la selección. Puedes deshacer.`);
    setError('');
  }

  function deshacer() {
    if (!ultimoQuitado) return;
    try {
      actualizarCarrito(agregarAlApartado(carritoRef.current, ultimoQuitado, ultimoQuitado.cantidad));
      setMensaje('Producto restaurado.'); setUltimoQuitado(null); setError('');
    } catch (e) { setError(`No se pudo restaurar: ${e.message}`); }
  }

  async function escanear(codigo) {
    const normalizado = normalizarCodigo(codigo);
    if (!normalizado) throw new Error('El código está vacío.');
    let producto = resolverProductoPorCodigo(catalogo, normalizado);
    if (!producto) {
      try {
        const respuesta = await buscarProductoPorCodigo(normalizado);
        producto = respuesta?.data;
      } catch (e) {
        if (/404|no encontrad|no existe/i.test(e?.message || '')) throw new Error(`No existe un producto con el código ${normalizado}.`);
        throw e;
      }
    }
    if (!producto) throw new Error(`No existe un producto con el código ${normalizado}.`);
    // No usar «carrito» de un render anterior. El ref contiene la última lectura.
    actualizarCarrito(agregarAlApartado(carritoRef.current, producto));
    setError(''); setMensaje(''); setUltimoQuitado(null);
  }

  function desdeBusqueda(evento) {
    if (evento.key !== 'Enter') return;
    evento.preventDefault();
    try {
      const exacto = resolverProductoPorCodigo(catalogo, consulta);
      if (exacto) { agregar(exacto); setConsulta(''); }
      else setMensaje('Se muestran coincidencias. Agrega el producto con + o usa F8 para escanear un código exacto.');
    } catch (e) { setError(e.message); }
  }

  function solicitarConfirmacion(evento) {
    evento.preventDefault();
    if (enviandoRef.current || guardando || redIncierta) return;
    if (avisoValidacion) { setError(avisoValidacion); return; }
    setError(''); setModal('registrar');
  }

  async function registrar() {
    if (enviandoRef.current || guardando || redIncierta) return;
    const detalle = validarNuevaReserva({clienteNombre, telefono:clienteTelefono, carrito:carritoRef.current, abonoInicial});
    if (detalle) {setError(detalle); setModal(null); return;}
    enviandoRef.current = true;
    setGuardando(true);
    setError('');
    try {
      const respuesta = await crearApartado({
        clienteNombre: clienteNombre.replace(/\s+/g,' ').trim(),
        clienteTelefono: clienteTelefono.trim() || null,
        abonoInicial: Number(abonoInicial),
        productos: carritoRef.current.map((p) => ({ productoId:p.id, cantidad:p.cantidad }))
      });
      if (!respuesta?.data) throw new Error('El servidor no devolvió confirmación del apartado. Comprueba si aparece en Apartados activos antes de repetir.');
      setExito(respuesta.data);
      setClienteNombre(''); setClienteTelefono(''); setAbonoInicial('');
      actualizarCarrito([]); setUltimoQuitado(null); setRedIncierta(false);
      setModal(null);
    } catch (e) {
      const texto = e?.message || 'No se pudo registrar el apartado.';
      const incierto = /failed to fetch|no hay conexi[oó]n|network|no devolvi[oó] confirmaci[oó]n|abort|timeout/i.test(texto);
      setRedIncierta(incierto);
      setError(incierto
        ? 'No pudimos confirmar el resultado. Antes de repetir, revisa Apartados activos para evitar registrar una reserva duplicada.'
        : texto);
      setModal(null);
      if (!incierto) setRevision((v) => v + 1); // Actualiza disponibilidad tras fallo de stock.
    } finally { enviandoRef.current = false; setGuardando(false); }
  }

  if (exito) return (
    <section className="apv-success apx-success" role="status">
      <BadgeCheck size={48} aria-hidden="true" />
      <h2>¡Apartado registrado!</h2>
      <p>El apartado <strong>{exito.codigo || `#${exito.id}`}</strong> quedó guardado y las unidades se reservaron.</p>
      <div className="apv-success-actions">
        <button type="button" className="apv-primary" onClick={() => onCreado?.()}>Ver apartados activos</button>
        <button type="button" className="apv-secondary" onClick={() => {
          setExito(null); setRevision(v=>v+1); setMensaje(''); setError('');
        }}>Crear otro apartado</button>
      </div>
    </section>
  );

  return (
    <section className="apv-page apx-page" aria-labelledby="apv-titulo">
      <div className="apv-head">
        <div><span className="apv-kicker">NUEVA RESERVA · DON MATI</span>
          <h2 id="apv-titulo">Registrar nuevo apartado</h2>
          <p>Busca o escanea, agrega productos, revisa el dinero y confirma la reserva.</p>
        </div>
        <button className="apv-help" type="button" aria-expanded={ayudaAbierta}
          onClick={() => setAyudaAbierta(v => !v)}><CircleHelp size={18} /> {ayudaAbierta ? 'Ocultar ayuda' : '¿Cómo funciona?'}</button>
      </div>
      {ayudaAbierta && <div className="apv-guide apx-guide" role="note">
        <strong>Guía rápida</strong>
        <p><b>1.</b> Usa <kbd>F8</kbd> para enfocar el lector o <kbd>F2</kbd> para buscar por nombre. Agrega productos con <b>+</b>.</p>
        <p><b>2.</b> En la reserva usa <b>Editar</b>, <b>−</b>, <b>+</b>, <b>Eliminar</b> o <b>Deshacer</b>. Estas acciones aún no cambian el inventario.</p>
        <p><b>3.</b> Escribe el cliente y el abono, revisa los importes y confirma. Solo entonces se reserva el stock.</p>
        <p><b>Nota:</b> para cancelar un apartado ya registrado se utiliza «Cancelar apartado» en la lista de activos; no se borra su historial.</p>
      </div>}
      {error && <div className="apv-alert" role="alert"><AlertCircle size={19} aria-hidden="true"/><span>{error}</span>
        <button type="button" onClick={() => setError('')} aria-label="Cerrar alerta">Cerrar</button></div>}
      {redIncierta && <div className="apx-ambiguous" role="alert"><CircleHelp size={18}/><div><strong>Verifica el registro antes de reintentar</strong><p>Abre «Apartados activos» en otra pestaña, comprueba el nombre y evita duplicar la reserva.</p>
        <button type="button" onClick={() => {setRedIncierta(false);setRevision(v=>v+1);}}>Ya verifiqué; habilitar nuevo intento</button></div></div>}
      {mensaje && !error && <div className="apv-flash" role="status"><Check size={16}/><span>{mensaje}</span>
        {ultimoQuitado && <button type="button" className="apx-undo" onClick={deshacer}><RotateCcw size={15}/> Deshacer</button>}</div>}

      <form onSubmit={solicitarConfirmacion} className="apv-workspace" noValidate>
        <div className="apv-left">
          <div className="apv-panel apv-catalog">
            <div className="apv-panel-header"><div><span className="apv-kicker">PASO 1 · PRODUCTOS</span>
              <h3><ShoppingBasket size={22}/> Buscar y agregar</h3>
              <p>{catalogo.length} productos en el catálogo · <kbd>F2</kbd> buscar · <kbd>F8</kbd> lector</p>
            </div><button type="button" className="apv-reload" title="Actualizar catálogo y existencias"
              onClick={() => setRevision(v=>v+1)} disabled={cargando || guardando} aria-label="Actualizar catálogo"><RefreshCw size={18}/></button></div>
            <LectorApartados onEscanear={escanear} deshabilitado={guardando || redIncierta} />
            <div className="apv-search"><Search size={21}/><input ref={campoBusquedaRef} type="search" value={consulta} maxLength={100}
              onChange={(e) => {setConsulta(e.target.value);setLimite(12);}}
              onKeyDown={desdeBusqueda} placeholder="Buscar nombre, código o categoría" aria-label="Buscar productos" /></div>
            {categorias.length > 1 && <div className="apx-categories" aria-label="Filtrar por categoría">
              <button type="button" aria-pressed={categoria==='TODAS'} onClick={() => {setCategoria('TODAS');setLimite(12);}}>Todas</button>
              {categorias.map(c => <button key={c} type="button" aria-pressed={categoria===c} onClick={() => {setCategoria(c);setLimite(12);}}>{c}</button>)}
            </div>}
            {cargando && <div className="apv-catalog-message" role="status"><LoaderCircle className="apx-spin" size={20}/> Cargando productos...</div>}
            {errorCatalogo && <div className="apv-alert" role="alert"><AlertCircle size={18}/><span>{errorCatalogo}</span>
              <button type="button" onClick={() => setRevision(v=>v+1)}>Reintentar</button></div>}
            {!cargando && !errorCatalogo && <>
              <div className="apv-results-line"><b>Productos</b><span>{encontrados.length} coincidencias</span></div>
              {!encontrados.length ? <div className="apv-empty"><Package size={32}/><strong>Sin coincidencias</strong>
                <p>Prueba otra palabra, cambia de categoría o comprueba el código.</p>
                <button type="button" className="apv-secondary" onClick={() => {setConsulta('');setCategoria('TODAS');}}>Limpiar filtros</button></div> :
                <div className="apv-products">{visibles.map((p) => {
                  const elegido = carrito.find(item=>item.id===p.id)?.cantidad ?? 0;
                  const restantes = p.stockActual === null ? null : p.stockActual - elegido;
                  const disponible = p.activo && p.precioVentaUnitario > 0 && (restantes === null || restantes > 0);
                  return <article className="apv-product apx-product" key={p.id}>
                    <div className="apv-product-top"><span className="apv-product-icon"><ShoppingBasket size={19}/></span>
                      <button type="button" className="apv-add" aria-label={`Agregar ${p.nombre}`}
                        title={disponible ? `Agregar ${p.nombre}` : 'Sin existencias o precio válido'}
                        disabled={!disponible || guardando || redIncierta} onClick={() => agregar(p)}><Plus size={20}/></button></div>
                    <h4 title={p.nombre}>{p.nombre}</h4><p className="apv-product-code">{p.codigoInterno || p.codigoBarras || 'Sin código'} · {p.categoria}</p>
                    <div className="apv-product-bottom"><strong>{dineroApartados(p.precioVentaUnitario)}</strong>
                      <span className={disponible?'apv-stock':'apv-stock apv-stock--none'}>
                        {restantes === null ? 'Se verifica al confirmar' : restantes > 0 ? `${restantes} disponibles` : 'Sin existencias'}
                      </span></div>
                    {elegido>0 && <div className="apx-selected"><CheckCircle2 size={14}/>{elegido} en tu reserva</div>}
                  </article>;
                })}</div>}
              {encontrados.length > visibles.length && <button type="button" className="apv-more" onClick={() => setLimite(v=>v+24)}>
                Ver más productos ({encontrados.length - visibles.length} restantes) <ChevronDown size={16}/></button>}
            </>}
          </div>
        </div>

        <div className="apv-right">
          <div className="apv-panel apv-cart">
            <div className="apv-panel-header"><div><span className="apv-kicker">PASO 2 · RESERVA</span>
              <h3><ShoppingBasket size={22}/> Productos seleccionados</h3></div>
              <span className="apv-count">{resumen.unidades} unidades</span></div>
            {!carrito.length ? <div className="apv-empty"><ShoppingBasket size={30}/><strong>Carrito vacío</strong>
              <p>Escanea un código o agrega productos con el botón +.</p></div> : <>
              <div className="apv-cart-items" aria-label="Carrito del apartado">{carrito.map(item=><div key={item.id} className="apv-cart-line apx-cart-line">
                <div className="apv-cart-title"><strong>{item.nombre}</strong><small>{dineroApartados(item.precioVentaUnitario)} c/u</small></div>
                <div className="apv-cart-controls">
                  <button type="button" aria-label={`Quitar unidad de ${item.nombre}`} disabled={guardando || redIncierta || item.cantidad<=1}
                    onClick={() => cambiarCantidad(item.id,item.cantidad-1)}><Minus size={16}/></button>
                  <span aria-label={`Cantidad: ${item.cantidad}`}>{item.cantidad}</span>
                  <button type="button" aria-label={`Añadir unidad de ${item.nombre}`} disabled={guardando || redIncierta || (item.stockActual!==null && item.cantidad>=item.stockActual)}
                    onClick={() => cambiarCantidad(item.id,item.cantidad+1)}><Plus size={16}/></button>
                </div>
                <strong className="apv-line-total">{dineroApartados(item.cantidad * item.precioVentaUnitario)}</strong>
                <div className="apx-cart-actions">
                  {cantidadEditando[item.id]===undefined ? <button type="button" className="apx-edit" disabled={guardando || redIncierta}
                    onClick={() => editarCantidad(item.id,String(item.cantidad))}><Edit3 size={15}/> Editar</button> :
                    <div className="apx-quantity-editor"><label htmlFor={`apx-cant-${item.id}`}>Cantidad</label>
                      <InputNumero maxDigits={8} decimales={0} id={`apx-cant-${item.id}`} autoFocus type="number" min="1" step="1" inputMode="numeric" value={cantidadEditando[item.id]}
                        disabled={guardando || redIncierta} onChange={(e)=>editarCantidad(item.id,e.target.value)}
                        onKeyDown={(e)=>{if(e.key==='Enter'){e.preventDefault();confirmarCantidad(item.id,cantidadEditando[item.id]);} if(e.key==='Escape'){e.preventDefault();setCantidadEditando(v=>{const n={...v};delete n[item.id];return n;});}}}/>
                      <button type="button" onClick={()=>confirmarCantidad(item.id,cantidadEditando[item.id])}>Guardar</button></div>}
                  <button type="button" className="apv-delete" aria-label={`Eliminar ${item.nombre}`} title="Quitar del carrito (podrás deshacer)"
                    disabled={guardando || redIncierta} onClick={()=>eliminar(item.id)}><Trash2 size={16}/><span>Eliminar</span></button>
                </div>
              </div>)}</div>
              <div className="apx-cart-foot"><span>Los cambios del carrito no alteran el inventario hasta confirmar.</span>
                <button type="button" className="apv-clear" disabled={guardando || redIncierta} onClick={()=>setModal('vaciar')}><Trash2 size={15}/> Vaciar selección</button></div>
            </>}
            <div className="apv-total"><span>Total de la reserva</span><strong>{dineroApartados(resumen.total)}</strong></div>
          </div>
          <div className="apv-panel apv-checkout"><span className="apv-kicker">PASO 3 · CLIENTE Y ABONO</span>
            <h3><UserRound size={21}/> Completar apartado</h3>
            <label htmlFor="apv-nombre">Nombre del cliente <b>*</b></label>
            <input id="apv-nombre" type="text" required maxLength={150} value={clienteNombre} autoComplete="name" disabled={guardando}
              placeholder="Ej.: Laura Martínez" onChange={e=>setClienteNombre(e.target.value)} />
            <label htmlFor="apv-telefono">Teléfono <small>(opcional)</small></label>
            <input id="apv-telefono" type="tel" maxLength={30} value={clienteTelefono} autoComplete="tel" disabled={guardando}
              placeholder="Ej.: 310 123 4567" onChange={e=>setClienteTelefono(e.target.value)} />
            <label htmlFor="apv-abono">Abono inicial <b>*</b></label>
            <InputNumero maxDigits={12} decimales={0} id="apv-abono" type="number" min="1" max={Math.max(1,resumen.total)} step="1" inputMode="numeric"
              value={abonoInicial} placeholder="Ej.: 5000" disabled={guardando || !carrito.length} onChange={e=>setAbonoInicial(e.target.value)} required />
            {carrito.length>0 && <div className="apx-quick-pay" aria-label="Valores rápidos de abono">
              <button type="button" onClick={()=>setAbonoInicial(String(Math.max(1,Math.floor(resumen.total*.25))))}>25 %</button>
              <button type="button" onClick={()=>setAbonoInicial(String(Math.max(1,Math.floor(resumen.total*.5))))}>50 %</button>
              <button type="button" onClick={()=>setAbonoInicial(String(resumen.total))}>Total</button>
            </div>}
            <p className="apv-hint">El abono debe ser un valor entero mayor a $0 y no superar el total. No hay mínimo porcentual.</p>
            <div className="apv-summary"><div><span>Total</span><strong>{dineroApartados(resumen.total)}</strong></div>
              <div><span>Abono inicial</span><strong>{dineroApartados(resumen.abono)}</strong></div>
              <div className="apv-pending"><span>Saldo pendiente</span><strong>{dineroApartados(resumen.saldo)}</strong></div></div>
            {!puedeCrear && !guardando && !redIncierta && <p className="apx-validation-hint"><CircleHelp size={15}/>{avisoValidacion}</p>}
            <button type="submit" className="apv-primary" disabled={!puedeCrear}>
              {guardando ? <><LoaderCircle size={18} className="apx-spin"/> Guardando...</> : <><ClipboardCheck size={18}/> Revisar y confirmar</>}
            </button>
            <p className="apv-footnote">Al confirmar se registrará una única reserva y el descuento de inventario.</p>
          </div>
        </div>
      </form>

      {modal && <div className="apx-modal-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget&&!guardando)setModal(null);}}>
        <section role="dialog" aria-modal="true" aria-labelledby="apx-modal-title" className="apx-modal" ref={modalRef} tabIndex={-1}>
          <header><h2 id="apx-modal-title">{modal==='vaciar'?'¿Vaciar la selección?':'Confirmar nuevo apartado'}</h2>
            <button type="button" disabled={guardando} aria-label="Cerrar confirmación" onClick={()=>setModal(null)}><X size={20}/></button></header>
          {modal==='vaciar'? <p>Se quitarán <strong>{resumen.unidades} unidades</strong> del carrito. No se modificará el inventario ni se borrará ningún apartado ya guardado.</p> : <>
            <p>Revisa estos datos antes de reservar mercancía. Esta operación no debe enviarse dos veces.</p>
            <div className="apx-review"><div><span>Cliente</span><strong>{clienteNombre.trim()}</strong></div>
              <div><span>Productos</span><strong>{carrito.length} referencias · {resumen.unidades} unidades</strong></div>
              <div><span>Total</span><strong>{dineroApartados(resumen.total)}</strong></div>
              <div><span>Abono</span><strong>{dineroApartados(resumen.abono)}</strong></div>
              <div><span>Saldo</span><strong>{dineroApartados(resumen.saldo)}</strong></div></div>
            <p className="apx-review-note"><AlertCircle size={17}/> El stock se descontará ahora; podrás registrar abonos posteriormente en Apartados activos.</p>
          </>}
          <footer><button className="apv-secondary" type="button" disabled={guardando} onClick={()=>setModal(null)}>Volver y editar</button>
            {modal==='vaciar'?<button type="button" className="apx-danger" onClick={()=>{actualizarCarrito([]);setUltimoQuitado(null);setModal(null);setMensaje('Carrito vaciado.');}}><Trash2 size={17}/> Vaciar carrito</button>:
              <button type="button" className="apv-primary" disabled={guardando} onClick={()=>void registrar()}>
                {guardando?<><LoaderCircle size={18} className="apx-spin"/> Registrando...</>:<><Check size={18}/> Confirmar reserva</>}</button>}
          </footer>
        </section></div>}
    </section>
  );
}
