// METRO DE SANTIAGO — motor de simulación (corre igual en el navegador y en Node).
// Unidades: distancias en km (x al este, y al norte, origen Plaza de Armas), tiempos en minutos,
// dinero en millones de US$ de 2024 (MMUS$).
(function (raiz) {
'use strict';

const P = {
  // --- caminata y buses ---
  vCamina: 4.8, fCamina: 1.25, radioCelda: 0.38, maxCamina: 1.4,
  pesoCamina: 1.8, pesoEspera: 1.8,
  fBus: 1.3, caminaBus: 5, esperaBus: 5, distTransbBus: 6, castigoTransb: 6,
  sinIntegracion: 25,          // antes de 2007 combinar bus y metro (o dos buses) se pagaba dos veces
  ascMetroAntes: -28.8,          // antes de 2007: micros amarillas densas y directas, metro con tarifa aparte (calibrado a la afluencia 1980–2006)
  añoIntegracion: 2007,
  transicionDesde: 2003, fracAntes2006: 0.47,   // el castigo de época baja a 47% en 2006 (calibrado a la afluencia 2003–2006)
  // --- auto ---
  fAuto: 1.25, terminalAuto: 6, costoAutoKm: 0.9, estacionar: 18,
  congBus: 0.35, congAuto: 0.5,
  // --- metro ---
  detencion: 0.45, perdidaAcel: 0.55, vMax: 72,
  caminaTransb: 3, castigoTransbMetro: 1, maxAcceso: 9,
  capTren: 1300,               // pasajeros por tren de 7 coches a 6 pas/m²
  castigoAlimentador: 24,      // transbordo bus→metro percibido (subir, bajar, cambiar de andén)
  pesoBusAlim: 1.3,
  pesoBusCorredor: 0.8, radioCorredorZona: 0.5, radioCorredorEst: 0.3,
  bonoIntermodal: 0, radioIntermodal: 0.3,   // transbordo bus→metro en una estación intermodal (min menos)   // alimentador por una misma avenida hasta la estación             // peso de cada minuto en bus alimentador (lento, lleno, con paradas)
  castigoAlimIntermedia: 6, radioAvenida: 0.25,   // llegar en bus a una estación sin avenida que la cruce
  puertas: 1,                  // multiplicador de los viajes que entran por terminales interurbanos (PUERTAS)
  estAcceso: 12,               // estaciones de acceso que considera cada zona (las más baratas)
  rampa: 22, añosRampa: 2, rampaExp: 0, rampaPrimera: 1,     // maduración: una estación recién abierta cuesta 'rampa' min más y se apaga en 'añosRampa'
  bonoEje: 3.5, radioEje: 0.35,  // preferencia por el eje Alameda–Providencia–Apoquindo (min menos de acceso a ≤ radio; se apaga a 1,5×radio)
  dispEst: 0.2,                // logit de elección de estación dentro de una zona (1/min)
  intervaloMin: 1.8,
  // --- elección modal ---
  theta: 0.055, ascMetro: 3.3, ascAuto: -24,
  // dos propósitos (EOD 2012, viajes motorizados de ida): trabajo/estudio 61% (8,8 km, 64% sale entre 6 y 9 h)
  // y otros 39% (6,0 km, 14% en la punta). Decaimiento de la gravedad por km para cada uno.
  betaT: 0.15, betaO: 0.26, parteTrab: 0.607, puntaTrab: 0.64, puntaOtro: 0.14,
  atrPob: 0.1,                 // atracción residual de la población (la EOD ya incluye estudio, compras, trámites)
  // --- periodos del día ---
  // fracción de los viajes de ida (casa→actividad) en la punta mañana y largo de esa punta
  partePunta: 0.443, horasPunta: 3, factorHoraPunta: 1.36,   // EOD 2012: punta 6–9 h; la hora 7 lleva 45% de esa ventana
  horasServicio: 18.5,
  // --- dinero ---
  tarifa: 0.83,                // US$ 2024 por viaje pagado (Memoria Metro 2019: CLP 490 de tarifa media)
  noTarifario: 0.21,           // ingresos no tarifarios (canal de venta, arriendos, publicidad) como fracción de los pasajes (2019: 21%)
  costoTrenKm: 0.000016,       // MMUS$ por tren-km (energía, personal, mantención)
  costoFijoKm: 0.9,            // MMUS$ por km de vía y año
  costoEstAño: 0.35,           // MMUS$ por estación y año
  costoTren: 11,               // MMUS$ por tren nuevo
  reinversion: 0.5,            // parte del resultado operacional que vuelve a la caja
  // bonos (el Metro real financia cerca de la mitad de su inversión con deuda: bonos en UF y bonos internacionales)
  tasaBono: 0.04, plazoBono: 20,          // interés real anual y años de pago (cuota mensual fija)
  bonoMargen: 0.6, bonoGarantia: 0.25,    // cuota anual máxima = 60% del margen operacional + 25% del presupuesto (garantía del Estado)
  diasHabiles: 300,
};

const OBRAS = {
  tunel:      { nombre: 'Túnel',      km: 62, est: 34, durKm: 0.09, impacto: 0 },
  viaducto:   { nombre: 'Viaducto',   km: 30, est: 14, durKm: 0.04, impacto: 1 },
  superficie: { nombre: 'Trinchera',  km: 21, est: 9,  durKm: 0.04, impacto: 1.6 },
};
const COLORES = ['#e2231a', '#f6a800', '#7a4b2a', '#0a4ea2', '#4ab7e2', '#00994f', '#8a2bb0', '#e5007d', '#6e7a00', '#00a19a', '#f05a28', '#5b5bd6'];

// ---------------------------------------------------------------- utilidades
function rngSemilla(s) { let a = s >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
function interp(xs, ys, x) {
  if (x <= xs[0]) return ys[0];
  for (let k = 1; k < xs.length; k++) if (x <= xs[k]) { const t = (x - xs[k - 1]) / (xs[k] - xs[k - 1]); return ys[k - 1] + t * (ys[k] - ys[k - 1]); }
  return ys[ys.length - 1];
}

// ---------------------------------------------------------------- series de contexto (por año)
// Velocidad de buses y autos en punta, motorización y viajes motorizados por persona.
// Perfil horario de los viajes en transporte público (fracción del día por hora, 0–23 h).
// Se reemplaza por el de la EOD 2012 si está disponible (herramientas/armar-ciudad.js → CIUDAD.perfil).
let PERFIL = [0.002, 0.001, 0.001, 0.001, 0.003, 0.012, 0.045, 0.098, 0.088, 0.056, 0.042, 0.040, 0.046, 0.055, 0.050, 0.046, 0.052, 0.068, 0.087, 0.075, 0.048, 0.030, 0.017, 0.008];
const SERIES = {
  años:     [1969, 1977, 1991, 2001, 2007, 2012, 2019, 2025],
  vBus:     [19,   19,   16.5, 16,   17.5, 19,   18.5, 18.5],
  vAuto:    [34,   33,   28,   26,   25,   24,   22,   22],
  motor:    [0.09, 0.14, 0.29, 0.42, 0.50, 0.59, 0.68, 0.72],   // viajes con auto disponible (promedio; ajustado a la EOD 2012)
  viajes:   [0.62, 0.68, 0.80, 0.88, 0.90, 0.92, 0.92, 0.92],   // viajes motorizados de ida por persona y día
  empleo:   [0.36, 0.37, 0.40, 0.43, 0.45, 0.47, 0.49, 0.50],   // empleos por habitante
};
const serie = (k, año) => interp(SERIES.años, SERIES[k], año);
// épocas del transporte en Santiago que mueven la demanda del metro sin cambiar la red (multiplicadores; 1 = como en 2012):
//  - crisis económica de 1982–83: menos viajes por persona;
//  - micros desreguladas (1979 a las licitaciones de 1991–94): flota enorme, esperas cortas, el bus compite mejor;
//  - crisis asiática (1998–99): otra baja de viajes;
//  - crisis del Transantiago (2007–08): esperas largas, la gente se va al metro.
// Calibrado a la afluencia anual del Metro 1977–2019 (herramientas/calibrar.js): error log² 0,023 en 21 años.
const EPOCAS = {
  viajes:    { años: [1980, 1982, 1983, 1985, 1988, 1997, 1999, 2001], v: [1, 0.9, 0.85, 0.92, 1, 1, 0.92, 1] },
  esperaBus: { años: [1977, 1981, 1994, 1997, 2006, 2007.2, 2008, 2009, 2010, 2012], v: [1, 0.5, 0.5, 1, 1, 1.5, 1.4, 1.15, 1.05, 1] },
};
const epoca = (k, año) => interp(EPOCAS[k].años, EPOCAS[k].v, año);

// ---------------------------------------------------------------- ciudad
// Estaciones intermodales de buses (DTPM, Informe de Gestión 2024): ahí terminan muchos recorridos y el transbordo
// bus→metro es dentro del mismo recinto. Una estación a ≤ radioIntermodal de una de ellas cuenta como alimentada y su
// transbordo cuesta bonoIntermodal min menos. Fechas aproximadas de apertura.
const INTERMODALES = [
  { nombre: 'Pajaritos', lat: -33.4575, lon: -70.7155, desde: 1987 },
  { nombre: 'La Cisterna', lat: -33.5384, lon: -70.6646, desde: 2005 },
  { nombre: 'Lo Ovalle', lat: -33.5173, lon: -70.6588, desde: 2005 },
  { nombre: 'Bellavista de La Florida', lat: -33.5195, lon: -70.6000, desde: 2005 },
  { nombre: 'Vespucio Norte', lat: -33.3808, lon: -70.6463, desde: 2006 },
  { nombre: 'Del Sol', lat: -33.4902, lon: -70.7531, desde: 2014 },
  { nombre: 'Lo Valledor', lat: -33.4784, lon: -70.6809, desde: 2017.2 },
  { nombre: 'Franklin', lat: -33.4766, lon: -70.6495, desde: 2017.9 },
  { nombre: 'Los Libertadores', lat: -33.3654, lon: -70.6920, desde: 2023.9 },
];
// Puertas de entrada: terminales de buses interurbanos y estaciones de trenes donde llegan cada día quienes viven fuera
// de las 35 comunas (Colina, Lampa, Buin, Talagante, Melipilla, Rancagua, la costa…). Viajes de ida por día en 2012,
// ajustados a las subidas al Metro desde un bus interurbano o un tren en la EOD 2012 (Estación Central 23 mil,
// Cal y Canto 11 mil, Vespucio Norte 6 mil, Pajaritos 1,5 mil). Crecen con la ciudad.
const PUERTAS = [
  { nombre: 'Terminales Alameda y Sur, trenes de Estación Central', lat: -33.4532, lon: -70.6838, viajes: 60000 },
  { nombre: 'Terminal La Vega y buses rurales del norte', lat: -33.4318, lon: -70.6522, viajes: 28000 },
  { nombre: 'Buses de Colina y Lampa (Vespucio Norte)', lat: -33.3806, lon: -70.6438, viajes: 15000 },
  { nombre: 'Terminal Pajaritos (costa y aeropuerto)', lat: -33.4575, lon: -70.7155, viajes: 5000 },
  // Tren Nos (EFE, Nos–San Bernardo–Estación Central, desde mar-2017): combina con la L6 en Lo Valledor (DTPM, Informe 2024)
  { nombre: 'Tren Nos (combinación en Lo Valledor)', lat: -33.4784, lon: -70.6809, viajes: 35000, desde: 2017.2 },
];
// CIUDAD (datos/ciudad.js): zonas con pesos de población y empleo, comunas con su población por año.
function prepararCiudad(C) {
  if (C.perfil && C.perfil.length === 24) { const s = C.perfil.reduce((a, b) => a + b, 0); PERFIL = C.perfil.map(v => v / s); }
  const Z = C.zonas, n = Z.x.length;
  const ciu = { C, n, x: Float64Array.from(Z.x), y: Float64Array.from(Z.y), comuna: Int16Array.from(Z.comuna) };
  // distancia y gravedad base (simétricas)
  ciu.d = new Float32Array(n * n);
  ciu.KT = new Float32Array(n * n); ciu.KO = new Float32Array(n * n);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const d = i === j ? 0.6 : Math.max(0.6, dist(ciu.x[i], ciu.y[i], ciu.x[j], ciu.y[j]));
    ciu.d[i * n + j] = d;
    ciu.KT[i * n + j] = i === j ? 0 : Math.exp(-P.betaT * d); ciu.KO[i * n + j] = i === j ? 0 : Math.exp(-P.betaO * d);
  }
  // pesos dentro de cada comuna
  // reparto dentro de cada comuna: manzanas del Censo 2017 (wp) y 2024 (wp24); empleo/atracción según la EOD 2012 (wj)
  const nc = C.comunas.length, sp = new Float64Array(nc), sp24 = new Float64Array(nc), sj = new Float64Array(nc);
  const wp24 = Z.wp24 || Z.wp;
  for (let i = 0; i < n; i++) { sp[ciu.comuna[i]] += Z.wp[i]; sp24[ciu.comuna[i]] += wp24[i]; sj[ciu.comuna[i]] += Z.wj[i]; }
  const so = new Float64Array(nc), wo = Z.wo || Z.wj; for (let i = 0; i < n; i++) so[ciu.comuna[i]] += wo[i];
  ciu.fp = new Float64Array(n); ciu.fp24 = new Float64Array(n); ciu.fj = new Float64Array(n); ciu.fo = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const c = ciu.comuna[i];
    ciu.fp[i] = sp[c] > 0 ? Z.wp[i] / sp[c] : 0;
    ciu.fp24[i] = sp24[c] > 0 ? wp24[i] / sp24[c] : ciu.fp[i];
    ciu.fj[i] = sj[c] > 0 ? Z.wj[i] / sj[c] : ciu.fp[i];
    ciu.fo[i] = so[c] > 0 ? wo[i] / so[c] : ciu.fp[i];
  }
  // eje Alameda–Providencia–Apoquindo (vías de OSM por nombre): la avenida que todos conocen. En la EOD 2012 la gente camina
  // 40% más para subir a la L1 (5,3 cuadras) que a otras líneas (3,8 la L5): se orienta por el eje.
  const NOMBRES_EJE = /^Avenida (Libertador Bernardo O'Higgins|Providencia|Nueva Providencia|Apoquindo)$/;
  ciu.eje = [];
  for (const v of (C.capas && C.capas.vias) || []) if (v.n && NOMBRES_EJE.test(v.n)) for (let q = 0; q + 3 < v.p.length; q += 2) ciu.eje.push([v.p[q], v.p[q + 1], v.p[q + 2], v.p[q + 3]]);
  // zona de cada puerta
  const o = C.origen || { lat: -33.4378, lon: -70.6504 }, KX = 111.32 * Math.cos(o.lat * Math.PI / 180), KY = 110.57;
  ciu.intermodales = INTERMODALES.map(q => Object.assign({ x: (q.lon - o.lon) * KX, y: (q.lat - o.lat) * KY }, q));
  ciu.puertas = PUERTAS.map(q => {
    const x = (q.lon - o.lon) * KX, y = (q.lat - o.lat) * KY; let z = 0, bd = Infinity;
    for (let i = 0; i < n; i++) { const d = dist(ciu.x[i], ciu.y[i], x, y); if (d < bd) { bd = d; z = i; } }
    return Object.assign({ x, y, zona: z }, q);
  });
  ciu.cache = {};
  return ciu;
}

function poblacionComuna(c, año) {
  const A = c.años || [1970, 1982, 1992, 2002, 2017, 2025];
  return interp(A, c.pob, año);
}
// población y empleos por zona en un año
function ciudadEn(ciu, año) {
  const clave = Math.floor(año);
  if (ciu.cache.año === clave) return ciu.cache;
  const C = ciu.C, nc = C.comunas.length;
  const pobC = C.comunas.map(c => poblacionComuna(c, clave));
  // empleos: la participación de cada comuna se interpola entre 1970 y 2025
  const t = Math.min(1, Math.max(0, (clave - 1970) / ((C.añoEmp || 2025) - 1970)));
  const tot70 = C.comunas.reduce((a, c) => a + c.e70, 0), tot25 = C.comunas.reduce((a, c) => a + c.e25, 0);
  const pobTot = pobC.reduce((a, b) => a + b, 0), empTot = pobTot * serie('empleo', clave);
  const empC = C.comunas.map(c => empTot * ((1 - t) * c.e70 / tot70 + t * c.e25 / tot25));
  // otros propósitos (compras, salud, trámites…): en 1970 proporcional a la población, en 2012 según la EOD
  const totO = C.comunas.reduce((a, c) => a + (c.o12 || c.e25), 0), pob70 = C.comunas.reduce((a, c) => a + c.pob[0], 0);
  const otrC = C.comunas.map(c => pobTot * ((1 - t) * c.pob[0] / pob70 + t * (c.o12 || c.e25) / totO));
  const n = ciu.n, pob = new Float64Array(n), emp = new Float64Array(n), otr = new Float64Array(n);
  const t24 = Math.min(1, Math.max(0, (clave - 2017) / 7));
  for (let i = 0; i < n; i++) {
    const c = ciu.comuna[i];
    pob[i] = pobC[c] * ((1 - t24) * ciu.fp[i] + t24 * ciu.fp24[i]);
    emp[i] = empC[c] * (0.9 * ciu.fj[i] + 0.1 * ciu.fp[i]);
    otr[i] = otrC[c] * (0.8 * ciu.fo[i] + 0.2 * ciu.fp[i]);
  }
  // auto disponible por zona (ingreso de la comuna)
  const motor = serie('motor', clave), auto = new Float64Array(n);
  const FI = [0, 0.45, 0.7, 1.0, 1.4, 1.75];
  for (let i = 0; i < n; i++) auto[i] = Math.min(0.95, motor * FI[C.comunas[ciu.comuna[i]].ingreso || 3]);
  // viajes motorizados de ida (gravedad acotada en origen; atracción = empleos + parte de la población)
  // dos gravedades acotadas en origen; se combinan en la matriz de la punta (Tp) y la del valle (Tv)
  // viajes por residente según la comuna del hogar (EOD 2012: Vitacura, Providencia, Ñuñoa… casi el doble que el promedio),
  // normalizado para que el total siga la serie 'viajes'
  const gen = new Float64Array(n); let sg = 0, sp = 0;
  for (let i = 0; i < n; i++) { gen[i] = C.comunas[ciu.comuna[i]].gen || 1; sg += pob[i] * gen[i]; sp += pob[i]; }
  for (let i = 0; i < n; i++) gen[i] *= sp / sg;
  const vpp = serie('viajes', clave) * epoca('viajes', clave), atrO = new Float64Array(n);
  for (let i = 0; i < n; i++) atrO[i] = otr[i] + P.atrPob * pob[i];
  const Tp = new Float32Array(n * n), Tv = new Float32Array(n * n);
  // producción de viajes de ida: residentes (según su tasa) + los que llegan por las puertas (sin auto: vienen en bus o tren)
  const prod = new Float64Array(n);
  for (let i = 0; i < n; i++) prod[i] = pob[i] * gen[i] * vpp;
  const factorPuertas = pobTot / (ciu.pob2012 || (ciu.pob2012 = C.comunas.reduce((a, q) => a + poblacionComuna(q, 2012), 0)));
  for (const q of ciu.puertas || []) {
    if (q.desde && año < q.desde) continue;
    const z = q.zona, extra = q.viajes * P.puertas * factorPuertas;
    auto[z] *= prod[z] / (prod[z] + extra); prod[z] += extra;
  }
  const grav = (atr, K, parte, punta) => {
    for (let i = 0; i < n; i++) {
      let s = 0; const o = i * n;
      for (let j = 0; j < n; j++) s += atr[j] * K[o + j];
      if (s <= 0) continue;
      const f = prod[i] * parte / s;
      for (let j = 0; j < n; j++) { const v = f * atr[j] * K[o + j]; Tp[o + j] += v * punta; Tv[o + j] += v * (1 - punta); }
    }
  };
  grav(emp, ciu.KT, P.parteTrab, P.puntaTrab);
  grav(atrO, ciu.KO, 1 - P.parteTrab, P.puntaOtro);
  // densidad (hab+empleos por km²) de la celda de cada zona: más densidad = calles más lentas y estacionar más caro
  const Z = C.zonas, tam = C.grilla.tam, celda = new Map();
  for (let i = 0; i < n; i++) { const k = Z.gx[i] + ',' + Z.gy[i]; const v = celda.get(k) || [0, 0]; v[0] += pob[i] + emp[i]; v[1] += emp[i]; celda.set(k, v); }
  const dens = new Float64Array(n), densEmp = new Float64Array(n);
  for (let i = 0; i < n; i++) { const v = celda.get(Z.gx[i] + ',' + Z.gy[i]); dens[i] = v[0] / (tam * tam); densEmp[i] = v[1] / (tam * tam); }
  // costos sin metro (bus y auto, punta y valle), dependen solo del año
  const cBus = new Float32Array(n * n), cAutoP = new Float32Array(n * n), cAutoV = new Float32Array(n * n);
  const vb = serie('vBus', clave), va = serie('vAuto', clave);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const k = i * n + j, d = ciu.d[k], cong = congestion(dens[i], dens[j]);
    cBus[k] = costoBus(d, clave, vb / cong.bus);
    const est = P.estacionar * Math.min(1, densEmp[j] / 25000);
    cAutoP[k] = costoAuto(d, va / cong.auto) + est;
    cAutoV[k] = costoAuto(d, va * 1.35 / Math.sqrt(cong.auto)) + est;
  }
  ciu.cache = { año: clave, pob, emp, otr, auto, Tp, Tv, pobC, empC, pobTot, empTot, dens, densEmp, cBus, cAutoP, cAutoV };
  return ciu.cache;
}

// ---------------------------------------------------------------- red
// red = { est:[{id,x,y,nombre}], lineas:[{id,nombre,color,seq:[idEst], tramos:[{tipo,abre,proy}], hP, hV, trenes}], proyectos:[...] }
function redVacia() { return { est: [], lineas: [], proyectos: [], sig: 1 }; }
function estPorId(red, id) { return red.est.find(e => e.id === id); }
function nuevaEstacion(red, x, y, nombre) { const e = { id: red.sig++, x, y, nombre }; red.est.push(e); return e; }
const abierto = (tr, fecha) => tr.abre != null && tr.abre <= fecha;

// densidad (hab+empleos por km²) cerca de un punto: encarece viaductos y trincheras en zonas densas
function densidad(ciu, año, x, y) {
  const c = ciudadEn(ciu, año); let s = 0;
  for (let i = 0; i < ciu.n; i++) { const d = dist(x, y, ciu.x[i], ciu.y[i]); if (d < 1.2) s += (c.pob[i] + c.emp[i]) * (1 - d / 1.2); }
  return s / (Math.PI * 1.2 * 1.2 / 3);
}
function largoTramo(a, b) { return dist(a.x, a.y, b.x, b.y) * 1.06; }
function costoTramo(ciu, año, a, b, tipo) {
  const o = OBRAS[tipo], km = largoTramo(a, b);
  let mult = 1;
  if (o.impacto) { const den = densidad(ciu, año, (a.x + b.x) / 2, (a.y + b.y) / 2); mult = 1 + o.impacto * Math.max(0, den - 9000) / 9000; }
  return km * o.km * mult;
}
function costoEstacion(tipo, combinacion) { return OBRAS[tipo].est * (combinacion ? 1.35 : 1); }

// tiempo de viaje entre dos estaciones vecinas
function tiempoTramo(km) { return P.detencion + P.perdidaAcel * Math.min(1, km / 0.8) + km / P.vMax * 60; }

// tiempo de vuelta de un tren y trenes necesarios para un intervalo
function vueltaLinea(red, L, fecha) {
  let t = 0, km = 0;
  for (let k = 0; k < L.tramos.length; k++) {
    if (fecha != null && !abierto(L.tramos[k], fecha)) continue;
    const a = estPorId(red, L.seq[k]), b = estPorId(red, L.seq[k + 1]), l = largoTramo(a, b);
    km += l; t += tiempoTramo(l);
  }
  return { min: 2 * t + 8, km };
}
function trenesNecesarios(red, L, intervalo, fecha) { const v = vueltaLinea(red, L, fecha); return v.km > 0 ? Math.ceil(v.min / intervalo * 1.08) : 0; }
// intervalo efectivo en punta, limitado por los trenes que hay
function intervaloReal(red, L, fecha) {
  const v = vueltaLinea(red, L, fecha);
  if (v.km <= 0) return L.hP;
  const minimo = v.min * 1.08 / Math.max(1, L.trenes);
  return Math.max(P.intervaloMin, L.hP, minimo);
}

// ---------------------------------------------------------------- grafo de la red abierta
function armarGrafo(red, fecha) {
  // nodos = (estación, línea); aristas en ambos sentidos por tramo abierto; transbordos entre nodos de la misma estación
  const nodos = [], idx = new Map(), estNodos = new Map();
  const nodo = (eid, li) => {
    const k = eid + ':' + li; let v = idx.get(k);
    if (v == null) { v = nodos.length; idx.set(k, v); nodos.push({ est: eid, linea: li }); if (!estNodos.has(eid)) estNodos.set(eid, []); estNodos.get(eid).push(v); }
    return v;
  };
  const aristas = []; // {a,b,t,linea,tramo,sentido}
  red.lineas.forEach((L, li) => {
    L.tramos.forEach((tr, k) => {
      if (!abierto(tr, fecha)) return;
      const ea = estPorId(red, L.seq[k]), eb = estPorId(red, L.seq[k + 1]);
      const a = nodo(ea.id, li), b = nodo(eb.id, li), t = tiempoTramo(largoTramo(ea, eb));
      aristas.push({ a, b, t, linea: li, tramo: k, sentido: 1 });
      aristas.push({ a: b, b: a, t, linea: li, tramo: k, sentido: -1 });
    });
  });
  const ests = [...estNodos.keys()];
  const posEst = new Map(ests.map((e, k) => [e, k]));
  const ady = nodos.map(() => []);
  aristas.forEach((e, k) => ady[e.a].push(k));
  return { nodos, aristas, ady, ests, posEst, estNodos };
}

// Dijkstra desde una estación: costo generalizado a todas las estaciones + árbol para asignar flujos
function dijkstra(G, s, esperaLinea, tAristas) {
  const N = G.nodos.length, dn = new Float64Array(N).fill(Infinity), pred = new Int32Array(N).fill(-1);
  const heap = [];
  const push = (v, d) => { heap.push([d, v]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  const transb = P.pesoCamina * P.caminaTransb + P.castigoTransbMetro;
  for (const v of G.estNodos.get(G.ests[s])) { dn[v] = esperaLinea[G.nodos[v].linea]; push(v, dn[v]); }
  const orden = [];
  while (heap.length) {
    const [d, v] = pop(); if (d > dn[v]) continue;
    orden.push(v);
    for (const k of G.ady[v]) { const e = G.aristas[k], nd = d + tAristas[k]; if (nd < dn[e.b]) { dn[e.b] = nd; pred[e.b] = k; push(e.b, nd); } }
    // transbordos dentro de la estación
    const hermanos = G.estNodos.get(G.nodos[v].est);
    if (hermanos.length > 1) for (const w of hermanos) if (w !== v) {
      const nd = d + transb + esperaLinea[G.nodos[w].linea];
      if (nd < dn[w]) { dn[w] = nd; pred[w] = -2 - v; push(w, nd); }
    }
  }
  // mejor nodo por estación
  const m = G.ests.length, C = new Float64Array(m).fill(Infinity), mejor = new Int32Array(m).fill(-1);
  for (let k = 0; k < m; k++) for (const v of G.estNodos.get(G.ests[k])) if (dn[v] < C[k]) { C[k] = dn[v]; mejor[k] = v; }
  C[s] = 0;
  return { C, mejor, pred, orden };
}

// ---------------------------------------------------------------- costos de los modos sin metro
// congestión según la densidad en los extremos del viaje (factor que divide la velocidad)
function congestion(d1, d2) { const x = Math.max(0, (d1 + d2) / 2 - 8000) / 15000; return { bus: 1 + P.congBus * x, auto: 1 + P.congAuto * x }; }
function costoBus(d, año, v = serie('vBus', año)) {
  let c = P.pesoCamina * P.caminaBus + P.pesoEspera * P.esperaBus * epoca('esperaBus', año) + d * P.fBus / v * 60;
  if (d > P.distTransbBus) c += P.castigoTransb + P.pesoEspera * 3 + (año < P.añoIntegracion ? P.sinIntegracion : 0);
  return c;
}
function costoAuto(d, v) {
  return d * P.fAuto / v * 60 + P.terminalAuto + d * P.costoAutoKm + P.ascAuto;
}
// acceso a pie o en bus alimentador a una estación a distancia d
// ¿cruza una avenida (troncal o primaria de OSM) la línea en esta estación? Ahí convergen los recorridos de buses.
function cruzaAvenida(ciu, x, y, dx, dy) {
  const k = x.toFixed(2) + ',' + y.toFixed(2) + ',' + Math.round(Math.atan2(dy, dx) * 10);
  const memo = ciu.memoAv = ciu.memoAv || new Map();
  if (memo.has(k)) return memo.get(k);
  const V = (ciu.C.capas && ciu.C.capas.vias) || [], l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l, r = P.radioAvenida;
  let si = false;
  for (const v of V) { if (v.h === 0) continue; const p = v.p;
    for (let q = 0; q + 3 < p.length && !si; q += 2) {
      const ax = p[q], ay = p[q + 1], bx = p[q + 2], by = p[q + 3];
      if (Math.min(ax, bx) > x + r || Math.max(ax, bx) < x - r || Math.min(ay, by) > y + r || Math.max(ay, by) < y - r) continue;
      const sx = bx - ax, sy = by - ay, L2 = sx * sx + sy * sy; if (L2 < 1e-6) continue;
      const t = Math.max(0, Math.min(1, ((x - ax) * sx + (y - ay) * sy) / L2));
      if (Math.hypot(ax + t * sx - x, ay + t * sy - y) > r) continue;
      if (Math.abs(ux * sy - uy * sx) / Math.sqrt(L2) > 0.64) si = true;   // más de 40° respecto a la línea
    }
    if (si) break;
  }
  memo.set(k, si); return si;
}
// distancia (km) de un punto al eje Alameda–Providencia–Apoquindo
function distEje(ciu, x, y) {
  const memo = ciu.memoEje = ciu.memoEje || new Map(), k = x.toFixed(3) + ',' + y.toFixed(3);
  if (memo.has(k)) return memo.get(k);
  let best = Infinity;
  for (const [ax, ay, bx, by] of ciu.eje || []) {
    const sx = bx - ax, sy = by - ay, L2 = sx * sx + sy * sy, t = L2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * sx + (y - ay) * sy) / L2)) : 0;
    const d = Math.hypot(ax + t * sx - x, ay + t * sy - y); if (d < best) best = d;
  }
  memo.set(k, best); return best;
}
// avenidas troncales y primarias con nombre (OSM) a menos de r km de un punto: el nombre identifica el corredor
function avenidasCerca(ciu, x, y, r) {
  const memo = ciu.memoAvs = ciu.memoAvs || new Map(), k = x.toFixed(2) + ',' + y.toFixed(2) + ',' + r;
  if (memo.has(k)) return memo.get(k);
  const out = new Set();
  for (const v of (ciu.C.capas && ciu.C.capas.vias) || []) {
    if (!v.n || v.h === 0) continue; const p = v.p;
    for (let q = 0; q + 3 < p.length; q += 2) {
      const ax = p[q], ay = p[q + 1], bx = p[q + 2], by = p[q + 3];
      if (Math.min(ax, bx) > x + r || Math.max(ax, bx) < x - r || Math.min(ay, by) > y + r || Math.max(ay, by) < y - r) continue;
      const sx = bx - ax, sy = by - ay, L2 = sx * sx + sy * sy, t = L2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * sx + (y - ay) * sy) / L2)) : 0;
      if (Math.hypot(ax + t * sx - x, ay + t * sy - y) <= r) { out.add(v.n); break; }
    }
  }
  memo.set(k, out); return out;
}
// ¿hay una misma avenida que pase cerca de la zona y de la estación? Entonces el alimentador va derecho por un corredor
function enCorredor(ciu, i, e) {
  const a = avenidasCerca(ciu, ciu.x[i], ciu.y[i], P.radioCorredorZona); if (!a.size) return false;
  for (const nom of avenidasCerca(ciu, e.x, e.y, P.radioCorredorEst)) if (a.has(nom)) return true;
  return false;
}
function costoAcceso(d, año, hub = true, corredor = false) {
  const dw = Math.hypot(d, P.radioCelda) * P.fCamina;
  let c = dw <= P.maxCamina ? P.pesoCamina * dw / P.vCamina * 60 : Infinity;
  const vb = serie('vBus', año);
  const cb = P.pesoCamina * 3 + P.pesoEspera * 4 + d * P.fBus / vb * 60 * (corredor ? P.pesoBusCorredor : P.pesoBusAlim) + P.castigoAlimentador + (hub ? 0 : P.castigoAlimIntermedia) + (año < P.añoIntegracion ? P.sinIntegracion : 0);
  return Math.min(c, cb);
}
function accesoEnBus(d, año, hub, corredor) { const dw = Math.hypot(d, P.radioCelda) * P.fCamina; return dw > P.maxCamina || costoAcceso(d, año, hub, corredor) < P.pesoCamina * dw / P.vCamina * 60 - 1e-9; }

