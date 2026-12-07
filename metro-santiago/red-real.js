// Red real del Metro de Santiago como escenario de referencia, y el presupuesto histórico que se deriva de ella:
// cada etapa real se costea con las mismas reglas del juego y su costo se reparte entre el inicio de obras y la apertura.
(function (raiz) {
'use strict';
const M = typeof module !== 'undefined' && module.exports ? require('./nucleo.js') : raiz.METRO;

// inicio de obras por fecha de apertura de etapa (ver herramientas/historia.js)
const INICIO_OBRAS = {
  1975.7: 1969.4, 1977.2: 1972.0, 1980.2: 1975.5, 1978.2: 1974.0, 1978.9: 1974.5, 1987.2: 1983.5,
  1997.3: 1992.5, 2000.2: 1997.0, 2004.2: 2000.0, 2004.9: 2001.0, 2005.8: 2002.0, 2006.9: 2003.0,
  2005.9: 2001.5, 2006.2: 2002.0, 2006.6: 2003.5, 2010.0: 2006.0, 2011.1: 2007.0, 2017.9: 2012.6, 2019.0: 2012.9, 2023.8: 2018.5, 2023.9: 2017.8,
};

// intervalos de punta reales aproximados por línea
const INTERVALOS = { L1: 2.0, L2: 2.6, L3: 3.0, L4: 2.6, L4A: 4.5, L5: 2.4, L6: 3.0 };

function armarRedReal(ciu, opciones = {}) {
  const C = ciu.C, red = M.redVacia();
  const porNombre = new Map();
  const estacion = (s) => {
    const prev = porNombre.get(s.n);
    if (prev && M.dist(prev.x, prev.y, s.x, s.y) < 0.6) return prev.id;
    // misma estación con otro nombre (p. ej. Goyanechea/Goyenechea): a menos de 250 m
    const cerca = red.est.find(e => M.dist(e.x, e.y, s.x, s.y) < 0.25);
    if (cerca) { porNombre.set(s.n, cerca); return cerca.id; }
    const e = M.nuevaEstacion(red, s.x, s.y, s.n); porNombre.set(s.n, e); return e.id;
  };
  const etapas = new Map();
  for (const R of C.real) {
    if (R.futura && !opciones.futuras) continue;
    const L = { id: R.ref, nombre: R.nombre, color: R.color, seq: R.est.map(estacion), tramos: [], hP: INTERVALOS[R.ref] || 3, hV: 5, trenes: 0, real: true };
    for (let k = 0; k < R.est.length - 1; k++) {
      const abre = Math.max(R.est[k].abre, R.est[k + 1].abre);
      const tipo = R.tipos[k] || 'tunel';
      const clave = R.ref + '@' + abre;
      L.tramos.push({ tipo, abre: Math.round(abre * 12) / 12, proy: clave });
      const ini = INICIO_OBRAS[abre] || R.est[k + 1].inicio || R.est[k].inicio || abre - 5;
      if (!etapas.has(clave)) etapas.set(clave, { id: clave, linea: R.ref, abre: Math.round(abre * 12) / 12, inicio: ini, tramos: [], futura: abre > 2026 });
      etapas.get(clave).tramos.push(k);
    }
    red.lineas.push(L);
  }
  // costo de cada etapa con las reglas del juego (densidad del año de inicio)
  const vistas = new Set();
  for (const p of etapas.values()) {
    const L = red.lineas.find(l => l.id === p.linea);
    let costo = 0, km = 0;
    for (const k of p.tramos) {
      const a = M.estPorId(red, L.seq[k]), b = M.estPorId(red, L.seq[k + 1]), t = L.tramos[k].tipo;
      costo += M.costoTramo(ciu, Math.floor(p.inicio), a, b, t); km += M.largoTramo(a, b);
      for (const s of [a, b]) if (!vistas.has(s.id)) { vistas.add(s.id); costo += M.costoEstacion(t, false); }
    }
    p.km = km; p.costoObra = costo;
  }
  // flota: trenes para el intervalo real de punta, comprados al abrir cada etapa
  for (const L of red.lineas) {
    const fechas = [...new Set(L.tramos.map(t => t.abre))].sort((a, b) => a - b);
    let prev = 0;
    for (const f of fechas) {
      const n = M.trenesNecesarios(red, L, L.hP, f + 1e-6), nuevos = Math.max(0, n - prev); prev = Math.max(prev, n);
      const p = [...etapas.values()].find(q => q.linea === L.id && q.abre === f);
      p.trenes = nuevos;
    }
    L.trenes = prev;
  }
  for (const p of etapas.values()) p.costo = p.costoObra + p.trenes * M.P.costoTren;
  red.etapas = [...etapas.values()].sort((a, b) => a.abre - b.abre);
  return red;
}

// red real "congelada" en una fecha: solo tramos abiertos, con los trenes que había
function redRealEn(redReal, fecha) {
  const r = JSON.parse(JSON.stringify(redReal));
  for (const L of r.lineas) {
    L.trenes = 0;
    for (const p of redReal.etapas) if (p.linea === L.id && p.abre <= fecha) L.trenes += p.trenes;
  }
  return r;
}

// presupuesto anual (MMUS$) = gasto real de inversión de ese año
function presupuestoReal(redReal, hasta = 2026) {
  const pres = {};
  for (const p of redReal.etapas) {
    const meses = Math.max(1, Math.round((p.abre - p.inicio) * 12));
    for (let k = 0; k < meses; k++) { const f = p.inicio + k / 12, a = Math.floor(f + 1e-6); pres[a] = (pres[a] || 0) + p.costo / meses; }
  }
  for (let a = 1969; a <= hasta; a++) pres[a] = Math.round((pres[a] || 0) * 10) / 10;
  return pres;
}

const API = { armarRedReal, redRealEn, presupuestoReal, INICIO_OBRAS, INTERVALOS };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else raiz.REDREAL = API;
})(typeof window !== 'undefined' ? window : globalThis);
