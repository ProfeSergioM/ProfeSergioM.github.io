// METRO DE SANTIAGO — interfaz: mapa, herramientas, paneles, reloj y guardado.
(function () {
'use strict';
const M = window.METRO, RR = window.REDREAL, REF = window.REFERENCIA || null, C = window.CIUDAD;
const ciu = M.prepararCiudad(C);
const redReal = RR.armarRedReal(ciu, { futuras: true });
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const can = $('#mapa'), ctx = can.getContext('2d');
const CLAVE = 'metro-santiago-v1', CLAVE_NIVEL = 'metro-santiago-nivel';
// nivel de detalle de la pantalla: 'normal' (simple, para jugar) o 'experto' (todos los indicadores y gráficos)
let nivel = (() => { try { return localStorage.getItem(CLAVE_NIVEL) || 'normal'; } catch (e) { return 'normal'; } })();
const normal = () => nivel === 'normal';
function ponerNivel(n) {
  nivel = n; try { localStorage.setItem(CLAVE_NIVEL, n); } catch (e) { /* sin preferencia guardada */ }
  document.body.classList.toggle('normal', normal());
  $('#nivel').innerHTML = normal() ? '🎮<span> Normal</span>' : '📊<span> Experto</span>';
  $('#nivel').title = normal() ? 'Pasar al modo experto: todos los indicadores, frecuencias punta/valle y gráficos' : 'Pasar al modo normal: pantalla simple';
  $$('#tipos [data-t]').forEach(b => { b.textContent = normal() ? b.dataset.n : b.dataset.x; });
  $('#verRealTxt').textContent = normal() ? 'Ver el Metro real' : 'Red real';
  $('#viajesTxt').textContent = normal() ? 'Pasajeros/día' : 'Viajes/día';
  if (normal()) {
    if (V.pestana === 'comparar') V.pestana = 'red';
    if (!['pob', 'emp', 'nada'].includes(V.capa)) { V.capa = 'pob'; $$('#capas [data-c]').forEach(x => x.classList.toggle('act', x.dataset.c === 'pob')); }
    if (V.verPlan) { V.verPlan = false; $('#verPlan').checked = false; }
  }
  marcarPestana();
  ultimoPanel = ''; sucioPanel = true; if (V.trazo) mostrarTrazo(); if (E) refrescarBarra(); pintar();
}
const fmt = (v, d = 0) => v == null || !isFinite(v) ? '—' : v.toLocaleString('es-CL', { maximumFractionDigits: d, minimumFractionDigits: d });
const mil = v => v >= 1e6 ? fmt(v / 1e6, 2) + ' M' : v >= 1e4 ? fmt(v / 1000) + ' mil' : fmt(v);
// insignia circular con el número de la línea, como en la señalética del Metro
const insignia = (L, li) => { const n = (/(\d+[A-Za-z]?)\s*$/.exec(L.nombre || '') || [])[1] || String((li || 0) + 1); return `<span class="insignia" style="background:${L.color}">${n}</span>`; };
const plata = v => (v < 0 ? '−' : '') + 'US$ ' + fmt(Math.abs(v)) + ' M';

// ---------------------------------------------------------------- vista
const V = { cx: 0, cy: -4, esc: 22, W: 0, H: 0, dpr: 1, herr: 'mirar', tipo: 'tunel', capa: 'pob', verReal: true, verPlan: false, trazo: null, raton: null, sel: null, vel: 0, pestana: 'red' };
V.sx = x => V.W / 2 + (x - V.cx) * V.esc;
V.sy = y => V.H / 2 - (y - V.cy) * V.esc;
V.wx = px => V.cx + (px - V.W / 2) / V.esc;
V.wy = py => V.cy - (py - V.H / 2) / V.esc;
function tamaño() { V.dpr = window.devicePixelRatio || 1; V.W = innerWidth; V.H = innerHeight; can.width = V.W * V.dpr; can.height = V.H * V.dpr; if (!(V.esc >= 6)) V.esc = Math.max(6, Math.min(V.W, V.H) / 38); pintar(); }
addEventListener('resize', tamaño);

// ---------------------------------------------------------------- estado
let E = null, meta = 2025, sucioPanel = true, extraMapa = { incidentes: [], eventos: [] }, finMostrado = false;
const presupuesto = REF ? REF.presupuesto : RR.presupuestoReal(redReal);

function nueva(modo, añoMeta) {
  meta = añoMeta;
  if (modo === 'arena') {
    const total = Object.entries(presupuesto).filter(([a]) => +a <= añoMeta).reduce((s, [, v]) => s + v, 0);
    E = M.nuevaPartida(ciu, { modo: 'arena', inicio: añoMeta + 0.5, caja: total });
  } else {
    E = M.nuevaPartida(ciu, { modo: 'historia', presupuesto, semilla: (Math.random() * 1e9) | 0 });
  }
  E.meta = meta; finMostrado = false;
  M.noticia(E, 'hito', modo === 'arena'
    ? `Caja de arena: Santiago ${añoMeta} sin metro y US$ ${fmt(E.caja)} M (lo mismo que invirtió el Metro real hasta ${añoMeta}). Las obras se inauguran al instante.`
    : 'Mayo de 1969: el gobierno aprueba el plan de Metro para Santiago. La inyección de recursos sigue la inversión real año a año; si tu red rinde más que la real, el Estado pone más.');
  E.sucio = true; pedirEval();
  sucioPanel = true; pintar();
}

function guardar() {
  try { const copia = Object.assign({}, E, { eval: null }); localStorage.setItem(CLAVE, JSON.stringify({ E: copia, meta })); } catch (e) { /* sin guardado */ }
}
function cargar() {
  try { const t = localStorage.getItem(CLAVE); if (!t) return false; const o = JSON.parse(t); E = o.E; meta = o.meta || 2025; E.sucio = true; E.pideEval = true; return true; } catch (e) { return false; }
}

// ---------------------------------------------------------------- evaluación en segundo plano
const trabajador = new Worker('trabajador.js');
let wId = 0, enVuelo = null; const pendientes = new Map();
trabajador.onmessage = (m) => { const cb = pendientes.get(m.data.id); pendientes.delete(m.data.id); cb && cb(m.data.ev); };
function evaluarAsync(red, fecha, op) { return new Promise(res => { const id = ++wId; pendientes.set(id, res); trabajador.postMessage({ id, red, fecha, op }); }); }
function pedirEval() {
  if (!E || enVuelo) return;
  E.sucio = false; E.pideEval = false;
  const red = JSON.parse(JSON.stringify(E.red)), f = E.fecha;
  const yo = E;
  // en la caja de arena la red se supone construida hace tiempo: sin período de maduración
  enVuelo = evaluarAsync(red, f, E.modo === 'arena' ? { maduracion: false } : {}).then(ev => {
    enVuelo = null;
    if (yo !== E) { pedirEval(); return; }                        // cambió la partida
    if (!E.eval || E.eval.fecha <= ev.fecha) E.eval = ev;          // no pisar una evaluación más nueva
    sucioPanel = true; pintar(); if (E.sucio || E.pideEval) pedirEval();
  });
}

// ---------------------------------------------------------------- reloj
const PASOS = [0, 1, 3, 12]; let acumulado = 0, ultimo = performance.now();
function tic(t) {
  const dt = Math.min(0.25, (t - ultimo) / 1000); ultimo = t;
  if (E && E.modo === 'historia' && V.vel > 0 && $('#modal').hidden) {
    acumulado += dt * PASOS[V.vel];
    // el reloj espera a la evaluación si la red cambió
    while (acumulado >= 1 && !enVuelo && !(E.sucio || E.pideEval)) {
      acumulado -= 1;
      const r = M.avanzarMes(ciu, E, REF, { async: true });
      extraMapa.incidentes = r.incidentes; extraMapa.eventos = r.eventos.filter(x => x.asist > 12000);
      if (r.aperturas.length) aviso('Inauguración: ' + r.aperturas.map(p => p.nombre).join(', '));
      if (Math.round((E.fecha % 1) * 12) === 0) guardar();
      sucioPanel = true;
      if (E.fecha >= meta + 1 - 1e-6 && !finMostrado) { finMostrado = true; V.vel = 0; marcarVel(); mostrarFinal(); break; }
    }
    if (E.sucio || E.pideEval) pedirEval();
    if (acumulado > 2) acumulado = 2;
  }
  if (sucioPanel) { sucioPanel = false; refrescarBarra(); refrescarPanel(); }
  pintar();
  requestAnimationFrame(tic);
}

// ---------------------------------------------------------------- dibujo
let pintarPendiente = false;
function pintar() { if (!E) return; DIBUJO.dibujar(ctx, V, E, ciu, Object.assign({ redReal }, extraMapa)); }

// ---------------------------------------------------------------- barra superior
function refrescarBarra() {
  if (!E) return;
  $('#fecha').textContent = M.fechaTxt(E.fecha);
  $('#caja').textContent = plata(E.caja);
  const año = Math.floor(E.fecha + 1e-6);
  if (E.modo === 'historia') { const b = presupuesto[año] || 0; $('#pres').innerHTML = plata(b * (1 + E.delta)) + ` <small class="${E.delta >= 0 ? 'mas' : 'menos'}">${E.delta >= 0 ? '+' : ''}${fmt(E.delta * 100)}%</small>`; }
  else $('#pres').textContent = 'todo de una vez';
  $('#rep').textContent = (normal() ? (E.reputacion >= 65 ? '😀 ' : E.reputacion >= 45 ? '😐 ' : '😠 ') : '') + fmt(E.reputacion) + ' %';
  $('#viajes').textContent = E.eval ? mil(E.eval.viajesDia * M.factorDemanda(E, E.fecha)) : (enVuelo ? 'calculando…' : '0');
  const r = REF && REF.anual[meta];
  const tuyo = E.eval ? E.eval.horasDia : 0;
  if (normal()) {
    // puntaje: horas ahorradas por tu red como % de las del Metro real en el mismo año
    const ra = REF && REF.anual[Math.floor(E.fecha + 1e-6)], pct = ra && ra.horasDia > 0 ? 100 * tuyo / ra.horasDia : null;
    $('#metaTxt').textContent = `Tu red vs el Metro real · meta ${meta}`;
    $('#metaVal').innerHTML = pct == null ? (tuyo > 0 ? '¡Vas adelante!' : '—') : `<span class="${pct >= 100 ? 'mas' : ''}">${fmt(pct)}%</span>`;
  } else {
    $('#metaTxt').textContent = E.modo === 'arena' ? `Santiago ${meta}: tu red vs la real` : `Meta ${meta}: horas ahorradas/día`;
    $('#metaVal').innerHTML = `${mil(tuyo)} <small>vs ${r ? mil(r.horasDia) : '—'} real</small>`;
  }
  $('#vel').style.display = E.modo === 'arena' ? 'none' : '';
}
function marcarVel() { $$('#vel button').forEach(b => b.classList.toggle('act', +b.dataset.v === V.vel)); }
$$('#vel button').forEach(b => b.onclick = () => { V.vel = +b.dataset.v; marcarVel(); });

// ---------------------------------------------------------------- herramientas
function ponerHerr(h) {
  V.herr = h; V.trazo = null; $('#trazo').hidden = true;
  $$('#herr [data-h]').forEach(b => b.classList.toggle('act', b.dataset.h === h));
  can.classList.toggle('trazando', h !== 'mirar');
  if (h === 'nueva') V.trazo = { puntos: [], tipos: [], extiende: null, color: M.COLORES[E.red.lineas.length % M.COLORES.length] };
  if (h === 'extender') aviso('Haz clic en la estación terminal de la línea que quieres extender.');
  pintar();
}
$$('#herr [data-h]').forEach(b => b.onclick = () => ponerHerr(b.dataset.h));
$$('#tipos [data-t]').forEach(b => b.onclick = () => { V.tipo = b.dataset.t; $$('#tipos [data-t]').forEach(x => x.classList.toggle('act', x === b)); });
$$('#capas [data-c]').forEach(b => b.onclick = () => { V.capa = b.dataset.c; $$('#capas [data-c]').forEach(x => x.classList.toggle('act', x === b)); pintar(); });
$('#verReal').onchange = e => { V.verReal = e.target.checked; pintar(); };
$('#verPlan').onchange = e => { V.verPlan = e.target.checked; if (V.verPlan) { V.verReal = true; $('#verReal').checked = true; } pintar(); };
let avisoT = 0;
function aviso(t) { const a = $('#aviso'); a.textContent = t; a.hidden = false; clearTimeout(avisoT); avisoT = setTimeout(() => { a.hidden = true; }, 4200); }

// ---------------------------------------------------------------- nombres de estaciones
// Nombre de la calle que cruza la línea en ese punto (como las estaciones reales): se prefieren avenidas
// perpendiculares al trazado, después calles locales o lugares cercanos; nunca la avenida por la que va la línea.
function nombrar(x, y, previo, dirAng) {
  const N = C.nombres, cand = [];
  for (let k = 0; k < N.p.length; k += 5) {
    const d = M.dist(x, y, N.p[k], N.p[k + 1]); if (d > 0.55) continue;
    const ang = N.p[k + 3], cl = N.p[k + 4];
    let costo = d + (cl === 1 ? 0.08 : cl === 2 ? 0.05 : 0);
    if (ang >= 0 && dirAng != null) { const dif = Math.abs(((ang - dirAng) % 180 + 180) % 180); const paralelo = Math.min(dif, 180 - dif) < 30; if (paralelo) costo += 0.8; }
    cand.push([costo, N.dic[N.p[k + 2]]]);
  }
  cand.sort((a, b) => a[0] - b[0]);
  const vistos = []; for (const [, n] of cand) if (!vistos.includes(n)) vistos.push(n);
  let nom = vistos.find(n => !previo || previo !== n) || vistos[0];
  if (!nom) { // comuna de la zona más cercana
    let bi = 0, bd = 1e9; for (let i = 0; i < ciu.n; i++) { const d = M.dist(x, y, ciu.x[i], ciu.y[i]); if (d < bd) { bd = d; bi = i; } }
    nom = C.comunas[ciu.comuna[bi]].nombre;
  }
  nom = nom.replace(/^(Avenida|Av\.|Calle|Autopista)\s+/i, '');
  const usados = new Set(E.red.est.map(s => s.nombre).concat(V.trazo ? V.trazo.puntos.map(p => p.nombre) : []));
  let n = nom, k = 2; while (usados.has(n)) n = nom + ' ' + (k++);
  return n;
}

// ---------------------------------------------------------------- selección en el mapa
function estacionCerca(px, py, rad = 12) {
  let best = null, bd = rad;
  for (const s of E.red.est) { const d = Math.hypot(V.sx(s.x) - px, V.sy(s.y) - py); if (d < bd) { bd = d; best = s; } }
  return best;
}
function lineasDe(id) { return E.red.lineas.map((L, li) => [L, li]).filter(([L]) => L.seq.includes(id)); }

function clicMapa(px, py, derecho) {
  if (!E) return;
  const x = V.wx(px), y = V.wy(py);
  if (V.herr === 'mirar') {
    const s = estacionCerca(px, py);
    V.sel = s ? { est: s.id } : null; if (s) { V.pestana = 'red'; marcarPestana(); }
    sucioPanel = true; pintar(); return;
  }
  const T = V.trazo;
  if (derecho) { if (T && T.puntos.length >= 2) terminarTrazo(); return; }
  if (V.herr === 'extender' && (!T || T.extiende == null)) {
    const s = estacionCerca(px, py);
    if (!s) { aviso('Elige una estación terminal.'); return; }
    const ls = lineasDe(s.id).filter(([L]) => L.seq[0] === s.id || L.seq[L.seq.length - 1] === s.id);
    if (!ls.length) { aviso('Esa estación no es terminal de ninguna línea.'); return; }
    const [L, li] = ls[0];
    V.trazo = { puntos: [{ x: s.x, y: s.y, est: s.id, nombre: s.nombre }], tipos: [], extiende: li, alInicio: L.seq[0] === s.id && L.seq.length > 1 };
    aviso(`Extendiendo ${L.nombre} desde ${s.nombre}. Clic para agregar estaciones; clic derecho o Enter para terminar.`);
    mostrarTrazo(); pintar(); return;
  }
  const s = estacionCerca(px, py);
  if (s) {
    if (T.puntos.some(p => p.est === s.id)) { if (T.puntos.length >= 2 && T.puntos[T.puntos.length - 1].est === s.id) terminarTrazo(); return; }
    T.puntos.push({ x: s.x, y: s.y, est: s.id, nombre: s.nombre, combina: true });
  } else {
    const u = T.puntos[T.puntos.length - 1];
    if (u && M.dist(u.x, u.y, x, y) < 0.35) { aviso('Muy cerca de la estación anterior (mínimo 350 m).'); return; }
    const dirAng = u ? (Math.atan2(y - u.y, x - u.x) * 180 / Math.PI + 360) % 180 : null;
    T.puntos.push({ x, y, nueva: true, nombre: nombrar(x, y, u && u.nombre, dirAng) });
  }
  if (T.puntos.length > 1) T.tipos.push(V.tipo);
  T.eval = null;
  mostrarTrazo(); pintar();
}

// ---------------------------------------------------------------- panel del trazo
function trazadoMotor() {
  const T = V.trazo;
  return { puntos: T.puntos.map(p => p.est != null ? { est: p.est, x: p.x, y: p.y, combina: !!p.combina } : { x: p.x, y: p.y, nueva: true, nombre: p.nombre }), tipos: T.tipos.slice(), extiende: T.extiende, alInicio: T.alInicio };
}
function mostrarTrazo() {
  const T = V.trazo, el = $('#trazo');
  if (!T || !T.puntos.length) { el.hidden = true; return; }
  el.hidden = false;
  const tr = trazadoMotor();
  const pres = T.puntos.length > 1 ? M.presupuestar(ciu, E.red, E.fecha, tr) : null;
  const titulo = T.extiende != null ? 'Extensión de ' + E.red.lineas[T.extiende].nombre : 'Nueva línea ' + (E.red.lineas.length + 1);
  let h = `<div class="fila"><b>${titulo}</b><small>${T.puntos.length} estaciones</small></div>`;
  if (pres) {
    const anual = M.ingresoBase(E, Math.floor(E.fecha + 1e-6)) * (1 + (E.delta || 0));
    const fEst = E.modo === 'arena' ? E.fecha : M.estimarAperturas(E, { costo: pres.costo, dur: pres.dur })._nueva;
    const abreTxt = E.modo === 'arena' ? 'al tiro' : fEst == null ? 'sin fecha: no alcanza la plata' : M.fechaTxt(fEst) + (fEst > E.fecha + pres.dur + 0.1 ? ` <small class="menos">(${fmt(fEst - E.fecha, 1)} años: faltará plata)</small>` : ` <small>(${fmt(pres.dur, 1)} años de obras)</small>`);
    h += `<div class="fila"><span>Largo</span><span>${fmt(pres.km, 1)} km</span></div>
      <div class="fila"><span>Costo (obra + ${pres.trenes} trenes)</span><span>${plata(pres.costo)}</span></div>
      <div class="fila"><span>Duración de obras</span><span>${E.modo === 'arena' ? 'inmediata' : fmt(pres.dur, 1) + ' años con toda la plata'}</span></div>
      <div class="fila"><span>Apertura estimada</span><span>${abreTxt}</span></div>
      <div class="fila"><span>Gasto por año</span><span>${E.modo === 'arena' ? '—' : plata(pres.costo / pres.dur)}</span></div>`;
    if (E.modo === 'historia' && anual > 0 && pres.costo / pres.dur > anual * 1.2) h += `<small class="menos">Ojo: necesita más que el presupuesto anual actual (${plata(anual)}); avanzará más lento.</small>`;
    if (E.modo === 'arena' && pres.costo > E.caja) h += `<small class="menos">No alcanza la caja (${plata(E.caja)}).</small>`;
    if (normal()) {
      h = `<div class="fila"><b>${titulo}</b><small>${T.puntos.length} estaciones · ${fmt(pres.km, 1)} km</small></div>
        <div class="fila"><span>Cuesta</span><span>${plata(pres.costo)}</span></div>
        <div class="fila"><span>${E.modo === 'arena' ? 'Abre' : 'Abriría'}</span><span>${abreTxt}</span></div>`;
      if (E.modo === 'historia' && anual > 0 && pres.costo / pres.dur > anual * 1.2) h += `<small class="menos">Es cara para el presupuesto de hoy: las obras irán más lento.</small>`;
      if (E.modo === 'arena' && pres.costo > E.caja) h += `<small class="menos">No te alcanza la plata (tienes ${plata(E.caja)}).</small>`;
      if (T.eval === 'calculando') h += `<p><small>Calculando pasajeros…</small></p>`;
      else if (T.eval) {
        const e = T.eval, r = REF && REF.anual[meta], ref = r && r.invertido > 0 ? r.horasDia / r.invertido : null;
        const razon = ref ? (e.dh / pres.costo) / ref : 1, n = razon >= 1.3 ? 3 : razon >= 0.7 ? 2 : e.dh > 0 ? 1 : 0;
        h += `<div class="fila" style="align-items:center;margin-top:6px"><span>Rendimiento</span><span class="estrellas" title="Horas ahorradas por cada dólar, comparado con el Metro real">${'★'.repeat(n)}<i>${'★'.repeat(3 - n)}</i></span></div>
          <div class="fila"><span>Pasajeros nuevos/día</span><span class="mas">+${mil(e.dv)}</span></div>
          ${e.sat > 1 ? `<small class="menos">Los trenes irían repletos en punta: después súbele la frecuencia o compra trenes.</small>` : ''}`;
      }
    } else if (T.eval === 'calculando') h += `<p><small>Evaluando la demanda…</small></p>`;
    else if (T.eval) {
      const e = T.eval;
      h += `<h3>Efecto estimado al abrir (${e.año})</h3>
        <div class="fila"><span>Viajes en metro/día</span><span class="mas">+${mil(e.dv)}</span></div>
        <div class="fila"><span>Horas ahorradas/día</span><span class="mas">+${mil(e.dh)}</span></div>
        <div class="fila"><span>Horas/día por cada US$ 1 M</span><span>${fmt(e.dh / pres.costo, 0)}</span></div>
        <div class="fila"><span>Saturación máx. de la línea</span><span class="${e.sat > 1 ? 'menos' : ''}">${fmt(e.sat * 100)}%</span></div>`;
    }
  } else h += normal() ? '<small>Toca el mapa para poner estaciones. Si tocas una estación que ya existe, haces una combinación.</small>' : '<small>Haz clic en el mapa para poner estaciones. Clic sobre una estación existente = combinación.</small>';
  h += `<div class="acc">
    <button class="prim" id="tzConstruir" ${!pres || (E.modo === 'arena' && pres.costo > E.caja) ? 'disabled' : ''}>${E.modo === 'arena' || normal() ? 'Construir' : 'Licitar y construir'}</button>
    <button id="tzEvaluar" ${!pres ? 'disabled' : ''}>${normal() ? '¿Cuántos pasajeros?' : 'Evaluar demanda'}</button>
    <button id="tzDeshacer">Deshacer</button><button class="peligro" id="tzCancelar">Descartar</button></div>
    <small>${normal() ? 'Cada tramo se construye con el tipo de obra elegido a la izquierda.' : 'Tipo de obra de cada tramo: el que esté elegido a la izquierda al poner la estación. Enter termina · Retroceso deshace · Esc descarta.'}</small>`;
  el.innerHTML = h;
  $('#tzConstruir').onclick = construirTrazo;
  $('#tzEvaluar').onclick = evaluarTrazo;
  $('#tzDeshacer').onclick = deshacer;
  $('#tzCancelar').onclick = () => ponerHerr(V.herr === 'extender' ? 'extender' : 'nueva');
}
function terminarTrazo() { mostrarTrazo(); evaluarTrazo(); }
function deshacer() {
  const T = V.trazo; if (!T || !T.puntos.length) return;
  if (T.extiende != null && T.puntos.length === 1) { ponerHerr('extender'); return; }
  T.puntos.pop(); if (T.tipos.length >= T.puntos.length) T.tipos.pop(); T.eval = null; mostrarTrazo(); pintar();
}
// aplica un trazado como si estuviera abierto, en una copia de la red
function redConTrazo(red, tr, fecha) {
  const e2 = { red: JSON.parse(JSON.stringify(red)), fecha, noticias: [], modo: 'arena', caja: 1e9 };
  // todo lo que está en obra se supone terminado
  for (const L of e2.red.lineas) for (const t of L.tramos) if (t.abre == null) t.abre = fecha;
  for (const p of e2.red.proyectos) if (p.abre == null) { p.abre = fecha; const L = e2.red.lineas.find(l => l.id === p.linea); if (L) L.trenes += p.trenes; }
  if (tr) {
    const p = M.proyectarObra(ciu, e2, tr);
    const L = e2.red.lineas.find(l => l.id === p.linea);
    for (const t of L.tramos) if (t.proy === p.id) t.abre = fecha;
    L.trenes += p.trenes;
    return { red: e2.red, linea: e2.red.lineas.indexOf(L) };
  }
  return { red: e2.red };
}
async function evaluarTrazo() {
  const T = V.trazo; if (!T || T.puntos.length < 2) return;
  const tr = trazadoMotor(), pres = M.presupuestar(ciu, E.red, E.fecha, tr);
  const fAbre = E.modo === 'arena' ? E.fecha : Math.min(meta + 0.5, Math.floor(E.fecha + pres.dur) + 0.5);
  T.eval = 'calculando'; mostrarTrazo();
  const base = redConTrazo(E.red, null, fAbre), con = redConTrazo(E.red, tr, fAbre);
  const [e0, e1] = await Promise.all([evaluarAsync(base.red, fAbre, { maduracion: false }), evaluarAsync(con.red, fAbre, { maduracion: false })]);
  if (V.trazo !== T) return;
  T.eval = { año: Math.floor(fAbre), dv: e1.viajesDia - e0.viajesDia, dh: e1.horasDia - e0.horasDia, sat: e1.porLinea[con.linea] ? e1.porLinea[con.linea].sat : 0 };
  mostrarTrazo();
}
function construirTrazo() {
  const T = V.trazo; if (!T || T.puntos.length < 2) return;
  const tr = trazadoMotor();
  const p = M.proyectarObra(ciu, E, tr, null, T.color);
  if (E.modo === 'arena') {
    const L = E.red.lineas.find(l => l.id === p.linea);
    E.caja -= p.costo; p.gastado = p.costo; p.abre = E.fecha;
    for (const t of L.tramos) if (t.proy === p.id) t.abre = E.fecha;
    L.trenes += p.trenes;
  }
  E.sucio = true; pedirEval(); guardar();
  aviso(E.modo === 'arena' ? `${p.nombre} construida.` : `Obras iniciadas: ${p.nombre}. Apertura estimada ${M.fechaTxt(E.fecha + p.dur)}.`);
  ponerHerr('mirar'); sucioPanel = true;
}

// ---------------------------------------------------------------- panel derecho
function marcarPestana() { $$('#pestanas button').forEach(b => b.classList.toggle('act', b.dataset.p === V.pestana)); sucioPanel = true; }
$$('#pestanas button').forEach(b => b.onclick = () => { V.pestana = b.dataset.p; marcarPestana(); });
let ultimoPanel = '';
function refrescarPanel() {
  if (!E) return;
  const el = $('#contenido');
  // no redibujar mientras se arrastra un control
  if (document.activeElement && el.contains(document.activeElement) && document.activeElement.type === 'range') return;
  let h = '';
  if (V.pestana === 'red') h = panelRed();
  else if (V.pestana === 'obras') h = panelObras();
  else if (V.pestana === 'noticias') h = E.noticias.slice(0, 80).map(n => `<div class="noticia ${n.tipo}"><small>${M.fechaTxt(n.f)}</small>${n.txt}</div>`).join('') || '<small>Sin noticias.</small>';
  else if (!normal()) h = panelComparar(); else h = panelRedNormal();
  if (h === ultimoPanel) { if (V.pestana === 'comparar') grafico(); return; }
  ultimoPanel = h; el.innerHTML = h;
  conectarPanel();
  if (V.pestana === 'comparar') grafico();
}
function ocupacion(sat) {
  const c = sat > 1 ? 'repleto' : sat > 0.8 ? 'lleno' : 'ok', t = sat > 1 ? '😫 Repleto' : sat > 0.8 ? '😐 Lleno' : '😌 Cómodo';
  return `<div class="ocupa"><small style="min-width:70px">Hora punta</small><div class="barraP"><i class="${c}" style="width:${Math.min(100, sat * 100 / 1.4)}%"></i></div><small>${t}</small></div>`;
}
// fecha estimada en que abre la primera obra de una línea todavía cerrada
function abreLinea(L) {
  if (E.modo !== 'historia') return '';
  const est = M.estimarAperturas(E), fs = E.red.proyectos.filter(p => p.linea === L.id && p.abre == null).map(p => est[p.id]).filter(f => f != null);
  return fs.length ? ' · abre ~' + M.fechaTxt(Math.min(...fs)) : ' · sin fondos';
}
function panelRedNormal() {
  const ev = E.eval, red = E.red, año = Math.floor(E.fecha + 1e-6), r = REF && REF.anual[año];
  const tuyo = ev ? ev.horasDia : 0, pct = r && r.horasDia > 0 ? 100 * tuyo / r.horasDia : null;
  let h = `<div class="puntaje"><small>Tu red frente al Metro real · ${año}</small>
    <div class="grande ${pct >= 100 ? 'mas' : ''}">${pct == null ? (tuyo > 0 ? '¡Vas adelante!' : 'A construir') : fmt(pct) + '%'}</div>
    ${pct != null ? `<div class="barraP"><i style="width:${Math.min(100, pct)}%"></i></div>` : ''}
    <small>Tu metro ahorra <b>${mil(tuyo)}</b> horas al día a los santiaguinos${r && r.horasDia > 0 ? `; el real, ${mil(r.horasDia)}` : '; el Metro real todavía no abre'}.</small></div>`;
  if (!red.lineas.length) h += `<div class="consejo">💡 Toca <b>Nueva línea</b> y marca estaciones donde vive o trabaja harta gente (capas <b>Población</b> y <b>Empleos</b>). Une los barrios con el centro.</div>`;
  if (V.sel && V.sel.est) {
    const s = M.estPorId(red, V.sel.est);
    if (s) h += `<div class="linea" style="border-left-color:#1d1d1b"><div class="tit"><span>${s.nombre}</span></div>${lineasDe(s.id).map(([L]) => `<span style="color:${L.color}">●</span> ${L.nombre}`).join(' · ')}
      <div class="fila"><span>Pasajeros/día</span><span>${ev && ev.porEst[s.id] ? mil(ev.porEst[s.id]) : '—'}</span></div></div>`;
  }
  red.lineas.forEach((L, li) => {
    const pl = ev && ev.porLinea[li], v = M.vueltaLinea(red, L, E.fecha), nec = M.trenesNecesarios(red, L, L.hP, E.fecha);
    h += `<div class="linea" style="border-left-color:${L.color}"><div class="tit"><span>${insignia(L, li)}${L.nombre}</span><small>${fmt(v.km, 1)} km${v.km < 0.01 ? ' · en obras 🚧' + abreLinea(L) : ''}</small></div>`;
    if (pl && v.km > 0) h += `<div class="fila"><span>Pasajeros/día</span><span><b>${mil(pl.viajes)}</b></span></div>${ocupacion(pl.sat)}`;
    h += `<div class="fila"><span>Pasa un tren cada</span><span><b>${fmt(L.hP, 1)} min</b></span></div>
      <div class="botones"><button data-freq="${li}" data-d="-0.5" ${L.hP <= M.P.intervaloMin + 1e-6 ? 'disabled' : ''}>⏩ Más seguido</button><button data-freq="${li}" data-d="0.5" ${L.hP >= 10 ? 'disabled' : ''}>⏪ Menos seguido</button></div>`;
    if (v.km > 0 && L.trenes < nec) h += `<div class="fila" style="margin-top:6px;align-items:center"><small class="menos">${nec - L.trenes === 1 ? 'Falta 1 tren' : `Faltan ${nec - L.trenes} trenes`} para esa frecuencia</small><button data-tren="${li}" style="white-space:nowrap" ${E.modo === 'historia' && E.caja < M.P.costoTren * 3 ? 'disabled' : ''}>+3 trenes · ${plata(M.P.costoTren * 3)}</button></div>`;
    h += '</div>';
  });
  return h;
}
function panelRed() {
  if (normal()) return panelRedNormal();
  const ev = E.eval, red = E.red;
  let h = '';
  if (V.sel && V.sel.est) {
    const s = M.estPorId(red, V.sel.est);
    if (s) {
      const ls = lineasDe(s.id).map(([L]) => `<span style="color:${L.color}">●</span> ${L.nombre}`).join(' · ');
      const abre = Math.min(...lineasDe(s.id).flatMap(([L]) => L.tramos.filter((t, k) => L.seq[k] === s.id || L.seq[k + 1] === s.id).map(t => t.abre == null ? 9999 : t.abre)));
      h += `<h3>Estación</h3><div class="linea" style="border-left-color:#1d1d1b"><div class="tit"><span>${s.nombre}</span></div><div>${ls}</div>
        <div class="fila"><span>Entradas + salidas/día</span><span>${ev && ev.porEst[s.id] ? mil(ev.porEst[s.id]) : '—'}</span></div>
        <div class="fila"><span>Apertura</span><span>${abre < 9999 ? M.fechaTxt(abre) : 'en obras'}</span></div></div>`;
    }
  }
  h += `<h3>Indicadores · ${M.fechaTxt(E.fecha)}</h3>`;
  const r = REF && REF.anual[Math.floor(E.fecha)];
  const fila = (n, a, b, mejorAlto = true) => `<tr><td>${n}</td><td>${a}</td><td>${b}</td></tr>`;
  const km = red.lineas.reduce((s, L) => s + M.vueltaLinea(red, L, E.fecha).km, 0);
  const nEst = ev ? ev.G.ests.length : 0;
  h += `<table class="cmp"><tr><th></th><th>Tu red</th><th>Real</th></tr>
    ${fila('Km en servicio', fmt(km, 1), r ? fmt(r.km, 1) : '—')}
    ${fila('Estaciones', nEst, r ? r.est : '—')}
    ${fila('Viajes/día', ev ? mil(ev.viajesDia) : '0', r ? mil(r.viajesDia) : '—')}
    ${fila('Horas ahorradas/día', ev ? mil(ev.horasDia) : '0', r ? mil(r.horasDia) : '—')}
    ${fila('Población a ≤1 km', ev ? fmt(ev.cobertura * 100) + '%' : '0%', r ? fmt(r.cobertura * 100) + '%' : '—')}
    ${fila('Invertido', plata(invertido()), r ? plata(r.invertido) : '—')}</table>`;
  if (ev && ev.modo) h += `<small>Viajes motorizados/día: metro ${mil(ev.modo.metro)} · bus ${mil(ev.modo.bus)} · auto ${mil(ev.modo.auto)}</small>`;
  h += `<h3>Líneas</h3>`;
  if (!red.lineas.length) h += '<small>Todavía no hay líneas. Usa “Nueva línea” y haz clic en el mapa para poner estaciones.</small>';
  red.lineas.forEach((L, li) => {
    const pl = ev && ev.porLinea[li], v = M.vueltaLinea(red, L, E.fecha);
    const hReal = M.intervaloReal(red, L, E.fecha), nec = M.trenesNecesarios(red, L, L.hP, E.fecha);
    h += `<div class="linea" style="border-left-color:${L.color}"><div class="tit"><span>${insignia(L, li)}${L.nombre}</span><small>${fmt(v.km, 1)} km${v.km < 0.01 ? ' · en obras' + abreLinea(L) : ''}</small></div>`;
    if (pl && v.km > 0) {
      h += `<div class="fila"><span>Viajes/día (subidas)</span><span>${mil(pl.viajes)}</span></div>
        <div class="fila"><span>Punta: carga máx.</span><span class="${pl.sat > 1 ? 'menos' : ''}">${mil(pl.cargaMax)} / ${mil(pl.cap)} pas/h (${fmt(pl.sat * 100)}%)</span></div>
        <div class="fila"><span>Valle: carga máx.</span><span class="${pl.satValle > 1 ? 'menos' : ''}">${mil(pl.cargaValle)} / ${mil(pl.capValle)} pas/h (${fmt(pl.satValle * 100)}%)</span></div>`;
    }
    h += `<div class="ctrl"><label>Intervalo en punta: <b>${fmt(L.hP, 1)} min</b>${hReal > L.hP + 0.05 ? ` <small class="menos">(real ${fmt(hReal, 1)}: faltan trenes)</small>` : ''}</label><span></span>
        <input type="range" min="${M.P.intervaloMin}" max="10" step="0.1" value="${L.hP}" data-hp="${li}"><span></span>
        <label>Intervalo en valle: <b>${fmt(L.hV, 1)} min</b></label><span></span>
        <input type="range" min="3" max="15" step="0.5" value="${L.hV}" data-hv="${li}"><span></span>
        <span>Trenes: <b>${L.trenes}</b> <small>(necesita ${nec})</small></span><button data-tren="${li}" ${E.modo === 'historia' && E.caja < M.P.costoTren * 3 ? 'disabled' : ''}>+3 trenes · ${plata(M.P.costoTren * 3)}</button></div></div>`;
  });
  h += `<h3>Mantención</h3><div class="fila"><span>Nivel</span><span><select id="mant">${[[0.7, 'Baja (más fallas, más barato)'], [1, 'Normal'], [1.4, 'Alta (menos fallas)']].map(([v, n]) => `<option value="${v}" ${E.mantencion === v ? 'selected' : ''}>${n}</option>`).join('')}</select></span></div>`;
  return h;
}
function invertido() { return E.red.proyectos.reduce((s, p) => s + p.gastado, 0) + (E.trenesComprados || 0) * M.P.costoTren; }
function panelObras() {
  const ps = E.red.proyectos;
  let h = '<h3>En construcción</h3>';
  const act = ps.filter(p => p.abre == null), est = M.estimarAperturas(E);
  if (!act.length) h += '<small>No hay obras en curso.</small>';
  else if (E.modo === 'historia') { const b = M.ingresoBase(E, Math.floor(E.fecha + 1e-6)); h += `<div class="fila"><span>Presupuesto ${Math.floor(E.fecha + 1e-6)}</span><span>${b > 0 ? plata(b * (1 + (E.delta || 0))) : '<span class="menos">el Estado no invierte este año</span>'}</span></div>`; }
  for (const p of act) {
    const L = E.red.lineas.find(l => l.id === p.linea);
    const avance = p.gastado / p.costo, cuota = p.costo / p.dur;
    h += `<div class="linea" style="border-left-color:${L ? L.color : '#888'}"><div class="tit"><span>${p.nombre}</span><small>${fmt(p.km, 1)} km</small></div>
      <div class="barraP"><i style="width:${avance * 100}%"></i></div>
      <div class="fila"><span>Avance</span><span>${fmt(avance * 100)}% · ${plata(p.gastado)} de ${plata(p.costo)}</span></div>
      <div class="fila"><span>Inicio</span><span>${M.fechaTxt(p.inicio)}</span></div>
      ${(() => { const fe = est[p.id], plan = p.inicio + p.dur, atraso = fe == null ? null : fe - plan;
        return `<div class="fila"><span>Apertura estimada</span><span>${fe == null ? '<span class="menos">sin fecha: falta plata</span>' : M.fechaTxt(fe)}</span></div>`
          + (fe == null || atraso > 1 / 12 ? `<div class="fila"><small>Con toda la plata: ${M.fechaTxt(plan)}</small><small class="menos">${fe == null ? '' : 'atrasada ' + (atraso >= 1 ? fmt(atraso, 1) + ' años' : Math.round(atraso * 12) + ' meses')}</small></div>` : ''); })()}
      ${normal() ? '' : `<div class="fila"><span>Necesita por año</span><span>${plata(cuota)}</span></div>`}
      <button class="peligro" data-cancelar="${p.id}">Cancelar obra</button></div>`;
  }
  // financiamiento: bonos
  if (E.modo === 'historia') {
    const cap = M.capacidadBonos(E);
    h += `<h3>${normal() ? 'Pedir plata prestada (bonos)' : 'Financiamiento: bonos'}</h3>`;
    if (normal()) h += `<small>Te prestan hoy y pagas una cuota fija durante ${M.P.plazoBono} años con lo que gana el metro.</small>`;
    h += `<div class="fila"><span>Gana el metro (último año)</span><span class="${cap.margen >= 0 ? '' : 'menos'}">${plata(cap.margen)}</span></div>
      <div class="fila"><span>Deuda vigente</span><span>${cap.saldo > 0 ? plata(cap.saldo) : 'sin deuda'}</span></div>
      ${cap.servicio > 0 ? `<div class="fila"><span>Cuotas al año</span><span>${plata(cap.servicio)} de ${plata(cap.servicioMax)} posibles</span></div>` : ''}
      <div class="fila"><span>Puedes emitir hasta</span><span>${plata(cap.montoMax)}</span></div>`;
    if (!normal()) h += `<small>${M.P.plazoBono} años al ${(M.P.tasaBono * 100).toFixed(1)}% real. Límite de cuotas: ${Math.round(M.P.bonoMargen * 100)}% del margen operacional del último año + ${Math.round(M.P.bonoGarantia * 100)}% del presupuesto estatal (garantía).</small>`;
    h += `<div class="botones">${[100, 250, 500].map(v => `<button data-bono="${v}" ${v > cap.montoMax + 1e-6 ? 'disabled' : ''}>+ ${plata(v)}</button>`).join('')}</div>`;
    if (cap.montoMax >= 1 && cap.montoMax < 100) h += `<div class="botones"><button data-bono="${Math.floor(cap.montoMax)}">+ ${plata(Math.floor(cap.montoMax))} (todo lo posible)</button></div>`;
  }
  h += '<h3>Inauguradas</h3>';
  const hechas = ps.filter(p => p.abre != null);
  if (!hechas.length) h += '<small>Ninguna todavía.</small>';
  for (const p of hechas) h += `<div class="fila"><span>${p.nombre}</span><span>${M.fechaTxt(p.abre)} · ${plata(p.costo)}</span></div>`;
  if (E.modo === 'historia' && !normal()) {
    h += '<h3>Inversión real (referencia)</h3><small>El Estado entrega cada año lo que invirtió el Metro real ese año (costeado con las mismas reglas del juego), ± hasta 35% según cómo rinde tu red frente a la real y la aprobación ciudadana. La mitad del excedente operacional vuelve a la caja.</small>';
    if (REF) h += REF.etapas.map(p => `<div class="fila"><small>${p.id.replace('@', ' · ')}</small><small>${fmt(p.km, 1)} km · ${plata(p.costo)}</small></div>`).join('');
  }
  return h;
}
function panelComparar() {
  let h = `<h3>Día típico ${Math.floor(E.fecha)}: viajes en metro por hora</h3><canvas class="grafico" id="dia" style="height:120px"></canvas>
    <small>Perfil horario real del transporte público (EOD 2012). Punta mañana 6–9 h y tarde 17–20 h; el resto es valle. Las frecuencias de cada línea se ajustan en la pestaña Red.</small>
    <h3>Horas-persona ahorradas por día</h3><canvas class="grafico" id="graf"></canvas>
    <div class="ley"><span><i style="background:#e2231a"></i>Tu red</span><span><i style="background:#6e6e6a"></i>Metro real</span></div>
    <h3>Viajes en metro por día laboral</h3><canvas class="grafico" id="grafV"></canvas>
    <div class="ley"><span><i style="background:#e2231a"></i>Tu red</span><span><i style="background:#6e6e6a"></i>Red real (modelo)</span><span><i style="background:#138a3e"></i>Afluencia medida</span></div>
    <small>La línea verde es la afluencia real del Metro (memorias anuales); sirve para ver qué tan bien el modelo reproduce la red real. Incluye el salto de Transantiago (2007), el estallido y la pandemia, que el modelo aplica mes a mes en la partida.</small>`;
  const filas = E.anual.slice(-12).reverse();
  if (filas.length) {
    h += '<h3>Año a año</h3><table class="cmp"><tr><th>Año</th><th>Tus h/día</th><th>Real</th><th>Δ presup.</th></tr>';
    for (const a of filas) { const r = REF && REF.anual[a.año]; h += `<tr><td>${a.año}</td><td>${mil(a.horasDia)}</td><td>${r ? mil(r.horasDia) : '—'}</td><td class="${a.delta >= 0 ? 'mas' : 'menos'}">${a.delta >= 0 ? '+' : ''}${fmt(a.delta * 100)}%</td></tr>`; }
    h += '</table>';
  }
  h += `<h3>Cómo se mide</h3><small>Cada año se reparten los viajes de la ciudad (población y empleos por zona) entre auto, bus y metro según tiempo de caminata, espera, viaje, transbordos, congestión y hacinamiento, en punta y valle. <b>Horas ahorradas</b> es el beneficio para los usuarios frente a una ciudad sin metro. La red real se mide con el mismo modelo.</small>`;
  return h;
}
function graficoDia() {
  const g = $('#dia'); if (!g) return;
  const w = g.clientWidth, hh = g.clientHeight, d = window.devicePixelRatio || 1; g.width = w * d; g.height = hh * d;
  const c = g.getContext('2d'); c.scale(d, d);
  const per = M.perfil(), tot = E.eval ? E.eval.viajesDia * M.factorDemanda(E, E.fecha) : 0;
  const max = Math.max(...per) * Math.max(1, tot), bw = (w - 34) / 24;
  c.font = '10px Helvetica, Arial, sans-serif'; c.fillStyle = '#6e6e6a'; c.fillText(mil(max), 2, 11);
  per.forEach((p, hr) => {
    const v = p * tot, alto = max ? v / max * (hh - 30) : 0, punta = (hr >= 6 && hr < 9) || (hr >= 17 && hr < 20);
    c.fillStyle = punta ? '#e2231a' : '#0a4ea2'; c.fillRect(30 + hr * bw + 1, hh - 16 - alto, bw - 2, alto);
    if (hr % 3 === 0) { c.fillStyle = '#6e6e6a'; c.fillText(hr + 'h', 30 + hr * bw, hh - 4); }
  });
}
function grafico() {
  graficoDia();
  dibujarSeries('#graf', [[E.anual.map(a => [a.año + 0.5, a.horasDia]).concat(E.eval ? [[E.fecha, E.eval.horasDia]] : []), '#e2231a', 2.4],
    [REF ? Object.entries(REF.anual).map(([a, v]) => [+a + 0.5, v.horasDia]) : [], '#6e6e6a', 1.6]]);
  dibujarSeries('#grafV', [[E.historia.filter((h, k) => k % 3 === 0).map(h => [h.f, h.viajesDia]), '#e2231a', 2.2],
    [REF ? Object.entries(REF.anual).map(([a, v]) => [+a + 0.5, v.viajesDia]) : [], '#6e6e6a', 1.6],
    [REF && REF.afluenciaReal ? Object.entries(REF.afluenciaReal).map(([a, v]) => [+a + 0.5, v * 1e6]) : [], '#138a3e', 1.8]]);
}
function dibujarSeries(sel, series) {
  const g = $(sel); if (!g) return;
  const w = g.clientWidth, hh = g.clientHeight, d = window.devicePixelRatio || 1; g.width = w * d; g.height = hh * d;
  const c = g.getContext('2d'); c.scale(d, d);
  const a0 = 1969, a1 = Math.max(meta, Math.floor(E.fecha) + 1) + 1;
  const vis = series.map(([s, col, an]) => [s.filter(p => p[0] <= a1), col, an]);
  const max = Math.max(1, ...vis.flatMap(([s]) => s.map(p => p[1])));
  const X = a => 30 + (a - a0) / (a1 - a0) * (w - 38), Y = v => hh - 18 - v / max * (hh - 28);
  c.strokeStyle = '#ececea'; c.fillStyle = '#6e6e6a'; c.font = '10px Helvetica, Arial, sans-serif';
  for (let a = 1970; a <= a1; a += 10) { c.beginPath(); c.moveTo(X(a), 6); c.lineTo(X(a), hh - 18); c.stroke(); c.fillText(a, X(a) - 11, hh - 5); }
  c.fillText(mil(max), 2, 12);
  for (const [s, col, an] of vis) { c.strokeStyle = col; c.lineWidth = an; c.beginPath(); s.forEach(([a, v], k) => k ? c.lineTo(X(a), Y(v)) : c.moveTo(X(a), Y(v))); c.stroke(); }
  c.strokeStyle = '#1d1d1b'; c.setLineDash([3, 3]); c.beginPath(); c.moveTo(X(meta + 0.5), 6); c.lineTo(X(meta + 0.5), hh - 18); c.stroke(); c.setLineDash([]);
}
function conectarPanel() {
  $$('[data-hp]').forEach(i => { i.oninput = () => { E.red.lineas[+i.dataset.hp].hP = +i.value; i.previousElementSibling.previousElementSibling.querySelector('b').textContent = fmt(+i.value, 1) + ' min'; }; i.onchange = () => { E.sucio = true; pedirEval(); i.blur(); sucioPanel = true; }; });
  $$('[data-hv]').forEach(i => { i.oninput = () => { E.red.lineas[+i.dataset.hv].hV = +i.value; i.previousElementSibling.previousElementSibling.querySelector('b').textContent = fmt(+i.value, 1) + ' min'; }; i.onchange = () => { E.sucio = true; pedirEval(); i.blur(); sucioPanel = true; }; });
  $$('[data-freq]').forEach(b => b.onclick = () => {
    const L = E.red.lineas[+b.dataset.freq];
    L.hP = Math.round(Math.max(M.P.intervaloMin, Math.min(10, L.hP + +b.dataset.d)) * 10) / 10;
    L.hV = Math.round(Math.max(3, Math.min(15, Math.max(4, L.hP * 1.8))) * 2) / 2;   // en el valle, más espaciado que en punta
    E.sucio = true; pedirEval(); sucioPanel = true;
  });
  $$('[data-tren]').forEach(b => b.onclick = () => { const L = E.red.lineas[+b.dataset.tren]; E.caja -= 3 * M.P.costoTren; L.trenes += 3; E.trenesComprados = (E.trenesComprados || 0) + 3; E.sucio = true; pedirEval(); sucioPanel = true; });
  $$('[data-bono]').forEach(b => b.onclick = () => {
    const v = +b.dataset.bono, cuota = M.cuotaBono(v) * 12;
    if (!confirm(`¿Emitir bonos por ${plata(v)}? Pagarás ${plata(cuota)} al año durante ${M.P.plazoBono} años.`)) return;
    if (M.emitirBono(E, v)) { aviso(`Bonos emitidos: +${plata(v)} en caja.`); guardar(); sucioPanel = true; refrescarBarra(); }
  });
  $$('[data-cancelar]').forEach(b => b.onclick = () => { if (confirm('¿Cancelar la obra? Lo ya invertido se pierde.')) { M.cancelarObra(E, b.dataset.cancelar); E.sucio = true; pedirEval(); sucioPanel = true; } });
  const m = $('#mant'); if (m) m.onchange = () => { E.mantencion = +m.value; sucioPanel = true; };
}

// ---------------------------------------------------------------- información al pasar el ratón
function tooltip(px, py) {
  const tip = $('#tip');
  if (!E) { tip.hidden = true; return; }
  const s = estacionCerca(px, py);
  let h = '';
  if (s) {
    const ls = lineasDe(s.id).map(([L]) => `<span style="color:${L.color}">●</span>${L.nombre}`).join(' ');
    h = `<b>${s.nombre}</b><br>${ls}${E.eval && E.eval.porEst[s.id] ? `<br>${mil(E.eval.porEst[s.id])} entradas+salidas/día` : ''}`;
  } else {
    const x = V.wx(px), y = V.wy(py), g = C.grilla, gx = Math.floor((x - g.x0) / g.tam), gy = Math.floor((y - g.y0) / g.tam);
    const c = M.ciudadEn(ciu, Math.floor(E.fecha + 1e-6)); let pob = 0, emp = 0, com = null;
    for (let i = 0; i < ciu.n; i++) if (C.zonas.gx[i] === gx && C.zonas.gy[i] === gy) { pob += c.pob[i]; emp += c.emp[i]; com = C.comunas[ciu.comuna[i]].nombre; }
    if (com) h = `<b>${com}</b><br>${fmt(pob)} habitantes/km² · ${fmt(emp)} empleos/km²`;
    if (V.trazo && V.trazo.puntos.length) {
      const u = V.trazo.puntos[V.trazo.puntos.length - 1], d = M.dist(u.x, u.y, x, y);
      const cst = M.costoTramo(ciu, Math.floor(E.fecha), u, { x, y }, V.tipo) + M.costoEstacion(V.tipo);
      h += `${h ? '<br>' : ''}Tramo: ${fmt(d * 1.06, 2)} km · ${M.OBRAS[V.tipo].nombre} · ${plata(cst)}`;
    }
  }
  if (!h) { tip.hidden = true; return; }
  tip.innerHTML = h; tip.hidden = false;
  tip.style.left = Math.min(V.W - 280, px + 14) + 'px'; tip.style.top = (py + 14) + 'px';
}

// ---------------------------------------------------------------- ratón y toque
let arr = null; const punteros = new Map(); let pinch = null;
can.addEventListener('pointerdown', e => {
  can.setPointerCapture(e.pointerId); punteros.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (punteros.size === 2) { const [a, b] = [...punteros.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), esc: V.esc }; arr = null; return; }
  arr = { x: e.clientX, y: e.clientY, cx: V.cx, cy: V.cy, mov: 0, boton: e.button };
});
can.addEventListener('pointermove', e => {
  if (punteros.has(e.pointerId)) punteros.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinch && punteros.size === 2) { const [a, b] = [...punteros.values()]; V.esc = Math.max(6, Math.min(220, pinch.esc * Math.hypot(a.x - b.x, a.y - b.y) / pinch.d)); pintar(); return; }
  V.raton = { x: V.wx(e.clientX), y: V.wy(e.clientY) };
  if (arr) {
    const dx = e.clientX - arr.x, dy = e.clientY - arr.y; arr.mov = Math.max(arr.mov, Math.hypot(dx, dy));
    if (arr.mov > 5) { V.cx = arr.cx - dx / V.esc; V.cy = arr.cy + dy / V.esc; can.style.cursor = 'grabbing'; }
  }
  tooltip(e.clientX, e.clientY);
  pintar();
});
can.addEventListener('pointerup', e => {
  punteros.delete(e.pointerId); can.style.cursor = '';
  if (pinch) { if (punteros.size < 2) pinch = null; return; }
  if (arr && arr.mov <= 5) clicMapa(e.clientX, e.clientY, arr.boton === 2);
  arr = null;
});
can.addEventListener('pointerleave', () => { $('#tip').hidden = true; V.raton = null; });
can.addEventListener('contextmenu', e => e.preventDefault());
can.addEventListener('wheel', e => {
  e.preventDefault();
  const x = V.wx(e.clientX), y = V.wy(e.clientY), f = Math.exp(-e.deltaY * 0.0015);
  V.esc = Math.max(6, Math.min(220, V.esc * f));
  V.cx = x - (e.clientX - V.W / 2) / V.esc; V.cy = y + (e.clientY - V.H / 2) / V.esc;
  pintar();
}, { passive: false });
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
  if (e.key === ' ') { e.preventDefault(); V.vel = V.vel ? 0 : 1; marcarVel(); }
  else if (e.key === 'Escape') ponerHerr('mirar');
  else if (e.key === 'Enter' && V.trazo && V.trazo.puntos.length >= 2) terminarTrazo();
  else if (e.key === 'Backspace') { e.preventDefault(); deshacer(); }
  else if (e.key === '1') ponerHerr('mirar'); else if (e.key === '2') ponerHerr('nueva'); else if (e.key === '3') ponerHerr('extender');
});