// ---------------------------------------------------------------- evaluación de la red en un año
// opciones: { cerrados: Set('linea:tramo'), sinHacinamiento, iter }
function evaluar(ciu, red, fecha, op = {}) {
  const año = Math.floor(fecha), c = ciudadEn(ciu, año), n = ciu.n;
  const G = armarGrafo(red, fecha);
  const m = G.ests.length;
  const res = { fecha, año, m, G, viajesDia: 0, horasDia: 0, cobertura: 0, pobTot: c.pobTot, porEst: {}, porLinea: [], carga: null, modo: { metro: 0, bus: 0, auto: 0 } };
  if (m < 2) {   // sin red abierta: nada que repartir
    res.intervalos = { hP: red.lineas.map(L => L.hP), hV: red.lineas.map(L => L.hV), capH: red.lineas.map(() => 0) };
    res.cargaPunta = new Float64Array(0); res.flujoDia = new Float64Array(0);
    res.modo = { metro: 0, bus: 0, auto: 0 };
    res.porLinea = red.lineas.map(() => ({ pkm: 0, km: 0, cargaMax: 0, sat: 0, arista: -1, viajes: 0, cap: 0 }));
    return res;
  }
  // cobertura: población a ≤ 1 km caminando de una estación abierta
  const E = G.ests.map(id => estPorId(red, id));
  let cub = 0;
  for (let i = 0; i < n; i++) { for (const e of E) if (dist(ciu.x[i], ciu.y[i], e.x, e.y) <= 1.0) { cub += c.pob[i]; break; } }
  res.cobertura = cub / c.pobTot;
  // demanda total motorizada y reparto sin metro (base)
  const bus0 = c.cBus;

  // intervalos por línea y periodo
  const hP = red.lineas.map(L => intervaloReal(red, L, fecha)), hV = red.lineas.map(L => Math.max(hP[red.lineas.indexOf(L)], L.hV || 6));
  const capH = red.lineas.map((L, li) => 60 / hP[li] * P.capTren);
  res.intervalos = { hP, hV, capH };

  // los buses alimentadores convergen en cabeceras, combinaciones y estaciones donde una avenida cruza la línea;
  // llegar en bus a otra estación intermedia cuesta más (castigoAlimIntermedia)
  const hub = new Uint8Array(m);
  G.ests.forEach((id, s) => { if (G.estNodos.get(id).length > 1) hub[s] = 1; });
  red.lineas.forEach(L => {
    let lo = -1, hi = -1; L.tramos.forEach((tr, k) => { if (abierto(tr, fecha)) { if (lo < 0) lo = k; hi = k + 1; } });
    if (lo < 0) return;
    hub[G.posEst.get(L.seq[lo])] = 1; hub[G.posEst.get(L.seq[hi])] = 1;
    for (let k = lo + 1; k < hi; k++) {
      const s = G.posEst.get(L.seq[k]); if (s == null || hub[s]) continue;
      const a = estPorId(red, L.seq[k - 1]), e = estPorId(red, L.seq[k]), b = estPorId(red, L.seq[k + 1]);
      if (cruzaAvenida(ciu, e.x, e.y, b.x - a.x, b.y - a.y)) hub[s] = 1;
    }
  });
  // intermodales: alimentadas y con transbordo más barato
  const inter = new Uint8Array(m);
  G.ests.forEach((id, s) => { const e = estPorId(red, id); for (const q of ciu.intermodales || []) if (fecha >= q.desde && dist(e.x, e.y, q.x, q.y) <= P.radioIntermodal) { inter[s] = 1; hub[s] = 1; } });
  res.hub = hub;
  // acceso de cada zona a las estaciones (hasta 5 más baratas)
  // maduración: los recorridos de buses y la costumbre de la gente tardan unos años en reorientarse hacia una estación nueva
  // (la L5 en Maipú y Pudahuel, 2010–11, y la L3 en 2019 llevaban mucho menos de lo que llevarían maduras)
  const extraNueva = new Float64Array(m);
  // preferencia por el eje: las estaciones sobre la Alameda–Providencia–Apoquindo se perciben más cerca
  if (P.bonoEje > 0) G.ests.forEach((id, s) => { const e = estPorId(red, id), d = distEje(ciu, e.x, e.y); extraNueva[s] -= P.bonoEje * Math.max(0, Math.min(1, (1.5 * P.radioEje - d) / (0.5 * P.radioEje))); });
  if (P.rampa > 0 && op.maduracion !== false) {
    const abreEst = new Map();
    red.lineas.forEach(L => L.tramos.forEach((t, k) => { if (!abierto(t, fecha)) return; for (const id of [L.seq[k], L.seq[k + 1]]) abreEst.set(id, Math.min(abreEst.has(id) ? abreEst.get(id) : Infinity, t.abre)); }));
    // con la red recién nacida la ciudad todavía no conoce el metro: la maduración dura más los primeros años
    let primera = Infinity; for (const v of abreEst.values()) primera = Math.min(primera, v);
    const dur = P.añosRampa + P.rampaPrimera * Math.max(0, 1 - (fecha - primera) / 8);
    G.ests.forEach((id, s) => { const edad = fecha - abreEst.get(id); extraNueva[s] += P.rampa * (P.rampaExp ? Math.exp(-edad / P.rampaExp) : Math.max(0, 1 - edad / dur)); });
  }
  const acc = [];
  for (let i = 0; i < n; i++) {
    const l = [];
    for (let s = 0; s < m; s++) {
      const d = dist(ciu.x[i], ciu.y[i], E[s].x, E[s].y); if (d > P.maxAcceso) continue;
      const co = d > 1 && P.pesoBusCorredor !== P.pesoBusAlim && enCorredor(ciu, i, E[s]);
      const enBus = accesoEnBus(d, año, hub[s], co);
      l.push([s, costoAcceso(d, año, hub[s], co) + extraNueva[s] - (inter[s] && enBus ? P.bonoIntermodal : 0), enBus]);
    }
    l.sort((a, b) => a[1] - b[1]); acc.push(l.slice(0, P.estAcceso));
  }
  // lo mismo en arreglos planos (el bucle por par de zonas es lo más caro de la evaluación)
  const K = P.estAcceso, accN = new Int32Array(n), accS = new Int32Array(n * K), accC = new Float64Array(n * K), accB = new Uint8Array(n * K);
  const accE = new Float64Array(n * K);   // exp(-dispEst · costo de acceso): el logit de estación se arma con productos
  for (let i = 0; i < n; i++) { const l = acc[i]; accN[i] = l.length; for (let k = 0; k < l.length; k++) { accS[i * K + k] = l[k][0]; accC[i * K + k] = l[k][1]; accB[i * K + k] = l[k][2] ? 1 : 0; accE[i * K + k] = Math.exp(-P.dispEst * l[k][1]); } }
  const periodos = [
    { nom: 'punta', M: op.fijo ? op.fijo.punta : c.Tp, punta: true, h: hP },
    { nom: 'valle', M: op.fijo ? op.fijo.valle : c.Tv, punta: false, h: hV },
  ];
  // el castigo de época se va cerrando en los años previos al Transantiago (afluencia real +30% entre 2003 y 2005 con la
  // red casi igual): fracción 1 hasta transicionDesde y baja linealmente hasta fracAntes2006 en 2006
  const fracEpoca = año < P.transicionDesde ? 1 : 1 + (P.fracAntes2006 - 1) * Math.min(1, (año - P.transicionDesde) / (2006 - P.transicionDesde));
  const ascM = P.ascMetro + (año < P.añoIntegracion ? P.ascMetroAntes * fracEpoca : 0);
  const flujoTotal = new Float64Array(G.aristas.length);   // viajes de ida/día por arista (ambos periodos)
  let cargaPunta = new Float64Array(G.aristas.length);      // pasajeros en la hora punta
  const entradas = new Float64Array(m), subLinea = new Float64Array(red.lineas.length);
  let viajes = 0, beneficio = 0, vBus = 0, vAuto = 0;

  for (const per of periodos) {
    const espera = per.h.map(h => P.pesoEspera * Math.min(h / 2, 4 + h / 4));
    let tA = G.aristas.map(e => e.t);
    const iters = per.punta && !op.sinHacinamiento && m > 1 ? (op.iter || 3) : 1;
    let flujoMSA = null, F = null, arboles = null;
    for (let it = 0; it < iters; it++) {
      if (it > 0) {
        // hacinamiento: el tiempo en el tren pesa más cuando la carga se acerca a la capacidad
        tA = G.aristas.map((e, k) => { const vc = cargaPunta[k] / capH[e.linea]; return e.t * (1 + 0.9 * Math.max(0, vc - 0.6) ** 2 + (vc > 1 ? 2.5 * (vc - 1) : 0)); });
      }
      if (op.cerrados) tA = tA.map((t, k) => op.cerrados.has(G.aristas[k].linea + ':' + G.aristas[k].tramo) ? Infinity : t);
      arboles = []; const Cm = [];
      const eCm = [];   // exp(-dispEst · costo en metro), sin el viaje a la misma estación
      for (let s = 0; s < m; s++) { const r = dijkstra(G, s, espera, tA); arboles.push(r); Cm.push(r.C); const e = new Float64Array(m); for (let b = 0; b < m; b++) e[b] = b === s || !(r.C[b] < Infinity) ? 0 : Math.exp(-P.dispEst * r.C[b]); eCm.push(e); }
      // diagnóstico: línea en que se sube en cada par de estaciones (la del primer tramo de la ruta, como registra la EOD)
      let raiz = null;
      if (op.diag && it === iters - 1) {
        raiz = new Int16Array(m * m).fill(-1);
        for (let a = 0; a < m; a++) { const t = arboles[a]; for (let b = 0; b < m; b++) { let v = t.mejor[b]; if (v < 0 || a === b) continue; for (let g = 0; g < 400; g++) { const p = t.pred[v]; if (p === -1) break; v = p >= 0 ? G.aristas[p].a : -2 - p; } raiz[a * m + b] = G.nodos[v].linea; } }
      }
      // reparto modal y matriz estación-estación
      F = new Float64Array(m * m); let vj = 0, bn = 0, vb = 0, va = 0;
      // elección de estación: cada zona mide ~1 km y en el centro las estaciones están a 600 m, así que los viajes de una zona
      // se reparten entre sus estaciones de acceso con un logit (dispEst) en vez de ir todos a la más barata.
      const mu = P.dispEst, D = new Float64Array(m), eD = new Float64Array(m), W = new Float64Array(P.estAcceso * m), Gb = new Float64Array(m), cv = new Float64Array(P.estAcceso), pbb = new Float64Array(P.estAcceso);
      for (let i = 0; i < n; i++) {
        const ai = acc[i], na = ai.length, iK = i * K;
        D.fill(Infinity); Gb.fill(0);
        for (let b = 0; b < m; b++) {
          // logsuma sobre las estaciones de origen: exp(-mu(c_acceso + C[a][b])) = accE · eCm
          let sw = 0;
          for (let k = 0; k < na; k++) { const w = accE[iK + k] * eCm[accS[iK + k]][b]; W[k * m + b] = w; sw += w; }
          if (!(sw > 1e-300)) continue;
          for (let k = 0; k < na; k++) W[k * m + b] /= sw;
          D[b] = -Math.log(sw) / mu;
        }
        let Dmin = Infinity; for (let b = 0; b < m; b++) if (D[b] < Dmin) Dmin = D[b];
        for (let b = 0; b < m; b++) eD[b] = D[b] < Infinity ? Math.exp(-mu * (D[b] - Dmin)) : 0;
        const o = i * n, pa = c.auto[i];
        for (let j = 0; j < n; j++) {
          const t = per.M[o + j]; if (t < 1e-3) continue;
          const nb = accN[j], jK = j * K;
          // logsuma sobre las estaciones de destino: exp(-mu(D+c)) = eD · accE (con D medido desde Dmin)
          let sw = 0;
          for (let k = 0; k < nb; k++) { const v = eD[accS[jK + k]] * accE[jK + k]; pbb[k] = v; sw += v; }
          let cm = Infinity;
          if (sw > 1e-300) { for (let k = 0; k < nb; k++) pbb[k] /= sw; cm = Dmin - Math.log(sw) / mu; }
          const cbus = bus0[o + j], caut = per.punta ? c.cAutoP[o + j] : c.cAutoV[o + j];
          const ub = -P.theta * cbus, um = -P.theta * (cm - ascM), ua = -P.theta * caut;
          const eb = Math.exp(ub), em = cm < Infinity ? Math.exp(um) : 0, ea = Math.exp(ua);
          // con auto disponible (pa) y cautivos (1-pa)
          const s1 = eb + em + ea, s0 = eb + em;
          const pm = pa * em / s1 + (1 - pa) * em / s0;
          const pb = pa * eb / s1 + (1 - pa) * eb / s0;
          const fm = op.fijo ? (em > 0 ? t : 0) : t * pm;   // op.fijo: matriz de viajes en metro dada (diagnóstico de elección de estación)
          vj += fm; vb += t * pb; va += t * (1 - pm - pb);
          const dg = op.diag && it === iters - 1 ? op.diag : null;
          if (dg) {
            const mc = dg.modoC = dg.modoC || new Float64Array(3 * ciu.C.comunas.length);
            for (const z of [ciu.comuna[i], ciu.comuna[j]]) { mc[3 * z] += t * (1 - pm - pb); mc[3 * z + 1] += t * pb; mc[3 * z + 2] += fm; }
          }
          if (em > 0) {
            // beneficio (logsuma) respecto a la ciudad sin metro, en minutos
            const ls = pa * (Math.log(s1) - Math.log(eb + ea)) + (1 - pa) * (Math.log(s0) - ub);
            bn += t * ls / P.theta;
            if (fm > 0) for (let k = 0; k < nb; k++) if (pbb[k] > 0) {
              Gb[accS[jK + k]] += fm * pbb[k];
              if (dg) { dg.bus = dg.bus || new Float64Array(m); if (accB[jK + k]) dg.bus[accS[jK + k]] += fm * pbb[k]; }
            }
          }
        }
        // viajes que salen de la zona i hacia cada estación de destino b → repartidos por estación de origen a
        for (let b = 0; b < m; b++) {
          const g = Gb[b]; if (!g) continue;
          for (let k = 0; k < na; k++) { const w = W[k * m + b]; if (w > 0) { F[ai[k][0] * m + b] += g * w; if (op.diag && it === iters - 1) { if (ai[k][2]) op.diag.bus[ai[k][0]] += g * w; if (per.punta) { const sc = op.diag.subComuna = op.diag.subComuna || new Float64Array(ciu.C.comunas.length * m); sc[ciu.comuna[i] * m + ai[k][0]] += g * w; }
            const li = raiz[ai[k][0] * m + b]; if (li >= 0) { const nl = red.lineas.length, d = op.diag;
              d.subLinea = d.subLinea || new Float64Array(nl); d.subLinea[li] += g * w; const lv = raiz[b * m + ai[k][0]]; if (lv >= 0 && !op.fijo) d.subLinea[lv] += g * w;   /* vuelta: se sube en la estación de destino */
              if (per.punta) { d.subCL = d.subCL || new Float64Array(ciu.C.comunas.length * nl); d.subCL[ciu.comuna[i] * nl + li] += g * w; } } } } }
        }
      }
      // asignación sobre los árboles
      const flujo = new Float64Array(G.aristas.length), subidas = new Float64Array(red.lineas.length);
      for (let s = 0; s < m; s++) {
        const r = arboles[s], acum = new Float64Array(G.nodos.length);
        for (let b = 0; b < m; b++) { const f = F[s * m + b]; if (f > 0 && r.mejor[b] >= 0) acum[r.mejor[b]] += f; }
        for (let q = r.orden.length - 1; q >= 0; q--) {
          const v = r.orden[q], f = acum[v]; if (!f) continue;
          const p = r.pred[v];
          if (p >= 0) { flujo[p] += f; acum[G.aristas[p].a] += f; }
          else { subidas[G.nodos[v].linea] += f; if (p <= -2) acum[-2 - p] += f; }
        }
      }
      const hora = per.punta ? P.factorHoraPunta / P.horasPunta : 0;
      const nueva = flujo.map(f => f * hora);
      flujoMSA = flujoMSA ? flujoMSA.map((v, k) => v + (nueva[k] - v) / (it + 1)) : nueva;
      if (per.punta) cargaPunta = flujoMSA;
      if (it === iters - 1) {
        viajes += vj; beneficio += bn; vBus += vb; vAuto += va;
        for (let k = 0; k < flujo.length; k++) flujoTotal[k] += flujo[k];
        subidas.forEach((v, li) => { subLinea[li] += 2 * v; });
        for (let a = 0; a < m; a++) for (let b = 0; b < m; b++) { const f = F[a * m + b]; if (f) { entradas[a] += f; entradas[b] += f; } }
        if (per.punta) { res.Fpunta = F; res.arbolesPunta = arboles; }
      }
    }
  }
  res.viajesDia = 2 * viajes;
  res.horasDia = 2 * beneficio / 60;
  res.modo = { metro: 2 * viajes, bus: 2 * vBus, auto: 2 * vAuto };
  res.cargaPunta = cargaPunta;
  // carga de la hora media del valle (aprox.): viajes del valle repartidos en sus horas, ambos sentidos ≈ simétricos
  const horasValle = P.horasServicio - 2 * P.horasPunta;
  res.cargaValle = flujoTotal.map(f => f * (1 - P.partePunta) / Math.max(1, horasValle) * 1.15);
  res.flujoDia = flujoTotal.map(f => 2 * f);
  G.ests.forEach((id, k) => { res.porEst[id] = entradas[k]; });
  // por línea: pasajeros-km, carga máxima en punta y saturación
  res.porLinea = red.lineas.map((L, li) => {
    let pkm = 0, max = 0, maxK = -1, km = 0;
    G.aristas.forEach((e, k) => {
      if (e.linea !== li) return;
      const l = largoTramo(estPorId(red, L.seq[e.tramo]), estPorId(red, L.seq[e.tramo + 1]));
      pkm += res.flujoDia[k] * l; if (e.sentido > 0) km += l;
      if (cargaPunta[k] > max) { max = cargaPunta[k]; maxK = k; }
    });
    let maxV = 0; G.aristas.forEach((e, k) => { if (e.linea === li && res.cargaValle[k] > maxV) maxV = res.cargaValle[k]; });
    const capV = 60 / hV[li] * P.capTren;
    return { pkm, km, cargaMax: max, sat: capH[li] ? max / capH[li] : 0, arista: maxK, viajes: subLinea[li], cap: capH[li], cargaValle: maxV, satValle: maxV / capV, capValle: capV };
  });
  return res;
}

