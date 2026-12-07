// Dibujo del mapa: fondo (comunas, ríos, vías, cerros), mapa de calor, red propia, red real fantasma, trazo en curso.
(function (raiz) {
'use strict';
const M = raiz.METRO;
const D = {};
let caminos = null, calor = { clave: null, img: null }, etiquetasComuna = null;

function armarCaminos(C) {
  const mk = (lista) => { const p = new Path2D(); for (const o of lista) { const q = o.p; p.moveTo(q[0], q[1]); for (let k = 2; k < q.length; k += 2) p.lineTo(q[k], q[k + 1]); } return p; };
  const parque = new Path2D(); for (const o of C.capas.parques) { const q = o.p; parque.moveTo(q[0], q[1]); for (let k = 2; k < q.length; k += 2) parque.lineTo(q[k], q[k + 1]); parque.closePath(); }
  const area = new Path2D(); for (const o of C.capas.comunas) { const q = o.p; area.moveTo(q[0], q[1]); for (let k = 2; k < q.length; k += 2) area.lineTo(q[k], q[k + 1]); area.closePath(); }
  caminos = {
    comunas: mk(C.capas.comunas), area, parque,
    rios: mk(C.capas.rios),
    autopistas: mk(C.capas.vias.filter(v => v.h === 0)), troncales: mk(C.capas.vias.filter(v => v.h === 1)), principales: mk(C.capas.vias.filter(v => v.h === 2)),
  };
  // etiqueta de cada comuna en el centro de su población
  const Z = C.zonas, s = C.comunas.map(() => [0, 0, 0]);
  for (let i = 0; i < Z.x.length; i++) { const w = Z.wp[i] + 0.01; s[Z.comuna[i]][0] += Z.x[i] * w; s[Z.comuna[i]][1] += Z.y[i] * w; s[Z.comuna[i]][2] += w; }
  etiquetasComuna = C.comunas.map((c, k) => ({ n: c.nombre, x: s[k][0] / s[k][2], y: s[k][1] / s[k][2] }));
}

// paleta del mapa de calor
const RAMPAS = {
  // sobre fondo claro: de transparente a azul/naranjo/rojo intenso
  pob: [[0, [200, 215, 235, 0]], [0.08, [190, 208, 230, 110]], [0.35, [120, 160, 210, 160]], [0.7, [50, 100, 175, 190]], [1, [15, 55, 125, 215]]],
  emp: [[0, [250, 220, 180, 0]], [0.06, [250, 215, 170, 110]], [0.3, [245, 165, 85, 160]], [0.65, [225, 110, 30, 195]], [1, [170, 60, 10, 220]]],
  sin: [[0, [250, 200, 200, 0]], [0.08, [245, 190, 185, 110]], [0.4, [225, 110, 100, 170]], [1, [175, 25, 20, 215]]],
};
function rampa(r, t) {
  t = Math.max(0, Math.min(1, t));
  for (let k = 1; k < r.length; k++) if (t <= r[k][0]) { const [t0, a] = r[k - 1], [t1, b] = r[k], u = (t - t0) / (t1 - t0); return a.map((v, q) => v + (b[q] - v) * u); }
  return r[r.length - 1][1];
}
function armarCalor(C, ciu, capa, año, red, fecha) {
  const clave = capa + año + (capa === 'sin' ? ':' + red.est.length + ':' + Math.floor(fecha * 12) : '');
  if (calor.clave === clave) return calor;
  const g = C.grilla, c = M.ciudadEn(ciu, año), val = new Float64Array(g.cols * g.rows);
  const Z = C.zonas;
  let abiertas = null;
  if (capa === 'sin') abiertas = red.est.filter(s => red.lineas.some(L => L.tramos.some((t, k) => M.abierto(t, fecha) && (L.seq[k] === s.id || L.seq[k + 1] === s.id))));
  for (let i = 0; i < ciu.n; i++) {
    let v = capa === 'emp' ? c.emp[i] : c.pob[i];
    if (capa === 'sin') { for (const s of abiertas) if (M.dist(s.x, s.y, ciu.x[i], ciu.y[i]) <= 1.0) { v = 0; break; } }
    val[Z.gy[i] * g.cols + Z.gx[i]] += v;
  }
  const tope = capa === 'emp' ? 40000 : 28000;
  const can = document.createElement('canvas'); can.width = g.cols; can.height = g.rows;
  const cx = can.getContext('2d'), img = cx.createImageData(g.cols, g.rows);
  for (let gy = 0; gy < g.rows; gy++) for (let gx = 0; gx < g.cols; gx++) {
    const v = val[gy * g.cols + gx] / (g.tam * g.tam), col = rampa(RAMPAS[capa], Math.sqrt(v / tope));
    const o = ((g.rows - 1 - gy) * g.cols + gx) * 4; img.data[o] = col[0]; img.data[o + 1] = col[1]; img.data[o + 2] = col[2]; img.data[o + 3] = col[3];
  }
  cx.putImageData(img, 0, 0);
  calor = { clave, img: can };
  return calor;
}

const tipoGuion = { tunel: [], viaducto: [], superficie: [] };
function trazoLinea(ctx, V, pts, color, ancho, guion, alfa) {
  ctx.save(); ctx.globalAlpha = alfa == null ? 1 : alfa; ctx.strokeStyle = color; ctx.lineWidth = ancho; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.setLineDash(guion || []);
  ctx.beginPath(); pts.forEach((p, k) => { const x = V.sx(p.x), y = V.sy(p.y); k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.stroke(); ctx.restore();
}

D.dibujar = function (ctx, V, E, ciu, extra) {
  const C = ciu.C, W = V.W, H = V.H;
  if (!caminos) armarCaminos(C);
  const css = getComputedStyle(document.documentElement);
  ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
  ctx.fillStyle = css.getPropertyValue('--mapa-fondo') || '#0d141c'; ctx.fillRect(0, 0, W, H);
  const fecha = E.fecha, año = Math.floor(fecha + 1e-6);
  // --- capas en coordenadas de mundo
  ctx.save();
  ctx.setTransform(V.dpr * V.esc, 0, 0, -V.dpr * V.esc, V.dpr * (W / 2 - V.cx * V.esc), V.dpr * (H / 2 + V.cy * V.esc));
  ctx.fillStyle = css.getPropertyValue('--mapa-ciudad'); ctx.fill(caminos.area, 'evenodd');
  if (V.capa !== 'nada') {
    const capaCalor = RAMPAS[V.capa] ? V.capa : 'pob';
    const cal = armarCalor(C, ciu, capaCalor, año, E.red, fecha), g = C.grilla;
    ctx.save(); ctx.imageSmoothingEnabled = true; ctx.globalAlpha = capaCalor === V.capa ? 0.7 : 0.3;
    ctx.translate(g.x0, g.y0 + g.rows * g.tam); ctx.scale(1, -1);
    ctx.drawImage(cal.img, 0, 0, g.cols * g.tam, g.rows * g.tam); ctx.restore();
  }
  ctx.fillStyle = css.getPropertyValue('--mapa-parque'); ctx.fill(caminos.parque);
  const px = 1 / V.esc;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = css.getPropertyValue('--mapa-via'); ctx.lineWidth = 0.6 * px; if (V.esc > 25) ctx.stroke(caminos.principales);
  ctx.lineWidth = 1.1 * px; ctx.stroke(caminos.troncales);
  ctx.strokeStyle = css.getPropertyValue('--mapa-autopista'); ctx.lineWidth = 1.6 * px; ctx.stroke(caminos.autopistas);
  ctx.strokeStyle = css.getPropertyValue('--mapa-rio'); ctx.lineWidth = 2.2 * px; ctx.stroke(caminos.rios);
  ctx.strokeStyle = css.getPropertyValue('--mapa-comuna'); ctx.lineWidth = 0.8 * px; ctx.setLineDash([3 * px, 3 * px]); ctx.stroke(caminos.comunas); ctx.setLineDash([]);
  ctx.restore();
  // nombres de comunas
  if (V.esc < 45) {
    ctx.font = '700 11px "Helvetica Neue", Helvetica, Arial, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = css.getPropertyValue('--mapa-texto');
    for (const t of etiquetasComuna) ctx.fillText(t.n.toUpperCase(), V.sx(t.x), V.sy(t.y));
  }
  // --- red real fantasma
  if (V.verReal && extra.redReal) {
    for (const L of extra.redReal.lineas) {
      let tramo = [];
      const flush = (abierta) => { if (tramo.length > 1) trazoLinea(ctx, V, tramo, L.color, abierta ? 3 : 2, abierta ? [6, 5] : [2, 6], abierta ? 0.55 : 0.35); tramo = []; };
      L.tramos.forEach((t, k) => {
        const ab = M.abierto(t, fecha); if (!ab && !V.verPlan) { flush(true); return; }
        const a = M.estPorId(extra.redReal, L.seq[k]), b = M.estPorId(extra.redReal, L.seq[k + 1]);
        trazoLinea(ctx, V, [a, b], L.color, ab ? 3 : 2, ab ? [6, 5] : [2, 6], ab ? 0.5 : 0.3);
      });
    }
    if (V.esc > 30) {
      ctx.font = '10px "Helvetica Neue", Helvetica, Arial, sans-serif'; ctx.fillStyle = 'rgba(60,60,58,0.55)'; ctx.textAlign = 'left';
      for (const s of extra.redReal.est) { const ab = extra.redReal.lineas.some(L => L.tramos.some((t, k) => M.abierto(t, fecha) && (L.seq[k] === s.id || L.seq[k + 1] === s.id))); if (!ab) continue;
        ctx.beginPath(); ctx.arc(V.sx(s.x), V.sy(s.y), 2.5, 0, 7); ctx.fill(); if (V.esc > 60) ctx.fillText(s.nombre, V.sx(s.x) + 5, V.sy(s.y) - 4); }
    }
  }
  // --- red propia
  const red = E.red, ev = E.eval;
  const cargaTramo = new Map();
  if (ev && ev.G) ev.G.aristas.forEach((a, k) => { const key = a.linea + ':' + a.tramo; const v = cargaTramo.get(key) || 0; cargaTramo.set(key, Math.max(v, ev.cargaPunta[k])); });
  red.lineas.forEach((L, li) => {
    L.tramos.forEach((t, k) => {
      const a = M.estPorId(red, L.seq[k]), b = M.estPorId(red, L.seq[k + 1]);
      const ab = M.abierto(t, fecha);
      let col = L.color, ancho = ab ? 7 : 4, guion = ab ? (t.tipo === 'viaducto' ? [] : t.tipo === 'superficie' ? [] : []) : [7, 6];
      if (ab && V.capa === 'carga' && ev && ev.intervalos) {
        const carga = cargaTramo.get(li + ':' + k) || 0, cap = ev.intervalos.capH[li] || 1, s = carga / cap;
        col = s < 0.6 ? '#3fbf6f' : s < 0.85 ? '#d8c33a' : s < 1 ? '#f08a2c' : '#ff3b3b'; ancho = 3 + Math.min(10, carga / 4000);
      }
      if (ab && t.tipo === 'viaducto') trazoLinea(ctx, V, [a, b], '#1d1d1b', ancho + 4, [], 0.3);
      trazoLinea(ctx, V, [a, b], col, ancho, guion, ab ? 1 : 0.7);
      if (ab && t.tipo === 'superficie') trazoLinea(ctx, V, [a, b], 'rgba(255,255,255,0.85)', 1.5, [3, 4], 1);
    });
  });
  // incidentes recientes
  for (const inc of (extra.incidentes || [])) {
    const L = red.lineas[inc.linea]; if (!L || !L.seq[inc.tramo + 1]) continue;
    const a = M.estPorId(red, L.seq[inc.tramo]), b = M.estPorId(red, L.seq[inc.tramo + 1]); if (!a || !b) continue;
    const x = V.sx((a.x + b.x) / 2), y = V.sy((a.y + b.y) / 2);
    ctx.save(); ctx.strokeStyle = '#d0201a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x - 6, y - 6); ctx.lineTo(x + 6, y + 6); ctx.moveTo(x + 6, y - 6); ctx.lineTo(x - 6, y + 6); ctx.stroke(); ctx.restore();
  }
  // eventos masivos recientes (pulso)
  const tt = (performance.now() / 1000) % 1.6;
  for (const evm of (extra.eventos || [])) {
    const x = V.sx(evm.x), y = V.sy(evm.y);
    ctx.save(); ctx.strokeStyle = evm.est ? (evm.sat > 1.15 ? '#e2231a' : '#f2a900') : '#8b0000'; ctx.globalAlpha = 1 - tt / 1.6; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y, 6 + tt * 18, 0, 7); ctx.stroke(); ctx.globalAlpha = 1; ctx.fillStyle = ctx.strokeStyle; ctx.beginPath(); ctx.arc(x, y, 4, 0, 7); ctx.fill(); ctx.restore();
  }
  // estaciones
  const nLineas = new Map();
  red.lineas.forEach(L => new Set(L.seq).forEach(id => nLineas.set(id, (nLineas.get(id) || 0) + 1)));
  const maxEnt = ev ? Math.max(1, ...Object.values(ev.porEst)) : 1;
  for (const s of red.est) {
    const abierta = red.lineas.some(L => L.tramos.some((t, k) => M.abierto(t, fecha) && (L.seq[k] === s.id || L.seq[k + 1] === s.id)));
    const x = V.sx(s.x), y = V.sy(s.y), comb = (nLineas.get(s.id) || 0) > 1;
    if (V.capa === 'afluencia' && ev && ev.porEst[s.id]) {
      const r = 3 + 26 * Math.sqrt(ev.porEst[s.id] / maxEnt);
      ctx.fillStyle = 'rgba(226,35,26,0.22)'; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    }
    // como en el plano de la red: estación blanca con borde negro; combinación más grande y de borde grueso
    ctx.beginPath(); ctx.arc(x, y, comb ? 7 : 4.5, 0, 7);
    ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = comb ? 3 : 2; ctx.strokeStyle = abierta ? '#1d1d1b' : '#a5a5a0'; ctx.stroke();
    if (V.sel && V.sel.est === s.id) { ctx.strokeStyle = '#e2231a'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(x, y, 11, 0, 7); ctx.stroke(); }
    if (V.esc > 38 || (comb && V.esc > 22)) {
      ctx.font = (comb ? '700 ' : '600 ') + '11.5px "Helvetica Neue", Helvetica, Arial, sans-serif'; ctx.textAlign = 'left';
      ctx.lineWidth = 3.5; ctx.strokeStyle = css.getPropertyValue('--mapa-halo') || '#fff'; ctx.strokeText(s.nombre, x + 8, y - 7);
      ctx.fillStyle = abierta ? (css.getPropertyValue('--mapa-etiqueta') || '#1d1d1b') : '#8a8a85'; ctx.fillText(s.nombre, x + 8, y - 7);
    }
  }
  // trazo en curso
  const T = V.trazo;
  if (T && T.puntos.length) {
    const color = T.extiende != null ? red.lineas[T.extiende].color : (T.color || '#1d1d1b');
    for (let k = 1; k < T.puntos.length; k++) trazoLinea(ctx, V, [T.puntos[k - 1], T.puntos[k]], color, 5, [8, 5], 0.95);
    if (V.raton) {
      const u = T.puntos[T.puntos.length - 1];
      trazoLinea(ctx, V, [u, V.raton], color, 3, [3, 5], 0.6);
    }
    for (const p of T.puntos) { ctx.beginPath(); ctx.arc(V.sx(p.x), V.sy(p.y), 5, 0, 7); ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = p.est != null ? '#1d1d1b' : color; ctx.lineWidth = 2; ctx.stroke(); }
  }
  // escala
  const km = V.esc > 60 ? 1 : V.esc > 25 ? 2 : 5;
  ctx.fillStyle = css.getPropertyValue('--mapa-texto'); ctx.font = '600 11px "Helvetica Neue", Helvetica, Arial, sans-serif'; ctx.textAlign = 'left';
  ctx.fillRect(14, H - 52, km * V.esc, 3); ctx.fillText(km + ' km', 14, H - 58);   // más arriba: abajo a la izquierda va el botón «Proyectos» del sitio
};

D.reiniciarCalor = () => { calor.clave = null; };
raiz.DIBUJO = D;
})(window);