// ---------------------------------------------------------------- pantallas
function modal(h) { $('#modalCaja').innerHTML = h; $('#modal').hidden = false; }
function cerrarModal() { $('#modal').hidden = true; }
function inicio() {
  const metas = [2025, 2030, 2035].filter(a => !REF || REF.hasta >= a);
  let modo = 'historia', año = metas[metas.length - 1];
  const hay = (() => { try { return !!localStorage.getItem(CLAVE); } catch (e) { return false; } })();
  modal(`<h1><span class="logo">M</span> Metro de Santiago</h1>
    <p>Santiago, 1969. Todavía no hay metro: ¿puedes diseñar uno mejor que el real?</p>
    <div class="opciones">
      <div class="opcion act" data-m="historia"><b>🕰️ Historia</b>Desde 1969, mes a mes</div>
      <div class="opcion" data-m="arena"><b>🏗️ Caja de arena</b>Toda la plata de una vez</div>
    </div>
    <div class="opciones" id="niveles">
      <div class="opcion ${normal() ? 'act' : ''}" data-n="normal"><b>🎮 Normal</b>Pantalla simple</div>
      <div class="opcion ${normal() ? '' : 'act'}" data-n="experto"><b>📊 Experto</b>Todos los datos y gráficos</div>
    </div>
    <b>Año meta</b>
    <div class="anios">${metas.map(a => `<button data-a="${a}" class="${a === año ? 'act' : ''}">${a}</button>`).join('')}</div>
    <div class="acc" style="display:flex;gap:8px"><button class="prim" id="empezar">Empezar</button>${hay ? '<button id="continuar">Continuar partida</button>' : ''}</div>
    <p><small>Datos: INE, SECTRA, Metro de Santiago, © OpenStreetMap.</small></p>`);
  $$('.opcion[data-m]').forEach(o => o.onclick = () => { modo = o.dataset.m; $$('.opcion[data-m]').forEach(x => x.classList.toggle('act', x === o)); });
  $$('.opcion[data-n]').forEach(o => o.onclick = () => { ponerNivel(o.dataset.n); $$('.opcion[data-n]').forEach(x => x.classList.toggle('act', x === o)); });
  $$('.anios button').forEach(b => b.onclick = () => { año = +b.dataset.a; $$('.anios button').forEach(x => x.classList.toggle('act', x === b)); });
  $('#empezar').onclick = () => { cerrarModal(); nueva(modo, año); centrar(); V.vel = 0; marcarVel(); if (normal()) aviso(modo === 'arena' ? 'Toca «Nueva línea» y marca estaciones en el mapa.' : 'Toca «Nueva línea», marca estaciones y después ▶ para que pase el tiempo.'); };
  if (hay) $('#continuar').onclick = () => { if (cargar()) { cerrarModal(); pedirEval(); sucioPanel = true; centrar(); } };
}
function mostrarFinal() {
  const r = REF && REF.anual[meta], a = E.anual.find(x => x.año === meta) || { horasDia: E.eval ? E.eval.horasDia : 0, viajesDia: E.eval ? E.eval.viajesDia : 0 };
  const inv = invertido(), gana = r && a.horasDia > r.horasDia;
  modal(`<h1>${meta}: ${gana ? '¡Tu red le gana al Metro real!' : 'El Metro real rinde más'}</h1>
    <table class="cmp"><tr><th></th><th>Tu red</th><th>Metro real</th></tr>
      <tr><td>Horas-persona ahorradas/día</td><td>${mil(a.horasDia)}</td><td>${r ? mil(r.horasDia) : '—'}</td></tr>
      <tr><td>Viajes en metro/día</td><td>${mil(a.viajesDia)}</td><td>${r ? mil(r.viajesDia) : '—'}</td></tr>
      <tr><td>Invertido</td><td>${plata(inv)}</td><td>${r ? plata(r.invertido) : '—'}</td></tr>
      <tr class="solo-experto"><td>Horas/día por cada US$ 1 M</td><td>${fmt(a.horasDia / Math.max(1, inv))}</td><td>${r ? fmt(r.horasDia / r.invertido) : '—'}</td></tr>
      <tr class="solo-experto"><td>Horas acumuladas desde 1969</td><td>${mil(E.acum.horas)}</td><td>—</td></tr></table>
    <div class="acc" style="display:flex;gap:8px;margin-top:14px"><button class="prim" id="seguir">Seguir jugando</button><button id="otra">Nueva partida</button></div>`);
  $('#seguir').onclick = cerrarModal; $('#otra').onclick = inicio;
}
// la escala nunca baja de 6 px/km: con la ventana minimizada (alto 0) las coordenadas del mapa quedarían inválidas
function centrar() { V.cx = 0.5; V.cy = -5; V.esc = Math.max(6, Math.min(V.W, V.H) / 38); pintar(); }

$('#nivel').onclick = () => ponerNivel(normal() ? 'experto' : 'normal');
tamaño();
ponerNivel(nivel);
inicio();
requestAnimationFrame(tic);
window.__metro = { get E() { return E; }, V, M, ciu, redReal, ff(meses) { for (let k = 0; k < meses; k++) M.avanzarMes(ciu, E, REF); sucioPanel = true; }, clic: clicMapa, nueva, ponerNivel };
})();