// ---------------------------------------------------------------- proyectos de obra
// Duración de obras ajustada a las 21 etapas reales 1969–2023 (inicio de obras → apertura): promedio ≈ 4,5 años,
// casi independiente del largo (se excava en varios frentes a la vez). La primera línea suma 1,5 años
// (crear la empresa, talleres y cocheras). Ver medir.js: compara modelo vs real.
// La base cambia con la época: los 70 fueron lentos, 1990–2010 rápido, desde 2012 más estudios y permisos.
const DUR_BASE = { años: [1970, 1990, 2008, 2015], v: [4.25, 3.65, 3.65, 4.75] }, DUR_PRIMERA = 1.5;
function duracionObra(kmTipo, primera, fecha = 2000) {
  let d = interp(DUR_BASE.años, DUR_BASE.v, fecha) + (primera ? DUR_PRIMERA : 0);
  for (const t in kmTipo) d += kmTipo[t] * OBRAS[t].durKm;
  return Math.round(d * 4) / 4;
}
// presupuestar un trazado: puntos [{est: id existente} | {x,y}] y tipos por tramo
function presupuestar(ciu, red, fecha, trazado) {
  let costo = 0, km = 0, dur = 0, nuevas = 0, kmTipo = {};
  for (let k = 0; k < trazado.puntos.length; k++) {
    const p = trazado.puntos[k];
    const tipo = trazado.tipos[Math.max(0, k - 1)] || 'tunel';
    if (p.nueva) { costo += costoEstacion(tipo, false); nuevas++; }
    else if (p.combina) costo += costoEstacion(tipo, true) * 0.5;
    if (k > 0) {
      const a = trazado.puntos[k - 1], t = trazado.tipos[k - 1];
      const l = largoTramo(a, p); km += l; kmTipo[t] = (kmTipo[t] || 0) + l;
      costo += costoTramo(ciu, Math.floor(fecha), a, p, t);
    }
  }
  dur = duracionObra(kmTipo, !red.proyectos.length && !red.lineas.some(L => L.tramos.some(t => t.abre != null)), fecha);
  // trenes iniciales para un intervalo de 4 minutos en punta
  const vuelta = 2 * trazado.puntos.reduce((a, p, k) => k ? a + tiempoTramo(largoTramo(trazado.puntos[k - 1], p)) : a, 0) + 8;
  const trenes = trazado.extiende != null ? Math.ceil(vuelta / 4 * 1.08 * 0.5) : Math.ceil(vuelta / 4 * 1.08);
  costo += trenes * P.costoTren;
  return { costo, km, dur, nuevas, trenes };
}

// ---------------------------------------------------------------- partida
// MESES: la partida avanza mes a mes desde mayo de 1969 (inicio de las obras de la Línea 1).
const INICIO = 1969 + 4 / 12;
const fechaTxt = f => { const a = Math.floor(f + 1e-6), mes = Math.round((f - a) * 12); return ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'][mes] + ' ' + a; };

// Eventos históricos que golpean a cualquier red (la real y la tuya)
const HISTORIA = [
  { f: 1979 + 6 / 12, tipo: 'hito', txt: 'Se desregulan las micros: miles de buses nuevos recorren la ciudad. Pasan seguido y compiten con el metro.' },
  { f: 1982 + 5 / 12, tipo: 'crisis', txt: 'Crisis económica: el desempleo se dispara y la gente viaja menos.' },
  { f: 1991 + 6 / 12, tipo: 'hito', txt: 'Licitación de recorridos de buses: se ordena y reduce la flota de micros.' },
  { f: 1998 + 8 / 12, tipo: 'crisis', txt: 'Crisis asiática: menos empleo, menos viajes.' },
  { f: 1985 + 2 / 12, tipo: 'sismo', txt: 'Terremoto del 3 de marzo (M 8,0): revisión de túneles y viaductos.', danoEst: 0.06, cierre: 0.5, dem: [1, 0.9] },
  { f: 2007 + 1 / 12, tipo: 'hito', txt: 'Comienza Transantiago: tarifa integrada bus–metro. Los buses alimentan al metro y la demanda salta.' },
  { f: 2007 + 3 / 12, tipo: 'crisis', txt: 'Crisis del Transantiago: faltan buses y las esperas son eternas; el metro se repleta.' },
  { f: 2010 + 1 / 12, tipo: 'sismo', txt: 'Terremoto del 27F (M 8,8): daños en viaductos y estaciones, servicio parcial por semanas.', danoEst: 0.25, cierre: 0.5, dem: [1, 0.85] },
  { f: 2019 + 9 / 12, tipo: 'crisis', txt: 'Estallido social: estaciones incendiadas y dañadas, servicio parcial por meses.', danoEst: 2.8, dem: [6, 0.72] },
  { f: 2020 + 2 / 12, tipo: 'crisis', txt: 'Pandemia de COVID-19: cuarentenas, la demanda se desploma.', dem: [30, 0.45] },
];
function factorDemanda(estado, f) {
  // multiplicadores temporales (estacionalidad + historia)
  let m = 1;
  const mes = Math.round((f - Math.floor(f)) * 12);
  m *= [0.9, 0.72, 0.98, 1.02, 1.03, 1.02, 0.95, 1.02, 0.98, 1.03, 1.03, 0.97][mes];
  for (const h of HISTORIA) if (h.dem) {
    const dt = (f - h.f) * 12;
    if (dt >= 0 && dt < h.dem[0]) {
      if (h.tipo === 'crisis' && h.dem[0] > 12) m *= h.dem[1] + (1 - h.dem[1]) * Math.min(1, dt / h.dem[0]) ** 0.8;
      else m *= h.dem[1];
    }
  }
  return m;
}

// Lugares de eventos masivos (aforo, desde/hasta)
const RECINTOS = [
  { nombre: 'Estadio Nacional', lat: -33.4646, lon: -70.6107, aforo: 48000, desde: 1938, tipos: ['partido de la Roja', 'concierto', 'Teletón', 'final de Copa'] },
  { nombre: 'Estadio Monumental', lat: -33.5064, lon: -70.6059, aforo: 45000, desde: 1989, tipos: ['Superclásico', 'concierto'] },
  { nombre: 'Estadio San Carlos de Apoquindo', lat: -33.3958, lon: -70.5021, aforo: 14000, desde: 1988, tipos: ['partido de la UC'] },
  { nombre: 'Estadio Santa Laura', lat: -33.4049, lon: -70.6585, aforo: 19000, desde: 1923, tipos: ['partido de Unión Española'] },
  { nombre: 'Parque O\'Higgins', lat: -33.4627, lon: -70.6609, aforo: 90000, desde: 1969, tipos: ['fondas de Fiestas Patrias', 'festival'], mes: 8 },
  { nombre: 'Movistar Arena', lat: -33.4625, lon: -70.6625, aforo: 15000, desde: 2006, tipos: ['concierto', 'show'] },
  { nombre: 'Espacio Riesco', lat: -33.3781, lon: -70.6222, aforo: 20000, desde: 2000, tipos: ['feria', 'concierto'] },
  { nombre: 'Club Hípico', lat: -33.4569, lon: -70.6745, aforo: 30000, desde: 1923, tipos: ['El Ensayo', 'festival'] },
  { nombre: 'Estadio Bicentenario de La Florida', lat: -33.5377, lon: -70.5738, aforo: 12000, desde: 2008, tipos: ['partido de Audax'] },
  { nombre: 'Parque Cerrillos', lat: -33.4908, lon: -70.7102, aforo: 60000, desde: 2019, tipos: ['festival'] },
];

const INCIDENTES = [
  { txt: 'Falla de un tren', h: [0.5, 1.5], p: 0.36 },
  { txt: 'Falla de señalización', h: [1, 3], p: 0.22 },
  { txt: 'Persona en la vía', h: [0.7, 1.5], p: 0.18 },
  { txt: 'Corte de energía', h: [1.5, 4], p: 0.12 },
  { txt: 'Objeto en la catenaria / vía', h: [1, 2.5], p: 0.12 },
];

function nuevaPartida(ciu, op = {}) {
  const red = op.red || redVacia();
  const e = {
    version: 1, fecha: op.inicio != null ? op.inicio : INICIO, red, caja: op.caja || 0, semilla: op.semilla || 12345,
    reputacion: 60, mantencion: 1, // 0.6 baja, 1 normal, 1.4 alta
    noticias: [], historia: [], anual: [], acum: { horas: 0, viajes: 0 },
    eval: null, evalFecha: -1, sucio: true, modo: op.modo || 'historia',
    presupuesto: op.presupuesto || null, delta: 0, mesesVistos: 0, incidentesMes: [],
  };
  e.rs = e.semilla >>> 0;   // estado del azar (se guarda con la partida)
  return e;
}

// azar reproducible guardado en el estado
function azar(e) { let a = e.rs | 0; a = a + 0x6D2B79F5 | 0; e.rs = a >>> 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }
function noticia(e, tipo, txt, extra) { e.noticias.unshift(Object.assign({ f: e.fecha, tipo, txt }, extra || {})); if (e.noticias.length > 200) e.noticias.length = 200; }

// ingreso base del año (inyección del Estado al estilo de la real) en MMUS$
// presupuesto base del año: la inversión real del Metro ese año. Después de 2025 el plan oficial se acaba (2034 en adelante
// queda en cero), así que desde 2026 hay un piso igual al promedio invertido entre 2000 y 2025.
function ingresoBase(e, año) {
  const p = e.presupuesto; if (!p) return 0;
  const v = p[año] || 0;
  if (año <= 2025) return v;
  if (e.pisoPres == null) { let s = 0, k = 0; for (let a = 2000; a <= 2025; a++) { s += p[a] || 0; k++; } e.pisoPres = s / k; }
  return Math.max(v, e.pisoPres);
}
// ---------------------------------------------------------------- bonos
const cuotaBono = monto => { const r = P.tasaBono / 12, n = P.plazoBono * 12; return monto * r / (1 - (1 + r) ** -n); };
const saldoBono = d => { const r = P.tasaBono / 12; return d.cuota * (1 - (1 + r) ** -d.meses) / r; };
// margen operacional de los últimos 12 meses (pasajes + no tarifarios − operación), en MMUS$/año
function margenAnual(e) { const H = (e.historia || []).slice(-12); return H.length ? H.reduce((a, h) => a + (h.ingreso || 0) - (h.costo || 0), 0) * 12 / H.length : 0; }
// cuánto se puede emitir hoy: la cuota anual de toda la deuda no puede pasar del límite
function capacidadBonos(e) {
  const deudas = e.deudas || [], servicio = deudas.reduce((a, d) => a + d.cuota * 12, 0), saldo = deudas.reduce((a, d) => a + saldoBono(d), 0);
  const margen = margenAnual(e), base = ingresoBase(e, Math.floor(e.fecha + 1e-6));
  const servicioMax = P.bonoMargen * Math.max(0, margen) + P.bonoGarantia * base;
  const libre = Math.max(0, servicioMax - servicio), unidad = cuotaBono(1) * 12;
  return { servicio, servicioMax, saldo, margen, montoMax: e.modo === 'arena' ? 0 : libre / unidad };
}
function emitirBono(e, monto) {
  const cap = capacidadBonos(e); if (monto > cap.montoMax + 1e-6 || monto <= 0) return null;
  const d = { monto, cuota: cuotaBono(monto), meses: P.plazoBono * 12, inicio: e.fecha };
  (e.deudas = e.deudas || []).push(d); e.caja += monto;
  noticia(e, 'presupuesto', `Metro emite bonos por MMUS$ ${Math.round(monto)} a ${P.plazoBono} años (${(P.tasaBono * 100).toFixed(1)}% real): MMUS$ ${(d.cuota * 12).toFixed(1)} al año en cuotas.`);
  return d;
}

// fecha estimada de apertura de cada obra en curso (y de una obra hipotética `extra` = {costo, dur}), proyectando la caja
// mes a mes con el presupuesto de cada año, el delta actual y el resultado operacional del último año; las obras se pagan
// en orden de inicio, como en avanzarMes. Devuelve { idObra: fecha } (sin fecha si no se termina en 60 años).
function estimarAperturas(e, extra) {
  const ps = e.red.proyectos.filter(p => p.abre == null).map(p => ({ id: p.id, resta: p.costo - p.gastado, cuota: p.costo / (p.dur * 12) }));
  if (extra) ps.push({ id: '_nueva', resta: extra.costo, cuota: extra.costo / (extra.dur * 12) });
  const out = {};
  if (e.modo === 'arena') { for (const p of ps) out[p.id] = e.fecha; return out; }
  const H = (e.historia || []).slice(-12), r = H.length ? H.reduce((a, h) => a + (h.ingreso || 0) - (h.costo || 0), 0) / H.length : 0;
  const opMes = r * (r > 0 ? P.reinversion : 1);
  let caja = e.caja, f = e.fecha, pend = ps.length;
  const deudas = (e.deudas || []).map(d => ({ cuota: d.cuota, meses: d.meses }));
  for (let mes = 0; mes < 720 && pend > 0; mes++) {
    caja += ingresoBase(e, Math.floor(f + 1e-6)) / 12 * (1 + (e.delta || 0));
    for (const d of deudas) if (d.meses > 0) { caja -= d.cuota; d.meses--; }
    f = Math.round((f + 1 / 12) * 12) / 12;
    for (const p of ps) {
      if (out[p.id] != null) continue;
      const pago = Math.min(p.cuota, Math.max(0, caja)); p.resta -= pago; caja -= pago;
      if (p.resta <= 1e-6) { out[p.id] = f; pend--; }
    }
    caja += opMes;
  }
  return out;
}

function proyectarObra(ciu, e, trazado, nombre, color) {
  const red = e.red, f = e.fecha;
  const pres = presupuestar(ciu, red, f, trazado);
  const id = 'p' + (red.sig++);
  let L;
  if (trazado.extiende != null) {
    L = red.lineas[trazado.extiende];
  } else {
    L = { id: 'L' + (red.sig++), nombre: nombre || ('Línea ' + (red.lineas.length + 1)), color: color || COLORES[red.lineas.length % COLORES.length], seq: [], tramos: [], hP: 4, hV: 7, trenes: 0 };
    red.lineas.push(L);
  }
  // materializar estaciones
  const ids = trazado.puntos.map(p => p.est != null ? p.est : nuevaEstacion(red, p.x, p.y, p.nombre || 'Estación').id);
  const tramos = trazado.tipos.map(t => ({ tipo: t, abre: null, proy: id }));
  if (trazado.extiende != null && trazado.alInicio) { L.seq = ids.slice().reverse().concat(L.seq.slice(1)); L.tramos = tramos.slice().reverse().concat(L.tramos); }
  else if (trazado.extiende != null) { L.seq = L.seq.concat(ids.slice(1)); L.tramos = L.tramos.concat(tramos); }
  else { L.seq = ids; L.tramos = tramos; }
  const p = { id, linea: L.id, nombre: (trazado.extiende != null ? 'Extensión ' : '') + L.nombre, costo: pres.costo, gastado: 0, dur: pres.dur, inicio: f, abre: null, trenes: pres.trenes, km: pres.km };
  red.proyectos.push(p);
  noticia(e, 'obra', `Comienzan las obras: ${p.nombre} (${pres.km.toFixed(1)} km, MMUS$ ${Math.round(pres.costo)}, ~${pres.dur} años).`);
  e.sucio = true;
  return p;
}

// cancelar un proyecto no terminado: lo gastado se pierde; se quitan sus tramos (solo si están en un extremo)
function cancelarObra(e, pid) {
  const red = e.red, p = red.proyectos.find(q => q.id === pid); if (!p || p.abre != null) return false;
  const L = red.lineas.find(l => l.id === p.linea);
  while (L.tramos.length && L.tramos[L.tramos.length - 1].proy === pid) { L.tramos.pop(); L.seq.pop(); }
  while (L.tramos.length && L.tramos[0].proy === pid) { L.tramos.shift(); L.seq.shift(); }
  if (!L.tramos.length) red.lineas.splice(red.lineas.indexOf(L), 1);
  const usadas = new Set(red.lineas.flatMap(l => l.seq));
  red.est = red.est.filter(s => usadas.has(s.id));
  red.proyectos.splice(red.proyectos.indexOf(p), 1);
  noticia(e, 'obra', `Se cancela ${p.nombre}. Se pierden MMUS$ ${Math.round(p.gastado)} ya invertidos.`);
  return true;
}

// costo operacional anual de la red (MMUS$)
function costoOperacion(e, ev) {
  const red = e.red; let c = 0;
  red.lineas.forEach((L, li) => {
    const v = vueltaLinea(red, L, e.fecha); if (v.km <= 0) return;
    const hP = ev ? ev.intervalos.hP[li] : L.hP, hV = Math.max(hP, L.hV || 6);
    const trenesHora = 2 * (60 / hP) * P.horasPunta * 2 + 2 * (60 / hV) * (P.horasServicio - 2 * P.horasPunta);
    c += trenesHora * v.km * P.costoTrenKm * 365 * 0.85 * e.mantencion ** 0.6;
    c += v.km * P.costoFijoKm * e.mantencion;
  });
  c += red.est.filter(s => red.lineas.some(L => L.seq.includes(s.id) && L.tramos.some((t, k) => abierto(t, e.fecha) && (L.seq[k] === s.id || L.seq[k + 1] === s.id)))).length * P.costoEstAño;
  return c;
}

// avanzar un mes
// op.async: no evalúa aquí; marca e.pideEval y usa la última evaluación disponible (el navegador evalúa en un worker)
function avanzarMes(ciu, e, ref, op = {}) {
  const red = e.red, rng = () => azar(e), f0 = e.fecha, año0 = Math.floor(f0 + 1e-6);
  const f = Math.round((f0 + 1 / 12) * 12) / 12, año = Math.floor(f + 1e-6);
  const resumen = { incidentes: [], eventos: [], aperturas: [] };
  // ingreso mensual
  const base = ingresoBase(e, año0) / 12;
  e.caja += base * (1 + e.delta);
  // cuotas de los bonos (se pagan siempre; si no alcanza, la caja queda negativa y las obras se detienen)
  if (e.deudas && e.deudas.length) {
    let pagado = 0;
    for (const d of e.deudas) { e.caja -= d.cuota; pagado += d.cuota; d.meses--; }
    const antes = e.deudas.length; e.deudas = e.deudas.filter(d => d.meses > 0);
    if (e.deudas.length < antes) noticia(e, 'presupuesto', 'Metro termina de pagar una emisión de bonos.');
    if (e.caja < 0 && pagado > 0 && (e.avisoDeuda == null || f0 - e.avisoDeuda >= 1)) { e.avisoDeuda = f0; noticia(e, 'gasto', `La deuda pesa: las cuotas de los bonos (MMUS$ ${(pagado * 12).toFixed(0)} al año) dejan la caja en rojo y las obras se detienen.`); }
  }
  // obras
  for (const p of red.proyectos) {
    if (p.abre != null) continue;
    const cuota = p.costo / (p.dur * 12), pago = Math.min(cuota, Math.max(0, e.caja));
    p.gastado += pago; e.caja -= pago;
    // sin plata para la cuota completa: la obra se atrasa (se avisa como mucho una vez al año)
    if (pago < cuota * 0.98 && p.gastado < p.costo - 1e-6) {
      p.mesesAtraso = (p.mesesAtraso || 0) + (1 - pago / cuota);
      if (p.avisoAtraso == null || f0 - p.avisoAtraso >= 1) { p.avisoAtraso = f0; noticia(e, 'gasto', `Falta plata: las obras de ${p.nombre} ${pago <= 0 ? 'están detenidas' : 'avanzan más lento'}${ingresoBase(e, año0) <= 0 ? ` (en ${año0} el Estado no invierte en metro)` : ''}.`); }
    }
    if (p.gastado >= p.costo - 1e-6) {
      p.abre = f;
      const L = red.lineas.find(l => l.id === p.linea);
      for (const t of L.tramos) if (t.proy === p.id) t.abre = f;
      L.trenes += p.trenes;
      e.sucio = true;
      resumen.aperturas.push(p);
      noticia(e, 'apertura', `¡Inauguración! ${p.nombre}: ${p.km.toFixed(1)} km abiertos al público.`);
    }
  }
  e.fecha = f;
  if (año !== año0) e.sucio = true;
  // historia
  for (const h of HISTORIA) if (h.f > f0 + 1e-6 && h.f <= f + 1e-6) {
    noticia(e, h.tipo, h.txt);
    if (h.danoEst) { const n = red.est.length, costo = h.danoEst * n; e.caja -= costo; if (costo > 0.5) noticia(e, 'gasto', `Reparaciones: MMUS$ ${Math.round(costo)} (${n} estaciones).`); }
    if (h.f >= P.añoIntegracion && h.f < P.añoIntegracion + 0.2) e.sucio = true;
  }
  // evaluar si cambió la red o el año
  if (e.sucio || !e.eval) {
    if (op.async) e.pideEval = true;
    else { e.eval = resumirEval(evaluar(ciu, red, f)); e.sucio = false; }
  }
  if (!e.eval) { e.historia.push({ f, viajesDia: 0, horasDia: 0, caja: e.caja, rep: e.reputacion, ingreso: 0, costo: 0 }); return resumen; }
  const ev = e.eval, fd = factorDemanda(e, f), mesD = 30.4 * (P.diasHabiles / 365);
  // incidentes aleatorios por línea
  let perdidos = 0;
  red.lineas.forEach((L, li) => {
    const lin = ev.porLinea[li]; if (!lin || lin.km <= 0) return;
    const edad = 1 + Math.max(0, f - Math.min(...L.tramos.filter(t => t.abre != null).map(t => t.abre))) / 30;
    const lam = lin.km * 0.028 * edad * (1 + 2 * Math.max(0, lin.sat - 0.85)) / e.mantencion;
    let k = 0; const u = rng(); let pk = Math.exp(-lam), acum = pk; while (u > acum && k < 6) { k++; pk *= lam / k; acum += pk; }
    for (let q = 0; q < k; q++) {
      let r = rng(), tipo = INCIDENTES[0]; for (const t of INCIDENTES) { if (r < t.p) { tipo = t; break; } r -= t.p; }
      const horas = tipo.h[0] + rng() * (tipo.h[1] - tipo.h[0]);
      const abiertos = L.tramos.map((t, k2) => k2).filter(k2 => abierto(L.tramos[k2], f));
      const k0 = abiertos[Math.floor(rng() * abiertos.length)];
      const enPunta = rng() < 0.35;
      // pasajeros afectados: los que pasan por el tramo en esas horas
      const ida = ev.G.aristas.findIndex(a => a.linea === li && a.tramo === k0);
      const flujoTramo = ida >= 0 ? (ev.flujoDia[ida] + ev.flujoDia[ida + 1]) : 0;
      const parte = enPunta ? Math.min(1, horas / P.horasPunta) * P.partePunta * 0.5 : Math.min(1, horas / 10) * (1 - P.partePunta) * 0.5;
      const afect = flujoTramo * parte * fd;
      perdidos += afect * 0.4;
      const a = estPorId(red, L.seq[k0]), b = estPorId(red, L.seq[k0 + 1]);
      resumen.incidentes.push({ linea: li, tramo: k0, horas, afect });
      if (afect > 20000 || horas > 2.5) noticia(e, 'incidente', `${tipo.txt} en ${L.nombre} entre ${a.nombre} y ${b.nombre}${enPunta ? ' en hora punta' : ''}: ${horas.toFixed(1)} h, ~${Math.round(afect / 1000)} mil pasajeros afectados.`, { linea: li, tramo: k0 });
      e.reputacion -= Math.min(3, afect / 40000 + horas * 0.15);
    }
  });
  // eventos masivos
  for (const R of RECINTOS) {
    if (año < R.desde) continue;
    const mes = Math.round((f - año) * 12);
    let pr = R.aforo > 40000 ? 0.22 : 0.12; if (R.mes != null) pr = mes === R.mes ? 1 : 0;
    if (rng() > pr) continue;
    if (!R.x) { R.x = (R.lon + 70.6504) * 111.32 * Math.cos(33.4378 * Math.PI / 180); R.y = (R.lat + 33.4378) * 110.57; }
    const tipo = R.tipos[Math.floor(rng() * R.tipos.length)];
    const asist = Math.round(R.aforo * (0.6 + 0.4 * rng()));
    // estación abierta más cercana
    let best = null, bd = 9;
    for (const id of ev.G.ests) { const s = estPorId(red, id), d = dist(s.x, s.y, R.x, R.y); if (d < bd) { bd = d; best = s; } }
    let enMetro = 0, sat = 0;
    if (best && bd < 1.6) {
      const quiere = asist * (bd < 0.7 ? 0.7 : 0.45) * (1 - 0.3 * serie('motor', año));
      const lineas = red.lineas.map((L, li) => [L, li]).filter(([L]) => L.seq.includes(best.id));
      const capLibre = lineas.reduce((a, [L, li]) => a + ev.intervalos.capH[li] * 2 * 1.3 * Math.max(0.25, 1 - (ev.porLinea[li]?.sat || 0) * 0.6), 0);
      enMetro = Math.min(quiere, capLibre); sat = quiere / Math.max(1, capLibre);
    }
    const ev2 = { recinto: R.nombre, tipo, asist, enMetro, est: best && bd < 1.6 ? best.nombre : null, sat, x: R.x, y: R.y };
    resumen.eventos.push(ev2);
    // sin metro cerca no se castiga (la red real tampoco lo tenía siempre); solo se informa si ya hay red
    const hayRed = ev.G.ests.length > 0;
    if (asist > 12000 && (ev2.est || (hayRed && asist > 30000 && rng() < 0.35))) {
      let txt = `${tipo[0].toUpperCase() + tipo.slice(1)} en ${R.nombre} (${Math.round(asist / 1000)} mil personas): `;
      if (!ev2.est) { txt += 'sin metro cerca, la salida es un caos de buses y autos.'; }
      else if (sat > 1.15) { txt += `la estación ${ev2.est} colapsa; el metro lleva ${Math.round(enMetro / 1000)} mil y hay filas de una hora.`; e.reputacion -= 1.2; }
      else { txt += `el metro lleva a ${Math.round(enMetro / 1000)} mil por ${ev2.est} sin problemas.`; e.reputacion += 0.5; }
      noticia(e, 'evento', txt, { x: R.x, y: R.y });
    }
  }
  // satisfacción por hacinamiento
  let pesoSat = 0, sumSat = 0;
  ev.porLinea.forEach(l => { if (l.km > 0) { pesoSat += l.viajes; sumSat += l.viajes * Math.max(0, l.sat - 0.8); } });
  const hac = pesoSat > 0 ? sumSat / pesoSat : 0;
  e.reputacion += (66 - e.reputacion) * 0.08 - hac * 2.2;
  e.reputacion = Math.max(0, Math.min(100, e.reputacion));
  // pasajeros e ingresos del mes
  const eventosMetro = resumen.eventos.reduce((a, x) => a + x.enMetro * 2, 0);
  const viajesMes = Math.max(0, ev.viajesDia * fd * mesD - perdidos) + eventosMetro;
  const ingreso = viajesMes * P.tarifa * (1 + P.noTarifario) / 1e6;
  const costo = costoOperacion(e, ev) / 12;
  const resultado = ingreso - costo;
  e.caja += resultado * (resultado > 0 ? P.reinversion : 1);
  e.acum.viajes += viajesMes;
  e.acum.horas += ev.horasDia * fd * mesD;
  e.mesesVistos++;
  resumen.viajesMes = viajesMes; resumen.ingreso = ingreso; resumen.costo = costo; resumen.fd = fd;
  e.historia.push({ f, viajesDia: ev.viajesDia * fd, horasDia: ev.horasDia * fd, caja: e.caja, rep: e.reputacion, ingreso, costo });
  // cierre de año: delta del presupuesto según rendimiento frente a la red real
  if (año !== año0) {
    const H = e.historia.filter(h => Math.floor(h.f - 1e-6) === año0);
    const horas = H.reduce((a, h) => a + h.horasDia, 0) / Math.max(1, H.length);
    const viajes = H.reduce((a, h) => a + h.viajesDia, 0) / Math.max(1, H.length);
    // rendimiento = horas ahorradas por cada US$ 1 M ya invertido en red abierta, frente al Metro real ese mismo año
    const r = ref && ref.anual ? ref.anual[año0] : null;
    const enServicio = red.proyectos.filter(p => p.abre != null).reduce((a, p) => a + p.costo, 0) + (e.trenesComprados || 0) * P.costoTren;
    const efic = enServicio > 0 ? horas / enServicio : 0;
    const eficReal = r && r.enServicio > 0 ? r.horasDia / r.enServicio : 0;
    let d = 0;
    if (eficReal > 0 && efic > 0) d = 0.5 * (efic / eficReal - 1);
    else if (efic > 0) d = 0.2;
    d += 0.15 * (e.reputacion - 60) / 40;
    e.efic = efic; e.eficReal = eficReal;
    e.delta = Math.max(-0.35, Math.min(0.35, d));
    e.anual.push({ año: año0, horasDia: horas, viajesDia: viajes, efic, eficReal, caja: e.caja, rep: e.reputacion, delta: e.delta, km: red.lineas.reduce((a, L) => a + vueltaLinea(red, L, f).km, 0) });
    if (e.presupuesto) noticia(e, 'presupuesto', `Presupuesto ${año}: MMUS$ ${Math.round(ingresoBase(e, año) * (1 + e.delta))} (${e.delta >= 0 ? '+' : ''}${Math.round(e.delta * 100)}%: tu red ahorra ${efic.toFixed(0)} h/día por US$ 1 M invertido${eficReal ? `, el Metro real ${eficReal.toFixed(0)}` : ''}).`);
  }
  return resumen;
}

// lo que se guarda de una evaluación (liviano, se puede copiar entre hilos)
function resumirEval(ev) {
  return { fecha: ev.fecha, año: ev.año, viajesDia: ev.viajesDia, horasDia: ev.horasDia, cobertura: ev.cobertura, modo: ev.modo, porEst: ev.porEst, porLinea: ev.porLinea,
    intervalos: ev.intervalos, cargaValle: Array.from(ev.cargaValle || []), flujoDia: Array.from(ev.flujoDia), cargaPunta: Array.from(ev.cargaPunta),
    G: { aristas: ev.G.aristas.map(a => ({ a: a.a, b: a.b, linea: a.linea, tramo: a.tramo, sentido: a.sentido })), ests: ev.G.ests } };
}
const API = { INTERMODALES, EPOCAS, distEje, PUERTAS, estimarAperturas, ingresoBase, capacidadBonos, emitirBono, cuotaBono, margenAnual, perfil: () => PERFIL, resumirEval, azar, P, OBRAS, COLORES, SERIES, serie, HISTORIA, RECINTOS, INICIO, fechaTxt, rngSemilla, prepararCiudad, ciudadEn, redVacia, nuevaEstacion, estPorId, abierto,
  costoTramo, costoEstacion, largoTramo, tiempoTramo, vueltaLinea, trenesNecesarios, intervaloReal, armarGrafo, evaluar, presupuestar, duracionObra,
  nuevaPartida, proyectarObra, cancelarObra, avanzarMes, costoOperacion, factorDemanda, densidad, noticia, dist };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else raiz.METRO = API;
})(typeof window !== 'undefined' ? window : globalThis);
