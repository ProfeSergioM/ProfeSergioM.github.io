// FLETES — camiones tranquilos por el sur de Chile: bucle principal, cámara, mundo, GPS, cargas, radio y HUD.
// Motor gráfico tomado de TURBO 40 (lienzo 400x225 pixelado, vista isométrica, vóxeles, CRT).
(function () {
  'use strict';
  const GR = window.GR, AU = window.AU, MU = window.MUNDO, N = window.NUCLEO, C = window.CARGAS, RADIO = window.RADIO, SEM = window.SEMAFOROS, EMP = window.EMPRESA;
  const W = 400, H = 225, S = GR.S;
  const cv = document.getElementById('pantalla'), ctx = cv.getContext('2d');
  cv.width = W; cv.height = H;
  const gcv = document.getElementById('brillo'), gctx = gcv.getContext('2d');
  gcv.width = W; gcv.height = H;
  ctx.imageSmoothingEnabled = false;

  // ---------- entrada ----------
  const keys = { up: false, down: false, left: false, right: false };
  const pressed = new Set();
  const KM = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
  const ACC = { ' ': 'accion', Enter: 'accion', r: 'radio', R: 'radioAtras', m: 'mapa', M: 'mapa', s: 'mudo', S: 'mudo', h: 'bocina', H: 'bocina', Escape: 'pausa', p: 'pausa', P: 'pausa', Tab: 'mapa', c: 'camara', C: 'camara', e: 'empresa', E: 'empresa' };
  let audioListo = false;
  function despertarAudio() { AU.init(); if (!audioListo) { audioListo = true; } }
  function press(k) { if (!keys[k]) pressed.add(k); keys[k] = true; despertarAudio(); }
  const release = k => { keys[k] = false; };
  addEventListener('keydown', e => {
    const k = KM[e.key];
    if (k) { e.preventDefault(); press(k); return; }
    const a = ACC[e.key];
    if (a) { e.preventDefault(); if (!e.repeat) { pressed.add(a); despertarAudio(); } }
  });
  addEventListener('keyup', e => { const k = KM[e.key]; if (k) { release(k); e.preventDefault(); } });
  addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
  const P = k => pressed.has(k);

  // ---------- controles táctiles (como en TURBO 40, más botones de radio, carga y mapa) ----------
  const TACTIL = /[?&]tactil\b/.test(location.search) || (window.matchMedia && matchMedia('(pointer: coarse)').matches) || 'ontouchstart' in window;
  let mandos = null;
  function zona(cls, eje, teclas, html) {
    const el = document.createElement('div');
    el.className = 'zona ' + cls; el.innerHTML = html;
    const dedos = new Map();
    const sync = () => {
      const on = new Set(dedos.values());
      for (const k of teclas) { if (on.has(k)) { if (!keys[k]) press(k); } else if (keys[k]) release(k); }
      el.querySelectorAll('[data-k]').forEach(b => b.classList.toggle('activo', on.has(b.dataset.k)));
    };
    const cual = e => {
      const r = el.getBoundingClientRect();
      const f = eje === 'x' ? (e.clientX - r.left) / r.width : (e.clientY - r.top) / r.height;
      return eje === 'x' ? (f < 0.5 ? teclas[0] : teclas[1]) : (f < 0.42 ? teclas[0] : teclas[1]);
    };
    el.addEventListener('pointerdown', e => { e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch (_) { } dedos.set(e.pointerId, cual(e)); sync(); });
    el.addEventListener('pointermove', e => { if (dedos.has(e.pointerId)) { dedos.set(e.pointerId, cual(e)); sync(); } });
    const fin = e => { if (dedos.delete(e.pointerId)) sync(); };
    el.addEventListener('pointerup', fin); el.addEventListener('pointercancel', fin); el.addEventListener('lostpointercapture', fin);
    el.addEventListener('contextmenu', e => e.preventDefault());
    return el;
  }
  if (TACTIL) {
    document.body.classList.add('tactil');
    mandos = document.createElement('div'); mandos.id = 'mandos';
    mandos.appendChild(zona('volante', 'x', ['left', 'right'], '<div class="tecla" data-k="left">◀</div><div class="tecla" data-k="right">▶</div>'));
    mandos.appendChild(zona('pedales', 'y', ['up', 'down'], '<div class="tecla gas" data-k="up">▲<small>ACELERAR</small></div><div class="tecla freno" data-k="down">▼<small>FRENO</small></div>'));
    const botones = document.createElement('div'); botones.className = 'botones';
    for (const [k, txt] of [['accion', 'PEDIDOS'], ['empresa', 'EMPRESA'], ['radio', 'RADIO'], ['mapa', 'MAPA'], ['camara', 'VISTA']]) {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = txt; b.dataset.a = k;
      b.addEventListener('pointerdown', e => { e.preventDefault(); despertarAudio(); pressed.add(k); });
      botones.appendChild(b);
    }
    mandos.appendChild(botones);
    const gira = document.createElement('div'); gira.id = 'girar'; gira.textContent = '↻ GIRA EL CELULAR PARA VERLO MÁS GRANDE';
    mandos.appendChild(gira);
    const son = document.createElement('button'); son.id = 'sonido'; son.type = 'button'; son.textContent = '♪';
    son.addEventListener('pointerdown', e => { e.preventDefault(); despertarAudio(); pressed.add('mudo'); });
    mandos.appendChild(son);
    document.body.appendChild(mandos);
    document.addEventListener('touchmove', e => e.preventDefault(), { passive: false });
  }
  function fit() {
    const box = document.getElementById('marco');
    const vw = innerWidth, vh = innerHeight;
    let s, x, y;
    if (!TACTIL) {
      s = Math.min(vw / W, vh / H);
      if (s >= 3) s = Math.floor(s);
      x = (vw - W * s) / 2; y = (vh - H * s) / 2;
    } else if (vw > vh) {
      const banda = Math.max(104, Math.min(170, vw * 0.17));
      s = Math.min((vw - 2 * banda) / W, (vh - 44) / H);
      x = (vw - W * s) / 2; y = Math.max(0, (vh - 44 - H * s) / 2);
      mandos.className = 'horizontal';
      mandos.style.setProperty('--banda', banda + 'px');
    } else {
      s = Math.min(vw / W, (vh * 0.5) / H);
      const ctrl = Math.max(vh - 300, 56 + H * s + 60);
      x = (vw - W * s) / 2; y = Math.max(50, (ctrl - 50 - H * s) / 2);
      mandos.className = 'vertical';
      mandos.style.setProperty('--arriba', Math.round(ctrl) + 'px');
    }
    box.style.width = Math.floor(W * s) + 'px'; box.style.height = Math.floor(H * s) + 'px';
    box.style.left = Math.round(x) + 'px'; box.style.top = Math.round(y) + 'px';
  }
  addEventListener('resize', fit); fit();

  // ---------- mundo y recursos ----------
  let M = null, suelo = null, camSpr = null, autoSpr = null, deco = null, ruta = null, decoGen = null;
  const edifCache = new Map();
  let estado = 'cargando', stT = 0, frame = 0;
  let partida = null, cam = null, camPos = { x: 0, y: 0 }, autos = [], ofertas = [], selOf = 0, depAqui = null, resumen = null;
  let truenoT = 30, relampago = 0;
  let gps = null, gpsSt = { i: 0 }, gpsT = 0, msgs = [], parts = [], lluvia = 0, lluviaT = 0, radioMsgT = -9, mapaZoom = 0, pausaSel = 0;
  let tractoCol = 'rojo';
  let doms = null, empSel = 0, empSub = null, empSubSel = 0, metaVista = false; // domicilios; pantalla de empresa
  // vista: 'iso' (isométrica) o '3p' (tercera persona desde atrás); se recuerda en el navegador
  let vista = '3p', vista3 = null, dtCuadro = 1 / 60; // por defecto, la vista desde atrás
  try { if (localStorage.getItem('fletesVista') === 'iso') vista = 'iso'; } catch (e) { /* sin almacenamiento */ }
  const rnd = (a, b) => a + Math.random() * (b - a);

  // la partida se guarda en el navegador (versión 2: empresa con flota). Una partida de la versión anterior no se carga.
  function guardar() {
    if (!partida || !cam) return;
    const P = partida;
    try { localStorage.setItem('fletes', JSON.stringify({ version: EMP.VERSION, dinero: P.dinero, entregas: P.entregas, t: P.t, tReal: P.tReal, vehiculo: P.vehiculo, maxTier: P.maxTier,
      flota: P.flota, hitos: P.hitos, meta: P.meta, multas: P.multas || 0, ganadoFlota: P.ganadoFlota || 0, col: tractoCol, pos: { x: cam.x, y: cam.y, a: cam.a }, hist: P.historial.slice(-20) })); } catch (e) { /* sin almacenamiento */ }
  }
  function leerGuardado() { try { const g = JSON.parse(localStorage.getItem('fletes') || 'null'); return g && g.version === EMP.VERSION ? g : null; } catch (e) { return null; } }
  function guardadoViejo() { try { const g = JSON.parse(localStorage.getItem('fletes') || 'null'); return !!g && g.version !== EMP.VERSION; } catch (e) { return false; } }

  function iniciar() {
    M = MU.crear(window.MAPA);
    M.sem = SEM.crear(M, window.MAPA.semaforos); M.semT = 0; // antes del suelo: pinta las líneas de detención
    suelo = GR.Suelo(M);
    camSpr = GR.buildCamion();
    autoSpr = GR.buildAutos();
    deco = Object.assign(GR.buildDecor(), GR.buildRuta());
    window.__fletes.M = M;
    doms = EMP.domicilios(M);
    vista3 = window.VISTA3P.crear({ ctx, W, H, GR, M, N, suelo, DC, decoCelda, decoSprite, autoSpr,
      cam: () => cam, autos: () => autos, gps: () => gps, gpsSt: () => gpsSt, destino, encargo: () => partida && partida.encargo, colorTracto: () => tractoCol, colorEmpresa,
      dibujarLetrero, dibujarSemaforo, frame: () => frame, parts: () => parts, noche, lluvia: () => lluvia, hora: () => partida ? partida.t : 13 * 3600,
      flecha: (pr, ancho) => { const fl = flechaGiro(); if (fl) dibujarFlecha(fl, pr, ancho); } });
    estado = 'titulo'; stT = 0;
    // la cámara del título recorre la costanera de Puerto Montt
    camPos = { x: 0, y: 0 };
  }

  // ---------- decorado generado: árboles, casas, postes (determinista por celda) ----------
  const DC = 48, decoCache = new Map();
  function decoCelda(gx, gy) {
    const k = gx + ',' + gy; let l = decoCache.get(k); if (l) return l;
    l = [];
    const ocupado = (x, y, r) => {
      const q = M.enCalzada(x, y);
      if (q) { const cl = q.e.cl; if (q.m < (cl.vereda ? cl.vereda + 0.6 : cl.berma ? cl.berma + 1.2 : 1.6) + r) return true; }
      if (M.agua(x, y) || M.chocaEdif(x, y, r + 0.8)) return true;
      if (M.cruceCerca(x, y, 12 + r)) return true; // esquinas despejadas para que doblen los camiones
      for (const d of M.depositos) if (Math.hypot(d.x - x, d.y - y) < 18 + r) return true;
      for (const o of l) if (Math.hypot(o.x - x, o.y - y) < o.r + r + 1.2) return true;
      return false;
    };
    const x0 = gx * DC, y0 = gy * DC;
    for (let i = 0; i < 22; i++) {
      const h1 = GR.hash(gx * 31 + i, gy * 17 - i), h2 = GR.hash(gy * 13 + i * 7, gx * 29 + i), h3 = GR.hash(gx + i * 101, gy - i * 53);
      const x = x0 + h1 * DC, y = y0 + h2 * DC, t = M.terreno(x, y);
      let o = null;
      if (t === -1) { // campo
        const bos = vn(x / 160 + 7, y / 160) < 0.3;
        if (bos ? h3 < 0.9 : h3 < 0.12) o = { k: h3 < (bos ? 0.5 : 0.06) ? 'pino' : 'arbol', r: 0.6 };
        else if (!bos && h3 > 0.985) o = { k: h3 > 0.993 ? 'galpon' : 'cabana', r: 4.2 };
      } else if (t === MU.TER.BOSQUE) { if (h3 < 0.85) o = { k: h3 < 0.35 ? 'pino' : 'arbol', r: 0.6 }; }
      else if (t === MU.TER.PASTO) { if (h3 < 0.2) o = { k: h3 < 0.05 ? 'cerezo' : 'arbol', r: 0.6 }; }
      else if (t === MU.TER.URBANO) { if (h3 < 0.32) o = { k: 'casaColor', r: 3.6 }; else if (h3 < 0.36) o = { k: 'arbol', r: 0.6 }; }
      else if (t === MU.TER.INDUSTRIA) { if (h3 < 0.12) o = { k: 'galpon', r: 4.4 }; }
      else if (t === MU.TER.CAMPO) { if (h3 < 0.1) o = { k: 'arbol', r: 0.6 }; else if (h3 > 0.97) o = { k: 'cabana', r: 4.2 }; }
      if (!o) continue;
      o.x = x; o.y = y; o.v = Math.floor(GR.hash(i, gx + gy) * 3);
      if (o.k === 'casaColor' && M.edifEn(x, y) && M.edifEn(x, y).some(bi => { const b = M.edif[bi]; return Math.hypot(b.cx - x, b.cy - y) < 16; })) continue;
      if (ocupado(x, y, o.r)) continue;
      o.casa = o.r > 2; l.push(o);
    }
    // postes de madera con cables a lo largo de avenidas y caminos (uno cada ~30 m, por la derecha)
    const segs = M.segsRect(x0, y0, x0 + DC, y0 + DC);
    for (let i = 0; i < segs.length; i += 2) {
      const e = M.ejes[segs[i]], j = segs[i + 1];
      if (!(e.c === 'primary' || e.c === 'secondary' || e.c === 'tertiary' || (e.c === 'trunk' && !e.ow))) continue;
      const s0 = e.cum[j], s1 = e.cum[j + 1];
      for (let s = Math.ceil(s0 / 30) * 30; s < s1; s += 30) {
        const off = e.hw + (e.cl.vereda ? e.cl.vereda - 0.5 : 2.5);
        const p = N.posEje(e, s, off, {});
        if (Math.floor(p.x / DC) !== gx || Math.floor(p.y / DC) !== gy) continue;
        if (M.chocaEdif(p.x, p.y, 0.4) || M.agua(p.x, p.y)) continue;
        if (M.cruceCerca(p.x, p.y, 14)) continue; // sin postes en las esquinas
        const q = M.enCalzada(p.x, p.y); if (q && q.m < 0.5) continue;
        // rumbo de la calle (para la cruceta) y dirección hacia la calzada (para el brazo del farol)
        const p2 = N.posEje(e, Math.min(s + 1, e.len), off, {}), c0 = N.posEje(e, s, 0, {});
        let tx = p2.x - p.x, ty = p2.y - p.y; const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
        let ax = c0.x - p.x, ay = c0.y - p.y; const al = Math.hypot(ax, ay) || 1; ax /= al; ay /= al;
        l.push({ k: 'poste', x: p.x, y: p.y, r: 0.3, v: 0, eje: e.id, s, tx, ty, ax, ay });
      }
    }
    decoCache.set(k, l);
    if (decoCache.size > 3000) { const it = decoCache.keys(); for (let n = 0; n < 500; n++) decoCache.delete(it.next().value); }
    return l;
  }
  function vn(x, y) { // ruido suave (igual que el del suelo)
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const a = GR.hash(xi, yi), b = GR.hash(xi + 1, yi), c = GR.hash(xi, yi + 1), d = GR.hash(xi + 1, yi + 1);
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  // el suelo hornea las sombras del decorado de su bloque
  GR.decoEnBloque = function (cu, cv2) {
    const u0 = cu * 128, v0 = cv2 * 128, out = [];
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const u of [u0 - 30, u0 + 158]) for (const v of [v0 - 20, v0 + 148]) { const X = (v + u / 2) / S, Y = (v - u / 2) / S; x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); }
    for (let gx = Math.floor(x0 / DC); gx <= Math.floor(x1 / DC); gx++) for (let gy = Math.floor(y0 / DC); gy <= Math.floor(y1 / DC); gy++) for (const o of decoCelda(gx, gy)) out.push(o);
    return out;
  };
  function decoSprite(o) {
    const l = deco[o.k]; if (!l) return null;
    return l[o.v % l.length];
  }

  // ---------- partida ----------
  // la casa donde empieza todo: un domicilio de Puerto Montt cerca de la plaza
  function casaInicial() {
    let mejor = null, md = 1e9;
    for (const d of doms.cerca(300, -400, 900)) { if (d.ciudad !== 0 || d.calle.e.c !== 'residential') continue; const dd = Math.hypot(d.x - 300, d.y + 400); if (dd < md) { md = dd; mejor = d; } }
    return mejor || doms[0];
  }
  function nuevaPartida(cont) {
    partida = EMP.nuevaPartida((Math.random() * 1e9) | 0);
    const g = cont ? leerGuardado() : null;
    let lugar = casaInicial(), pos = null;
    if (g) {
      Object.assign(partida, { dinero: g.dinero, entregas: g.entregas, t: g.t, tReal: g.tReal || 0, vehiculo: g.vehiculo, maxTier: g.maxTier, flota: g.flota || {}, hitos: g.hitos || {}, meta: g.meta || null,
        multas: g.multas || 0, ganadoFlota: g.ganadoFlota || 0, historial: g.hist || [] });
      tractoCol = g.col || 'rojo'; pos = g.pos;
      if (EMP.veh(partida).tier < EMP.porId[EMP.INICIAL].tier) { partida.vehiculo = EMP.INICIAL; partida.maxTier = Math.max(partida.maxTier, EMP.porId[EMP.INICIAL].tier); } // ya no se empieza en bici
    }
    estacionar(lugar, pos);
    autos = []; parts = []; msgs = [];
    estado = 'manejo'; stT = 0; metaVista = !!partida.meta;
    if (!g) {
      msg('TU EMPRESA DE REPARTOS EMPIEZA HOY', 6, 'big', 'UNA MOTO, ' + C.fmt(partida.dinero) + ' DE AHORROS Y MUCHAS GANAS');
      msg(TACTIL ? 'TOCA PEDIDOS PARA VER ENCARGOS' : 'ESPACIO: VER PEDIDOS · E: TU EMPRESA', 6, 'small');
    } else msg('BIENVENIDO DE VUELTA', 2, 'small');
  }
  // pone el vehículo actual en la calle de un lugar (o en una posición guardada)
  function estacionar(lugar, pos) {
    let x, y, a;
    if (pos) { x = pos.x; y = pos.y; a = pos.a; }
    else {
      const c = lugar.calle;
      a = Math.atan2(c.ty, c.tx); if (!c.e.ow && GR.hash(c.e.id, 3) < 0.5) a += Math.PI;
      const lat = c.e.ow ? 0 : c.e.hw * 0.5;
      x = c.qx - Math.sin(a) * lat; y = c.qy + Math.cos(a) * lat; // a la derecha
    }
    cam = N.nuevoVehiculo(partida.vehiculo, x, y, a);
    cam.kmReal = 0;
    camPos = { x: cam.x, y: cam.y };
    gps = null; if (vista3) vista3.reiniciar();
  }
  function abrirBolsa() {
    ofertas = EMP.ofertas(partida, M, doms, cam.x, cam.y, 4);
    selOf = 0; estado = 'bolsa'; stT = 0; AU.blip();
  }
  const radioLlegada = () => { const t = EMP.veh(partida).tier; return t <= 1 ? 9 : t >= 5 ? 22 : 14; };
  function aceptar(of) {
    const enc = EMP.aceptar(partida, of);
    enc.litros0 = cam.combustible;
    if (enc.rem) { const cols = GR.REMOLQUES[enc.rem]; enc.col = Math.floor(Math.random() * cols.length); }
    AU.blip();
    estado = 'manejo';
    const nl = EMP.nombreLugar(enc.de, M);
    if (Math.hypot(cam.x - enc.pDe.x, cam.y - enc.pDe.y) < radioLlegada() + 6) retirar();
    else { msg('ACEPTASTE: ' + enc.n, 3, 'big', 'RETÍRALO EN ' + nl.tipo + ' · ' + (nl.calle || nl.ciudad)); calcularGPS(true); }
  }
  // al llegar al lugar de retiro: se carga (el tracto engancha el semirremolque) y el GPS apunta a la entrega
  function retirar() {
    const enc = partida.encargo;
    enc.fase = 'entrega';
    N.ponerRemolque(cam, true, enc.peso);
    AU.caja(); if (EMP.veh(partida).tier >= 3) AU.aire();
    const nl = EMP.nombreLugar(enc.a, M);
    msg('CARGA RETIRADA: ' + enc.n, 3.5, 'big', 'LLÉVALA A ' + nl.tipo + ' · ' + (nl.calle || nl.ciudad));
    calcularGPS(true);
  }
  // el punto al que hay que llegar ahora: {x, y, calle, lugar}
  function destino() {
    const e = partida && partida.encargo; if (!e) return null;
    const p = e.fase === 'retiro' ? e.pDe : e.pA, l = e.fase === 'retiro' ? e.de : e.a;
    return { x: p.x, y: p.y, calle: p.calle, lugar: l };
  }
  const esDestino = l => { const d = destino(); return !!d && d.lugar === l; };
  function calcularGPS(forzar) {
    const d = destino();
    if (!d) { gps = null; return; }
    // desde el frente del vehículo, en el sentido en que va, por las calles que puede usar
    const r = M.rutaA(cam.x + Math.cos(cam.a) * 3, cam.y + Math.sin(cam.a) * 3, cam.a, d, EMP.opts(EMP.veh(partida)));
    if (r) { gps = r; gpsSt = { i: 0 }; }
    else if (forzar) gps = null;
  }
  // color de la empresa (el que se elige en la pausa)
  const COLORES = { rojo: '#d42a2a', blanco: '#eceef2', azul: '#2a58c0', verde: '#2a8a4a' };
  const colorEmpresa = () => COLORES[tractoCol] || COLORES.rojo;
  // ---------- ayudas de giro ----------
  // posición exacta del camión a lo largo de la ruta del GPS [m]
  let gpsS = 0;
  function seguirRuta() {
    if (!gps) { gpsS = 0; return; }
    M.seguir(gps, cam.x, cam.y, gpsSt);
    const i = Math.min(gpsSt.i, gps.pts.length - 2), [ax, ay] = gps.pts[i], [bx, by] = gps.pts[i + 1], L = (gps.cum[i + 1] - gps.cum[i]) || 1;
    gpsS = gps.cum[i] + Math.max(0, Math.min(L, ((cam.x - ax) * (bx - ax) + (cam.y - ay) * (by - ay)) / L));
  }
  function puntoRuta(s) {
    const c = gps.cum; s = Math.max(0, Math.min(gps.len, s));
    let lo = 0, hi = c.length - 2; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (c[m] <= s) lo = m; else hi = m - 1; }
    const [ax, ay] = gps.pts[lo], [bx, by] = gps.pts[lo + 1], t = (s - c[lo]) / ((c[lo + 1] - c[lo]) || 1);
    return [ax + (bx - ax) * t, ay + (by - ay) * t];
  }
  // próximo giro o cambio de calle: {g, dist}; g es null cuando ya solo queda llegar al destino
  function proximoGiro() {
    if (!gps || !partida || !partida.encargo) return null;
    const g = gps.indic.find(t => t.s > gpsS + 1);
    if (g) return { g, dist: g.s - gpsS };
    return { g: null, dist: gps.len - gpsS };
  }
  // flecha en el piso: de 18 m antes del giro hasta 12 m después, por la pista de la derecha
  function flechaGiro() {
    const p = proximoGiro();
    if (!p || !p.g || p.dist > 220 || p.g.giro === 'AUTOPISTA') return null;
    const s = p.g.s, pts = [];
    for (const ds of [-18, -9, 0, 6, 12]) {
      const [x, y] = puntoRuta(s + ds), [x2, y2] = puntoRuta(s + ds + 1), L = Math.hypot(x2 - x, y2 - y) || 1;
      const q = M.enCalzada(x, y), off = q && !q.e.ow ? Math.min(2, q.e.hw * 0.45) : 0;
      pts.push([x - (y2 - y) / L * off, y + (x2 - x) / L * off]);
    }
    return { pts, dist: p.dist };
  }
  // dibuja la flecha con cualquier proyección (pr devuelve [x, y] en pantalla o null); ancho en píxeles
  function dibujarFlecha(fl, pr, ancho) {
    const q = fl.pts.map(([x, y]) => pr(x, y)); if (q.some(v => !v)) return;
    const col = fl.dist < 50 && (frame >> 3) & 1 ? '#ffffff' : '#f9d830';
    const linea = () => { ctx.beginPath(); q.slice(0, 4).forEach((v, i) => i ? ctx.lineTo(v[0], v[1]) : ctx.moveTo(v[0], v[1])); ctx.stroke(); };
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(16,16,20,0.6)'; ctx.lineWidth = ancho + 2; linea();
    ctx.strokeStyle = col; ctx.lineWidth = ancho; linea();
    // punta: un triángulo al final del último tramo
    const a = fl.pts[3], b = fl.pts[4], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
    const tri = [[b[0] + ux * 1.5, b[1] + uy * 1.5], [a[0] - uy * 2.2, a[1] + ux * 2.2], [a[0] + uy * 2.2, a[1] - ux * 2.2]].map(([x, y]) => pr(x, y));
    ctx.lineCap = 'butt';
    if (tri.some(v => !v)) return;
    ctx.fillStyle = col; ctx.strokeStyle = 'rgba(16,16,20,0.6)'; ctx.lineWidth = 1;
    ctx.beginPath(); tri.forEach((v, i) => i ? ctx.lineTo(v[0], v[1]) : ctx.moveTo(v[0], v[1])); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  // cartel grande arriba al centro: flecha, distancia y calle del próximo giro
  function ayudaGiro() {
    const p = proximoGiro(); if (!p) return;
    let linea1, linea2, col = '#50e0ff';
    if (p.g && p.dist < 320) {
      const g = p.g, dd = Math.max(0, Math.round(p.dist / 10) * 10);
      linea1 = (g.giro === 'AUTOPISTA' ? '↑' : FLECHA[g.giro] || '↑') + ' ' + (dd < 15 ? 'AHORA' : dd + ' M');
      // la flecha ya dice hacia dónde: abajo va el nombre de la calle (abreviado), o el sentido si no tiene nombre
      const calle = (g.nombre || '').toUpperCase().replace(/^AVENIDA /, 'AV. ').replace(/^PASAJE /, 'PJE. ');
      linea2 = g.giro === 'AUTOPISTA' ? 'ENTRA A LA ' + (calle || 'AUTOPISTA') : calle || (g.giro === 'DERECHA' ? 'A LA DERECHA' : 'A LA IZQUIERDA');
      if (p.dist < 60) col = (frame >> 3) & 1 ? '#ffffff' : '#f9d830';
    } else if (!p.g && p.dist < 300) {
      linea1 = '↓ ' + Math.max(0, Math.round(p.dist / 10) * 10) + ' M'; linea2 = 'LLEGANDO AL DESTINO'; col = '#7cff4f';
    } else return;
    linea2 = linea2.slice(0, 24); // que quepa entre el panel de la izquierda y el minimapa
    const w = Math.max(GR.textW(linea1, 2), GR.textW(linea2)) + 14, x = Math.round(W / 2 - w / 2) + 20;
    panel(x, 4, w, 30, 0.78);
    T(linea1, x + w / 2, 8, { color: col, align: 'center', scale: 2, outline: '#000' });
    T(linea2, x + w / 2, 24, { color: '#d1f7ff', align: 'center' });
  }
  function msg(text, dur, style, sub) { msgs.push({ text, dur, t: 0, style: style || 'big', sub }); if (msgs.length > 3) msgs.shift(); }

  // ---------- tráfico de decorado ----------
  const TIPOS = ['sedan', 'sedan', 'sedan', 'sedan', 'furgon', 'camion', 'bus'];
  const LARGO = { sedan: 4.6, furgon: 5.3, camion: 8.6, bus: 11.2 };
  let idAuto = 0;
  function sumarAutos(dt) {
    const max = TACTIL ? 18 : 26;
    // quitar los lejanos
    for (let i = autos.length - 1; i >= 0; i--) {
      const a = autos[i], d = Math.hypot(a.x - cam.x, a.y - cam.y);
      // tráfico de decorado: un auto trabado mucho rato se retira (fuera de la vista, antes)
      // fuera de la pantalla se retira pronto; a la vista espera más (un taco breve se ve natural)
      const trabado = Math.max(a.espera || 0, a.trabado || 0) > (d > 60 ? 4 : 12) || (a.tPegado || 0) > 1.2;
      if (trabado && !a.saliendo) a.saliendo = 1; // se desvanece en vez de atravesar a otro
      if (a.saliendo) a.saliendo -= dt / 0.8;
      if (a.muerto || d > 330 || (a.saliendo != null && a.saliendo <= 0)) autos.splice(i, 1);
    }
    if (autos.length >= max) return;
    for (let intento = 0; intento < 3 && autos.length < max; intento++) {
      const ang = Math.random() * Math.PI * 2, dist = rnd(110, 280);
      const x = cam.x + Math.cos(ang) * dist, y = cam.y + Math.sin(ang) * dist;
      const q = M.cercano(x, y, 40, null, e => e.c !== 'living_street' && e.len > 20);
      if (!q) continue;
      const e = q.e;
      if (e.c === 'residential' && Math.random() < 0.7) continue;
      const tipo = e.c === 'motorway' && Math.random() < 0.35 ? (Math.random() < 0.5 ? 'camion' : 'bus') : TIPOS[Math.floor(Math.random() * TIPOS.length)];
      const dir = e.ow ? 1 : (Math.random() < 0.5 ? 1 : -1);
      const temple = Math.random();
      const a = { id: ++idAuto, e, dir, s: q.s, v: e.vmax * 0.7, vmaxBase: 26, tipo, largo: LARGO[tipo], ancho: 2, col: Math.floor(Math.random() * autoSpr[tipo].length), temple, carril: 1 };
      a.vmax = Math.min(a.vmaxBase, e.vmax * (0.8 + 0.2 * temple));
      if (e.ow && e.hw > 4.2) a.carril = (tipo === 'camion' || tipo === 'bus' || Math.random() < 0.6) ? 1 : -1;
      N.ubicarAuto(a);
      // que no aparezca encima de otro
      if (autos.some(b => Math.hypot(b.x - a.x, b.y - a.y) < 12) || Math.hypot(a.x - cam.x, a.y - cam.y) < 60) continue;
      autos.push(a);
    }
  }
  const obstAutos = [];
  function pasoAutos(dt) {
    // el camión es un obstáculo para el tráfico (tracto y tres puntos del remolque)
    const cs = N.circulos(cam, []);
    const obs = autos.filter(a => !a.saliendo);
    for (const [x, y, r] of cs) obs.push({ x, y, r, largo: 3, ancho: 2.8, fijo: true });
    const rr = Math.random;
    for (const a of autos) N.pasoAuto(M, a, dt, obs, rr);
  }

  // ---------- actualización ----------
  const DT = N.DT; let acc = 0;
  let ultGolpe = 0, ultAtras = 0, frenoAire = 0, buscarT = 0, semPrev = null, semAdelante = null, avisoCalle = null;
  function actualizar(dt) {
    stT += dt; frame++;
    if (M) M.semT += dt; // los semáforos andan en tiempo real
    if (P('mudo')) { AU.toggleMute(); RADIO.silenciar(AU.muted); msg(AU.muted ? 'SONIDO APAGADO' : 'SONIDO ENCENDIDO', 1.5, 'small'); }
    if (P('radio') && estado !== 'titulo' && estado !== 'cargando') { RADIO.siguiente(); radioMsgT = stT; }
    if (P('radioAtras') && estado !== 'titulo') { RADIO.anterior(); radioMsgT = stT; }
    if (estado === 'titulo') actTitulo(dt);
    else if (estado === 'manejo') actManejo(dt);
    if (estado !== 'manejo' && AU.entorno) { AU.entorno(null); AU.others([]); }
    else if (estado === 'bolsa') actBolsa();
    else if (estado === 'entrega') { if (P('accion') || P('up') || P('right')) { estado = 'manejo'; msg(TACTIL ? 'PEDIDOS: VER MÁS ENCARGOS' : 'ESPACIO: VER MÁS PEDIDOS', 2.5, 'small'); } }
    else if (estado === 'empresa') actEmpresa();
    else if (estado === 'meta') { if (P('accion') || P('pausa')) estado = 'manejo'; }
    else if (estado === 'mapa') { if (P('mapa') || P('pausa') || P('accion')) estado = 'manejo'; if (P('up')) mapaZoom = Math.min(2, mapaZoom + 1); if (P('down')) mapaZoom = Math.max(0, mapaZoom - 1); }
    else if (estado === 'pausa') actPausa();
    for (const m of msgs) m.t += dt;
    msgs = msgs.filter(m => m.t < m.dur);
    for (const q of parts) { q.life += dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; }
    parts = parts.filter(q => q.life < q.max);
    pressed.clear();
  }
  function actTitulo(dt) {
    camPos.x += dt * 4; camPos.y -= dt * 2;
    if (P('accion') || P('up')) { despertarAudio(); nuevaPartida(!!leerGuardado()); }
    if (P('down') && leerGuardado()) { try { localStorage.removeItem('fletes'); } catch (e) { /* nada */ } nuevaPartida(false); }
  }
  function actBolsa() {
    if (P('up')) { selOf = (selOf + ofertas.length) % (ofertas.length + 1); AU.move(); }
    if (P('down')) { selOf = (selOf + 1) % (ofertas.length + 1); AU.move(); }
    if (P('accion') || P('right')) {
      if (selOf < ofertas.length && !partida.encargo) aceptar(ofertas[selOf]);
      else { estado = 'manejo'; }
    }
    if (P('pausa') || P('left')) estado = 'manejo';
  }
  function actPausa() {
    const ops = 3;
    if (P('up')) pausaSel = (pausaSel + ops - 1) % ops;
    if (P('down')) pausaSel = (pausaSel + 1) % ops;
    if (P('pausa')) estado = 'manejo';
    if (P('accion') || P('right')) {
      if (pausaSel === 0) estado = 'manejo';
      else if (pausaSel === 1) { const cols = Object.keys(COLORES); tractoCol = cols[(cols.indexOf(tractoCol) + 1) % cols.length]; }
      else if (pausaSel === 2) { estado = 'titulo'; guardar(); RADIO.apagar(); }
    }
  }
  function actManejo(dt) {
    if (P('pausa')) { estado = 'pausa'; pausaSel = 0; return; }
    if (P('mapa')) { estado = 'mapa'; return; }
    if (P('empresa')) { estado = 'empresa'; empSel = EMP.veh(partida).tier; empSub = null; AU.blip(); return; }
    if (P('bocina')) AU.bocinaDe(cam.tipo);
    if (P('camara')) {
      vista = vista === 'iso' ? '3p' : 'iso'; if (vista3) vista3.reiniciar();
      try { localStorage.setItem('fletesVista', vista); } catch (e) { /* sin almacenamiento */ }
      msg(vista === '3p' ? 'VISTA DESDE ATRÁS' : 'VISTA ISOMÉTRICA', 1.5, 'small');
    }
    // reloj del juego y clima; la flota trabaja mientras tanto
    partida.t += dt * C.ESCALA; partida.tReal += dt;
    EMP.avanzar(partida, dt * C.ESCALA);
    if ((frame & 31) === 0) for (const h of EMP.revisarHitos(partida)) {
      if (h.id === 'meta') { estado = 'meta'; AU.jingle('win'); guardar(); guardarRecord(); }
      else { msg('¡' + h.t + '!', 4, 'big', 'VALOR DE LA EMPRESA ' + C.fmt(EMP.valor(partida))); AU.jingle('win'); guardar(); }
    }
    lluviaT -= dt;
    if (lluviaT <= 0) { lluviaT = rnd(60, 180); lluvia = Math.random() < 0.35 ? 1 : 0; AU.rain(lluvia > 0); truenoT = rnd(15, 50); }
    // tormenta: de vez en cuando un relámpago, y el trueno llega después (más tarde si cae lejos)
    if (lluvia) { truenoT -= dt; if (truenoT <= 0) { truenoT = rnd(30, 90); const lejos = Math.random() * 2.5; relampago = lejos < 1 ? 1 : 0.5; AU.thunder(lejos); } }
    relampago = Math.max(0, relampago - dt * 2.5);
    // física a 120 Hz
    acc += dt;
    while (acc >= DT) {
      acc -= DT;
      const obst = [];
      for (const a of autos) if (!a.saliendo && Math.abs(a.x - cam.x) < 30 && Math.abs(a.y - cam.y) < 30) for (const [x, y] of N.cuerpo(a.x, a.y, a.ang, a.largo)) obst.push({ x, y, r: 1.05, a });
      // árboles, postes y casas generadas también chocan
      const gx = Math.floor(cam.x / DC), gy = Math.floor(cam.y / DC);
      for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) for (const o of decoCelda(gx + ox, gy + oy)) if (Math.abs(o.x - cam.x) < 25 && Math.abs(o.y - cam.y) < 25) if (!o.roto) obst.push({ x: o.x, y: o.y, r: o.casa ? o.r * 0.8 : o.r, fragil: !o.casa, deco: o });
      const golpe = N.paso(cam, keys, DT, M, obst);
      // postes y árboles quebrados por el camión
      for (const o of obst) if (o.roto && o.deco && !o.deco.roto) {
        o.deco.roto = true; AU.thud(20 + o.vRoto * 8);
        if (o.vRoto > 3 && partida.encargo) { const d = C.golpe(partida, o.vRoto * 0.5); if (d > 0.5) msg((o.deco.k === 'poste' ? 'DERRIBASTE UN POSTE' : 'BOTASTE UN ÁRBOL') + ' · CARGA ' + Math.round(partida.encargo.dano) + '%', 2, 'small'); }
      }
      if (golpe > 0.6 && stT - ultGolpe > 0.5) {
        ultGolpe = stT;
        const d = partida.encargo && partida.encargo.fase === 'entrega' ? C.golpe(partida, golpe) : 0;
        AU.thud(golpe * 12); if (golpe > 3) AU.crash(golpe * 10);
        if (d > 0.5) msg('CARGA DAÑADA ' + Math.round(partida.encargo.dano) + '%', 2, 'small');
        for (const o of obst) if (o.tocado && o.a) o.a.v = 0;
      }
      pasoAutos(DT);
    }
    seguirRuta();
    // semáforo de adelante (para el indicador) y multa por cruzar con rojo
    {
      const fx = cam.x + Math.cos(cam.a) * N.ficha(cam).frente, fy = cam.y + Math.sin(cam.a) * N.ficha(cam).frente;
      const prox = SEM.proximo(M.sem, fx, fy, cam.a, 90);
      // cruzó la línea: en el cuadro anterior estaba antes y ahora está después
      if (semPrev) {
        const a = semPrev.a, d = SEM.distancia(a, fx, fy), lat = Math.abs(-(fx - a.x) * a.ty + (fy - a.y) * a.tx);
        if (semPrev.dist > 0 && d <= 0 && d > -8 && lat < a.hw + 2.5) {
          const est = SEM.estado(a.cruce, a.fase, M.semT);
          if (est === 'rojo' && Math.abs(cam.v) > 1.5) { partida.dinero -= SEM.MULTA; partida.multas = (partida.multas || 0) + 1; AU.error(); msg('PASASTE CON ROJO · MULTA ' + C.fmt(SEM.MULTA), 3, 'big', 'RESPETA LOS SEMÁFOROS'); }
        }
      }
      semPrev = prox; semAdelante = prox;
    }
    // sonidos de cabina
    const vel = Math.abs(cam.v);
    { const mo = N.ficha(cam).motor; AU.motor = mo; AU.car(!!mo, cam.rpm, cam.gas, 0, cam.fuera && vel > 1); }
    sonidoEntorno(dt, vel);
    AU.motorVol = RADIO.estado === 'sonando' && RADIO.actual() && !RADIO.actual().interna ? 0.55 : 1;
    if (cam.freno && vel > 4 && EMP.veh(partida).tier >= 5) frenoAire = 1; else if (frenoAire && vel < 0.5) { frenoAire = 0; AU.aire(); }
    if (cam.atras && vel > 0.2 && stT - ultAtras > 0.9) { ultAtras = stT; AU.retroceso(); }
    // humo del escape al acelerar
    if (cam.gas && N.ficha(cam).motor && frame % (vel < 5 ? 3 : 6) === 0) {
      const ca = Math.cos(cam.a), sa = Math.sin(cam.a);
      const F = N.ficha(cam), ex = F === N.CAMION ? 2.4 : -F.cola, ez = F === N.CAMION ? 4.2 : 0.5;
      parts.push({ x: cam.x + ca * ex - sa * 1, y: cam.y + sa * ex + ca * 1, z: ez, vx: rnd(-0.5, 0.5) - ca * vel * 0.3, vy: rnd(-0.5, 0.5) - sa * vel * 0.3, vz: rnd(0.8, 1.6), life: 0, max: rnd(0.6, 1.1) });
    }
    // tráfico
    sumarAutos(dt);
    // GPS: volver a calcular si el camión se aparta de la ruta
    gpsT -= dt;
    if (partida.encargo && gpsT <= 0) {
      gpsT = 0.4;
      if (!gps) calcularGPS();
      else {
        let bd = 1e9, bi = gpsSt.i;
        for (let k = Math.max(0, gpsSt.i - 3); k < Math.min(gps.pts.length, gpsSt.i + 40); k++) { const d = Math.hypot(gps.pts[k][0] - cam.x, gps.pts[k][1] - cam.y); if (d < bd) { bd = d; bi = k; } }
        // distancia a la polilínea (no solo a los vértices)
        let dl = 1e9;
        for (let k = Math.max(0, bi - 2); k < Math.min(gps.pts.length - 1, bi + 2); k++) {
          const [ax, ay] = gps.pts[k], [bx, by] = gps.pts[k + 1], dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1;
          let t = ((cam.x - ax) * dx + (cam.y - ay) * dy) / L2; t = Math.max(0, Math.min(1, t)); dl = Math.min(dl, Math.hypot(cam.x - ax - dx * t, cam.y - ay - dy * t));
        }
        gpsSt.i = bi;
        if (dl > 22) calcularGPS();
      }
    }
    // llegar al lugar de retiro o de entrega
    const d = destino();
    if (d && Math.abs(cam.v) < (EMP.veh(partida).tier <= 1 ? 1.2 : 0.6)) {
      const r = radioLlegada(), F = N.ficha(cam), mx2 = cam.x + Math.cos(cam.a) * F.frente / 2, my2 = cam.y + Math.sin(cam.a) * F.frente / 2;
      if (Math.hypot(cam.x - d.x, cam.y - d.y) < r || Math.hypot(mx2 - d.x, my2 - d.y) < r) { if (partida.encargo.fase === 'retiro') retirar(); else entregar(d.lugar); }
    }
    // avisos de calles: la bici no entra a la autopista; los camiones grandes, solo por vías anchas
    { const q = M.enCalzada(cam.x, cam.y), veh = EMP.veh(partida); avisoCalle = q && q.m < 0 && veh.evitar && veh.evitar(q.e) ? (veh.id === 'bici' ? 'LAS BICICLETAS NO PUEDEN IR POR LA AUTOPISTA' : 'CALLE NO APTA PARA ESTE CAMIÓN') : null; }
    if (P('accion')) {
      if (partida.encargo) msg('LLEVAS ' + partida.encargo.n + ' · SIGUE LA FLECHA Y EL MINIMAPA', 2, 'small');
      else if (Math.abs(cam.v) < 1.2) abrirBolsa();
      else msg('DETENTE PARA VER LOS PEDIDOS', 1.5, 'small');
    }
    // cámara: un poco adelante en la dirección de avance
    const mx = cam.remolque ? cam.x * 0.7 + cam.rx * 0.3 : cam.x, my = cam.remolque ? cam.y * 0.7 + cam.ry * 0.3 : cam.y;
    const ade = Math.max(-6, Math.min(cam.v * 1.1, 26));
    const tx = mx + Math.cos(cam.a) * ade, ty = my + Math.sin(cam.a) * ade;
    camPos.x += (tx - camPos.x) * Math.min(1, dt * 3); camPos.y += (ty - camPos.y) * Math.min(1, dt * 3);
  }
  // ---------- sonido del entorno y del tráfico ----------
  let aguaT = 0, aguaCerca = false;
  function sonidoEntorno(dt, vel) {
    if (!AU.ctx) return;
    if ((aguaT -= dt) <= 0) { aguaT = 1; aguaCerca = false; for (let k = 0; k < 8 && !aguaCerca; k++) { const a = k / 8 * Math.PI * 2; if (M.agua(cam.x + Math.cos(a) * 140, cam.y + Math.sin(a) * 140)) aguaCerca = true; } }
    const ter = M.terreno(cam.x, cam.y), expuesto = cam.tipo === 'bici' || cam.tipo === 'moto';
    AU.entorno({ dt, v: vel, expuesto, cabina: !expuesto, lluvia: lluvia > 0, fuera: !!cam.fuera, dia: 1 - noche() / 0.7,
      urbano: ter === MU.TER.URBANO || ter === MU.TER.INDUSTRIA, agua: aguaCerca, bici: cam.tipo === 'bici' ? { pedal: cam.gas > 0 } : null });
    // los 4 vehículos más cercanos se oyen: volumen por distancia, a qué lado están y efecto Doppler
    const ca = Math.cos(cam.a), sa = Math.sin(cam.a), rx = vista === '3p' ? -sa : Math.SQRT1_2, ry = vista === '3p' ? ca : -Math.SQRT1_2;
    const cerca = [];
    for (const a of autos) { if (a.saliendo) continue; const d = Math.hypot(a.x - cam.x, a.y - cam.y); if (d < 75) cerca.push([d, a]); }
    cerca.sort((p, q) => p[0] - q[0]);
    AU.others(cerca.slice(0, 4).map(([d, a]) => {
      const dPrev = a._dSon != null ? a._dSon : d; a._dSon = d;
      const acerca = Math.max(-30, Math.min(30, (dPrev - d) / Math.max(dt, 1e-3)));
      const grande = a.tipo === 'camion' || a.tipo === 'bus';
      return { car: a, rpm: Math.min(1, 0.15 + a.v / 22), vol: 0.05 * Math.pow(1 - d / 75, 2) * (grande ? 1.4 : 1), grave: grande,
        pan: Math.max(-1, Math.min(1, ((a.x - cam.x) * rx + (a.y - cam.y) * ry) / Math.max(6, d))), dop: 1 + acerca / 340 };
    }));
  }
  function entregar(d) {
    const litros = cam.combustible - (partida.encargo.litros0 || 0);
    const enc = partida.encargo;
    resumen = Object.assign(EMP.entregar(partida, litros), { dep: d, rem: enc.rem });
    N.ponerRemolque(cam, false);
    gps = null;
    AU.jingle('win'); AU.cobrar(); if (EMP.veh(partida).tier >= 5) AU.aire();
    estado = 'entrega'; stT = 0;
    guardar();
  }

  // ---------- dibujo ----------
  const proj = (x, y, z) => [Math.round((x - y) * S - camU + W / 2), Math.round((x + y) / 2 * S - (z || 0) * S * 1.15 - camV + H / 2)];
  let camU = 0, camV = 0;
  const inView = (X, Y, m) => X > -m && X < W + m && Y > -m && Y < H + m * 1.6;
  function dibujarMundo() {
    camU = Math.round((camPos.x - camPos.y) * S); camV = Math.round((camPos.x + camPos.y) / 2 * S);
    suelo.draw(ctx, camU, camV, W, H);
    suelo.precargar(camU + (cam ? Math.cos(cam.a) * 120 : 0), camV, W, H, 2);
    suelo.podar(camU, camV);
    // límites del mundo visible, en metros
    const xs = [], ys = [];
    for (const [u, v] of [[camU - W / 2 - 60, camV - H / 2 - 40], [camU + W / 2 + 60, camV - H / 2 - 40], [camU - W / 2 - 60, camV + H / 2 + 120], [camU + W / 2 + 60, camV + H / 2 + 120]]) { xs.push((v + u / 2) / S); ys.push((v - u / 2) / S); }
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    // patios de los depósitos (punteados) y el lugar donde hay que retirar o entregar (parpadea)
    const dest = destino();
    const anillo = (x, y, r, esDest) => { ctx.fillStyle = esDest ? ((frame >> 4) & 1 ? '#f9f871' : '#ff9a20') : '#e8e0c0'; for (let k = 0; k < 32; k++) { if ((k & 1) && !esDest) continue; const a = k / 32 * Math.PI * 2, [X, Y] = proj(x + Math.cos(a) * r, y + Math.sin(a) * r); ctx.fillRect(X, Y, 2, 1); } };
    for (const d of M.depositos) if (d.x > x0 - 20 && d.x < x1 + 20 && d.y > y0 - 20 && d.y < y1 + 20) anillo(d.x, d.y, 9, false);
    if (dest && estado !== 'titulo') anillo(dest.x, dest.y, radioLlegada() * 0.7, true);
    // flecha del próximo giro pintada en el piso (la ruta completa va solo en el minimapa)
    const fl = estado !== 'titulo' && flechaGiro();
    if (fl) dibujarFlecha(fl, (x, y) => proj(x, y), 3);
    // sombras de vehículos
    ctx.globalAlpha = 0.32;
    for (const a of autos) { const [X, Y] = proj(a.x, a.y); if (!inView(X, Y, 40)) continue; ctx.fillStyle = '#000'; ctx.fillRect(X - 6, Y - 1, 12, 4); }
    if (cam && estado !== 'titulo') {
      if (cam.tipo === 'tracto') {
        const [X, Y] = proj(cam.x, cam.y), s1 = camSpr.sombra[GR.ang(cam.a)]; ctx.drawImage(s1.cv, X - s1.ox + 2, Y - s1.oy + 2);
        if (cam.remolque) { const [hx, hy] = pivote(), [X2, Y2] = proj(hx, hy), s2 = camSpr.remSombra[GR.ang(cam.a2)]; ctx.drawImage(s2.cv, X2 - s2.ox + 2, Y2 - s2.oy + 2); }
      } else { // sombra: el contorno del vehículo en el suelo
        const F = N.ficha(cam), ca = Math.cos(cam.a), sa = Math.sin(cam.a), w = F.ancho / 2;
        const pts = [[-F.cola, -w], [F.frente, -w], [F.frente, w], [-F.cola, w]].map(([lx, ly]) => proj(cam.x + ca * lx - sa * ly + 0.5, cam.y + sa * lx + ca * ly + 0.4));
        ctx.fillStyle = '#000'; ctx.beginPath(); pts.forEach(([X, Y], i) => i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y)); ctx.closePath(); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    // lista ordenada por profundidad
    const list = [];
    for (let gx = Math.floor(x0 / DC); gx <= Math.floor(x1 / DC); gx++) for (let gy = Math.floor(y0 / DC); gy <= Math.floor(y1 / DC); gy++)
      for (const o of decoCelda(gx, gy)) { const [X, Y] = proj(o.x, o.y); if (inView(X, Y, 50)) list.push({ d: o.x + o.y, k: 'deco', o, X, Y }); }
    const vistos = new Set();
    for (let gx = Math.floor(x0 / 32); gx <= Math.floor(x1 / 32); gx++) for (let gy = Math.floor(y0 / 32); gy <= Math.floor(y1 / 32); gy++) {
      const l = M.edifEn(gx * 32 + 1, gy * 32 + 1); if (!l) continue;
      for (const i of l) { if (vistos.has(i)) continue; vistos.add(i); const b = M.edif[i]; if (b.x1 < x0 || b.x0 > x1 || b.y1 < y0 || b.y0 > y1) continue; list.push({ d: b.cx + b.cy, k: 'edif', o: b, i }); }
    }
    for (const a of autos) { const [X, Y] = proj(a.x, a.y); if (inView(X, Y, 50)) list.push({ d: a.x + a.y, k: 'auto', o: a, X, Y }); }
    for (const d of M.depositos) { const [X, Y] = proj(d.x, d.y); if (inView(X, Y, 40)) list.push({ d: d.x + d.y + 6, k: 'letrero', o: d, X, Y }); }
    if (dest && dest.lugar.cat === 'domicilio') { const [X, Y] = proj(dest.lugar.x, dest.lugar.y); if (inView(X, Y, 40)) list.push({ d: dest.lugar.x + dest.lugar.y + 3, k: 'letrero', o: dest.lugar, X, Y }); }
    for (const a of M.sem.accesos) { const [px, py] = a.poste; if (px < x0 || px > x1 || py < y0 || py > y1) continue; const [X, Y] = proj(px, py); if (inView(X, Y, 30)) list.push({ d: px + py, k: 'sem', o: a, X, Y }); }
    let pd = 0, PX = 0, PY = 0;
    if (cam && estado !== 'titulo') {
      // tracto y remolque van juntos, con la profundidad del pivote
      const [X, Y] = proj(cam.x, cam.y), [hx, hy] = pivote();
      list.push({ d: hx + hy, k: 'camion', X, Y });
      pd = cam.x + cam.y; PX = X; PY = Y - 12;
      // un auto se dibuja delante o detrás del camión según el punto del camión que le queda más cerca
      const C = N.ficha(cam), ca = Math.cos(cam.a), sa = Math.sin(cam.a), cb = Math.cos(cam.a2), sb = Math.sin(cam.a2);
      const tramos = [[cam.x - ca * C.cola, cam.y - sa * C.cola, cam.x + ca * C.frente, cam.y + sa * C.frente]];
      if (cam.remolque) tramos.push([cam.rx - cb * C.remCola, cam.ry - sb * C.remCola, hx + cb * C.remFrente, hy + sb * C.remFrente]);
      for (const e of list) {
        if (e.k !== 'auto') continue;
        const o = e.o; if (Math.abs(o.x - cam.x) > 30 || Math.abs(o.y - cam.y) > 30) continue;
        let bd = 1e9, bq = 0;
        for (const [ax, ay, bx, by] of tramos) {
          const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1; let t = ((o.x - ax) * dx + (o.y - ay) * dy) / L2; t = Math.max(0, Math.min(1, t));
          const qx = ax + dx * t, qy = ay + dy * t, d = Math.hypot(o.x - qx, o.y - qy); if (d < bd) { bd = d; bq = qx + qy; }
        }
        if (bd < 9) e.d = (o.x + o.y) > bq ? Math.max(e.d, hx + hy + 0.01) : Math.min(e.d, hx + hy - 0.01);
      }
    }
    list.sort((a, b) => a.d - b.d);
    // preparar los edificios que vienen (hacia donde va el camión), pocos por cuadro
    let nuevos = 0;
    if (cam && estado === 'manejo') {
      const ax = cam.x + Math.cos(cam.a) * 70, ay = cam.y + Math.sin(cam.a) * 70, l = M.edifEn(ax, ay);
      if (l) for (const i of l) { if (nuevos >= 2) break; if (!edifCache.has(i)) { hacerEdif(i); nuevos++; } }
    }
    const postes = [];
    for (const e of list) {
      const { X, Y, o } = e;
      if (e.k === 'deco') {
        if (o.roto) { ctx.fillStyle = o.k === 'poste' ? '#4a321c' : '#5a3a1c'; ctx.fillRect(X - 1, Y - 3, o.k === 'poste' ? 2 : 3, 3); continue; }
        const s = decoSprite(o); if (!s) continue;
        const x0s = X - s.ox, y0s = Y - s.oy;
        const tapa = e.d > pd && PX > x0s && PX < x0s + s.cv.width && PY > y0s && PY < y0s + s.cv.height && o.k !== 'poste';
        if (tapa) ctx.globalAlpha = 0.45;
        ctx.drawImage(s.cv, x0s, y0s); ctx.globalAlpha = 1;
        if (o.k === 'poste') postes.push(o);
      } else if (e.k === 'edif') {
        let s = edifCache.get(e.i);
        if (!s) { if (nuevos >= 4) continue; nuevos++; s = hacerEdif(e.i); }
        const [X0, Y0] = proj(0, 0);
        const x0s = X0 - s.ox, y0s = Y0 - s.oy;
        const tapa = e.d > pd && PX > x0s && PX < x0s + s.cv.width && PY > y0s && PY < y0s + s.cv.height;
        if (tapa) ctx.globalAlpha = 0.4;
        ctx.drawImage(s.cv, x0s, y0s); ctx.globalAlpha = 1;
      } else if (e.k === 'auto') {
        const l = autoSpr[o.tipo][o.col], s = l[GR.ang(o.ang)];
        if (o.saliendo) ctx.globalAlpha = Math.max(0, o.saliendo);
        ctx.drawImage(s.cv, X - s.ox, Y - s.oy);
        ctx.globalAlpha = 1;
        if (noche() > 0.3) { const fx = Math.cos(o.ang), fy = Math.sin(o.ang), [hx, hy] = proj(o.x + fx * o.largo / 2, o.y + fy * o.largo / 2, 0.7); ctx.fillStyle = '#fff8c0'; ctx.fillRect(hx - 1, hy, 2, 1); }
      } else if (e.k === 'letrero') dibujarLetrero(o, X, Y);
      else if (e.k === 'sem') dibujarSemaforo(o, X, Y);
      else if (e.k === 'camion') dibujarCamion(X, Y);
    }
    // cables entre postes de la misma calle
    ctx.strokeStyle = 'rgba(20,20,24,0.8)'; ctx.lineWidth = 1; ctx.beginPath();
    postes.sort((a, b) => a.eje - b.eje || a.s - b.s);
    for (let i = 1; i < postes.length; i++) { const a = postes[i - 1], b = postes[i]; if (a.eje !== b.eje || b.s - a.s > 31) continue; const [ax, ay] = proj(a.x, a.y, 9.6), [bx, by] = proj(b.x, b.y, 9.6); ctx.moveTo(ax, ay); ctx.quadraticCurveTo((ax + bx) / 2, (ay + by) / 2 + 3, bx, by); }
    ctx.stroke();
    // humo
    for (const q of parts) { const [X, Y] = proj(q.x, q.y, q.z), f = q.life / q.max, r = 2 + f * 4; ctx.fillStyle = 'rgba(60,60,64,' + (0.5 * (1 - f)).toFixed(2) + ')'; ctx.fillRect(X - r / 2 | 0, Y - r / 2 | 0, r | 0, r | 0); }
    efectos((x, y) => proj(x, y));
  }
  // noche y lluvia (en las dos vistas). aPantalla(x, y): punto del mundo en la pantalla, o null
  function efectos(aPantalla, sinNoche) { // la vista trasera oscurece sus propios colores (sinNoche)
    const n = noche();
    if (n > 0 && !sinNoche) {
      ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = `rgba(${Math.round(255 - n * 190)},${Math.round(255 - n * 175)},${Math.round(255 - n * 110)},1)`; ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'lighter';
      const foco = cam && estado !== 'titulo' && aPantalla(cam.x + Math.cos(cam.a) * 14, cam.y + Math.sin(cam.a) * 14);
      if (foco) { // focos del camión
        const [X, Y] = foco;
        const g = ctx.createRadialGradient(X, Y, 2, X, Y, 46); g.addColorStop(0, `rgba(255,240,180,${0.5 * n})`); g.addColorStop(1, 'rgba(255,240,180,0)');
        ctx.fillStyle = g; ctx.fillRect(X - 50, Y - 50, 100, 100);
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    if (lluvia && estado !== 'titulo') {
      ctx.fillStyle = 'rgba(30,40,70,0.18)'; ctx.fillRect(0, 0, W, H);
      if (relampago > 0) { ctx.fillStyle = `rgba(230,236,255,${(relampago * relampago * 0.55).toFixed(2)})`; ctx.fillRect(0, 0, W, H); }
      ctx.strokeStyle = 'rgba(180,200,255,0.5)'; ctx.lineWidth = 1; ctx.beginPath();
      for (let i = 0; i < 90; i++) { const sx = (GR.hash(i, 3) * W + frame * 3 + i * 7) % (W + 40) - 20, sy = (GR.hash(i, 9) * H + frame * 8 * (0.8 + GR.hash(i, 5) * 0.5)) % (H + 20) - 10; ctx.moveTo(sx | 0, sy | 0); ctx.lineTo((sx - 3) | 0, (sy + 7) | 0); }
      ctx.stroke();
    }
  }
  function hacerEdif(i) {
    const s = GR.edificio(M.edif[i], i); edifCache.set(i, s);
    if (edifCache.size > 900) { const it = edifCache.keys(); for (let n = 0; n < 200; n++) edifCache.delete(it.next().value); }
    return s;
  }
  // semáforo: poste con cabezal de tres luces; solo brilla la de la fase actual
  const LUZ = { rojo: ['#ff3020', '#4a1410'], amarillo: ['#ffc020', '#4a3a10'], verde: ['#40ff70', '#10401c'] };
  function dibujarSemaforo(a, X, Y) {
    const est = SEM.estado(a.cruce, a.fase, M.semT);
    ctx.fillStyle = '#2a2a30'; ctx.fillRect(X, Y - 14, 1, 14);
    // el cabezal mira a quien llega por su acceso: de frente se ven las luces; de lado o de espaldas, solo la caja
    const r = cam ? cam.a : 0, frente = a.tx * Math.cos(r) + a.ty * Math.sin(r);
    if (frente < 0.5) { ctx.fillStyle = '#101014'; if (frente > -0.5) ctx.fillRect(X - 1, Y - 25, 2, 12); else ctx.fillRect(X - 2, Y - 25, 5, 12); return; }
    ctx.fillStyle = '#101014'; ctx.fillRect(X - 2, Y - 25, 5, 12);
    ['rojo', 'amarillo', 'verde'].forEach((c, i) => { ctx.fillStyle = LUZ[c][est === c ? 0 : 1]; ctx.fillRect(X - 1, Y - 24 + i * 4, 3, 3); });
    if (est && noche() > 0.2) { const i = ['rojo', 'amarillo', 'verde'].indexOf(est); ctx.globalAlpha = 0.35; ctx.fillStyle = LUZ[est][0]; ctx.fillRect(X - 3, Y - 26 + i * 4, 7, 7); ctx.globalAlpha = 1; }
  }
  // quinta rueda del tracto: ahí se ancla el sprite del remolque
  function pivote() { const q = N.ficha(cam).quinta || 0; return [cam.x + Math.cos(cam.a) * q, cam.y + Math.sin(cam.a) * q]; }
  // sprites de los vehículos de la empresa, por tipo y color (se arman la primera vez que se usan)
  const vehSpr = new Map();
  function spriteVeh(tipo) { const k = tipo + ':' + tractoCol; let l = vehSpr.get(k); if (!l) { l = GR.buildVehiculo(tipo, colorEmpresa()); vehSpr.set(k, l); } return l; }
  function dibujarCamion(X, Y) {
    if (cam.tipo !== 'tracto') { const s = spriteVeh(cam.tipo)[GR.ang(cam.a)]; ctx.drawImage(s.cv, X - s.ox, Y - s.oy); if (cam.freno && Math.abs(cam.v) > 0.3 || cam.atras) luzFreno(); return; }
    const st = camSpr.tractos[tractoCol][GR.ang(cam.a)];
    const tracto = () => { ctx.drawImage(st.cv, X - st.ox, Y - st.oy); if (cam.freno && Math.abs(cam.v) > 0.3 || cam.atras) luzFreno(); };
    if (!cam.remolque) { tracto(); return; }
    const enc = partida.encargo, tipo = enc ? enc.rem : 'lona', col = enc ? enc.col : 0;
    const sr = camSpr.rem[tipo][col % camSpr.rem[tipo].length][GR.ang(cam.a2)];
    const [hx, hy] = pivote(), [HX, HY] = proj(hx, hy);
    const remolque = () => ctx.drawImage(sr.cv, HX - sr.ox, HY - sr.oy);
    // el que queda más cerca de la cámara (más al sur-este) se dibuja encima
    // el tracto va adelante del pivote: si mira hacia la cámara (+x+y), tapa al remolque
    if (Math.cos(cam.a) + Math.sin(cam.a) > 0) { remolque(); tracto(); } else { tracto(); remolque(); }
  }
  function luzFreno() {
    const F = N.ficha(cam), ca = Math.cos(cam.remolque ? cam.a2 : cam.a), sa = Math.sin(cam.remolque ? cam.a2 : cam.a);
    const bx = cam.remolque ? cam.rx - ca * 3 : cam.x - ca * F.cola, by = cam.remolque ? cam.ry - sa * 3 : cam.y - sa * F.cola, w = Math.min(1.1, F.ancho / 2 - 0.2);
    for (const lado of (w < 0.4 ? [0] : [-1, 1])) { const [X, Y] = proj(bx - sa * lado * w, by + ca * lado * w, Math.min(1.2, F.alto * 0.5)); ctx.fillStyle = cam.atras ? '#ffffff' : '#ff2020'; ctx.fillRect(X - 1, Y - 1, 2, 2); }
  }
  // hora del día → oscuridad 0..1 (amanece 7:00, oscurece 20:30)
  function noche() {
    if (!partida) return 0;
    const h = (partida.t / 3600) % 24;
    if (h >= 8 && h <= 19.5) return 0;
    if (h > 19.5 && h < 21) return (h - 19.5) / 1.5 * 0.7;
    if (h >= 6.5 && h < 8) return (8 - h) / 1.5 * 0.7;
    return 0.7;
  }
  const ICONO = { domicilio: '#f08ac8', puerto: '#3aa0e0', pesquera: '#f08080', combustible: '#e8c020', supermercado: '#40c060', ferreteria: '#e07030', muebles: '#a07050', repuestos: '#8080a0', feria: '#f0a040', hospital: '#f0f0f0', bodega: '#c0a070', industria: '#a0a0b0' };
  function dibujarLetrero(d, X, Y) {
    // poste con un cartel de color según el rubro; el destino lleva una flecha que salta
    ctx.fillStyle = '#505058'; ctx.fillRect(X, Y - 14, 1, 14);
    ctx.fillStyle = '#101014'; ctx.fillRect(X - 6, Y - 22, 13, 9);
    ctx.fillStyle = ICONO[d.cat] || '#fff'; ctx.fillRect(X - 5, Y - 21, 11, 7);
    GR.text(ctx, d.cat === 'domicilio' ? 'C' : d.cat[0].toUpperCase(), X - 2, Y - 21, { color: '#101014' });
    if (esDestino(d) && estado !== 'titulo') {
      const b = Math.round(Math.sin(stT * 5) * 3);
      GR.text(ctx, '↓', X - 2, Y - 34 + b, { color: '#f9f871', outline: '#000' });
    }
  }

  // ---------- HUD ----------
  function panel(x, y, w, h, a) { ctx.fillStyle = `rgba(8,10,24,${a || 0.72})`; ctx.fillRect(x, y, w, h); ctx.strokeStyle = 'rgba(5,217,232,0.45)'; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1); }
  const T = (s, x, y, o) => GR.text(ctx, s, x, y, o || {});
  // minimapa centrado en el camión. Se redibuja en un lienzo con margen y, entre redibujos, se desplaza
  // cada cuadro según cuánto avanzó el camión, así nunca queda desfasado.
  let miniCv = null, miniT = -9, miniC = null, miniGps = null;
  const MSC = 0.32, MMARGEN = 40;
  const isoMini = (dx, dy) => [(dx - dy) * MSC, (dx + dy) / 2 * MSC];
  function minimapa(x, y, w, h) {
    const W2 = w + 2 * MMARGEN, H2 = h + 2 * MMARGEN;
    if (!miniCv) miniCv = GR.mk(W2, H2);
    let [ou, ov] = miniC ? isoMini(cam.x - miniC.x, cam.y - miniC.y) : [1e9, 1e9];
    if (!miniC || Math.abs(ou) > MMARGEN - 4 || Math.abs(ov) > MMARGEN - 4 || stT - miniT > 1 || miniGps !== gps) {
      miniT = stT; miniC = { x: cam.x, y: cam.y }; miniGps = gps; ou = ov = 0;
      const c = miniCv.getContext('2d');
      c.fillStyle = '#1c2c1c'; c.fillRect(0, 0, W2, H2);
      const cx = miniC.x, cy = miniC.y;
      const map = (px, py) => { const [a, b] = isoMini(px - cx, py - cy); return [W2 / 2 + a, H2 / 2 + b]; };
      const R = 340;
      for (let gy = -R; gy < R; gy += 12) for (let gx = -R; gx < R; gx += 12) if (M.agua(cx + gx, cy + gy)) { const [u, v] = map(cx + gx, cy + gy); c.fillStyle = '#24508a'; c.fillRect(u | 0, v | 0, 6, 4); }
      const segs = M.segsRect(cx - R, cy - R, cx + R, cy + R);
      const capas = [['#5a5a62', 1, e => e.c === 'residential' || e.c === 'living_street' || e.c === 'unclassified'], ['#b8b8c0', 1.5, e => e.c === 'secondary' || e.c === 'tertiary'], ['#f0d070', 2, e => e.c === 'primary' || e.c === 'trunk' || e.c === 'link'], ['#f09030', 2.5, e => e.c === 'motorway']];
      for (const [col, lw, f] of capas) {
        c.strokeStyle = col; c.lineWidth = lw; c.beginPath();
        for (let i = 0; i < segs.length; i += 2) { const e = M.ejes[segs[i]]; if (!f(e)) continue; const j = segs[i + 1]; const [a1, b1] = map(e.pts[j][0], e.pts[j][1]), [a2, b2] = map(e.pts[j + 1][0], e.pts[j + 1][1]); c.moveTo(a1, b1); c.lineTo(a2, b2); }
        c.stroke();
      }
      if (gps) { c.strokeStyle = '#50e0ff'; c.lineWidth = 2; c.beginPath(); let n = 0; for (let k = Math.max(0, gpsSt.i - 2); k < gps.pts.length; k++) { const [u, v] = map(gps.pts[k][0], gps.pts[k][1]); n++ ? c.lineTo(u, v) : c.moveTo(u, v); if (Math.abs(u - W2 / 2) > W2 && Math.abs(v - H2 / 2) > H2) break; } c.stroke(); }
      for (const d of M.depositos) { const [u, v] = map(d.x, d.y); if (u < -3 || v < -3 || u > W2 + 3 || v > H2 + 3) continue; c.fillStyle = esDestino(d) ? '#f9f871' : ICONO[d.cat]; c.fillRect(u - 2, v - 1, 4, 3); c.fillRect(u - 1, v - 2, 2, 5); }
    }
    // recorte del lienzo con margen: corrido exactamente lo que avanzó el camión desde el último redibujo
    ctx.drawImage(miniCv, Math.round(MMARGEN + ou), Math.round(MMARGEN + ov), w, h, x, y, w, h);
    ctx.strokeStyle = 'rgba(5,217,232,0.6)'; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    // el camión, siempre al centro, con una marca hacia donde mira
    const u = x + w / 2, v = y + h / 2;
    const du = Math.cos(cam.a) - Math.sin(cam.a), dv = (Math.cos(cam.a) + Math.sin(cam.a)) / 2, l = Math.hypot(du, dv) || 1;
    ctx.fillStyle = '#ff2a6d'; ctx.fillRect(Math.round(u) - 1, Math.round(v) - 1, 3, 3);
    ctx.fillStyle = '#fff'; ctx.fillRect(Math.round(u + du / l * 3), Math.round(v + dv / l * 3), 1, 1);
    // flecha hacia el destino si quedó fuera del recuadro
    const d = destino();
    if (d) {
      const [du2, dv2] = isoMini(d.x - cam.x, d.y - cam.y);
      if (Math.abs(du2) > w / 2 - 3 || Math.abs(dv2) > h / 2 - 3) {
        const k = Math.min((w / 2 - 4) / Math.abs(du2 || 1e-9), (h / 2 - 4) / Math.abs(dv2 || 1e-9));
        ctx.fillStyle = (frame >> 3) & 1 ? '#f9f871' : '#ff9a20'; ctx.fillRect(Math.round(x + w / 2 + du2 * k) - 1, Math.round(y + h / 2 + dv2 * k) - 1, 3, 3);
      }
    }
  }
  const FLECHA = { DERECHA: '→', IZQUIERDA: '←', AUTOPISTA: '↑' };
  function hud() {
    const enc = partida.encargo;
    // arriba a la izquierda: dinero, hora, ciudad
    panel(4, 4, 132, 30);
    T(C.fmt(partida.dinero), 9, 9, { color: partida.dinero >= 0 ? '#7cff4f' : '#ff6060' });
    T(C.hora(partida.t) + ' · DÍA ' + (1 + Math.floor(partida.t / 86400)), 9, 19, { color: '#d1f7ff' });
    // la empresa: vehículo propio y lo que deja la flota
    { const f = EMP.flotaPorHora(partida), vt = EMP.veh(partida).n.split(' ')[0];
      const t = f.vehiculos ? vt + ' · FLOTA ' + f.vehiculos + ' · ' + (f.neto >= 0 ? '+' : '') + C.fmt(f.neto) + '/H' : vt + ' · SIN EMPLEADOS';
      if (!enc) { panel(4, 38, Math.max(132, GR.textW(t) + 10), 13); T(t, 9, 41, { color: '#c0d0ff' }); } }
    const ciu = M.ciudadEn(cam.x, cam.y);
    T(ciu ? ciu.nombre.toUpperCase() : 'RUTA 5 SUR', 136 - 5 - GR.textW(ciu ? ciu.nombre.toUpperCase() : 'RUTA 5 SUR'), 9, { color: '#f9f871' });
    if (lluvia) T('LLUVIA', 136 - 5 - GR.textW('LLUVIA'), 19, { color: '#80b0ff' });
    // minimapa
    minimapa(W - 100, 4, 96, 64);
    // semáforo de adelante
    if (semAdelante && semAdelante.dist < 80) {
      const a = semAdelante.a, est = SEM.estado(a.cruce, a.fase, M.semT);
      panel(4, H - 52, 78, 16);
      ['rojo', 'amarillo', 'verde'].forEach((c, i) => { ctx.fillStyle = LUZ[c][est === c ? 0 : 1]; ctx.fillRect(9 + i * 6, H - 47, 5, 5); });
      const txt = Math.max(0, Math.round(semAdelante.dist)) + ' M';
      T(txt, 77 - GR.textW(txt), H - 48, { color: est === 'rojo' ? '#ff6060' : est === 'amarillo' ? '#ffd060' : '#7cff4f' });
    }
    // velocímetro
    panel(4, H - 34, 78, 30);
    const kmh = Math.round(Math.abs(cam.v) * 3.6);
    T(String(kmh).padStart(3, ' '), 9, H - 29, { color: '#fff', scale: 2 });
    T('KM/H', 47, H - 28, { color: '#a0a0c0' });
    T(cam.atras ? 'R' : 'D' + cam.marcha, 47, H - 19, { color: cam.atras ? '#ff6ec7' : '#05d9e8' });
    // límite de velocidad de la vía
    const q = M.enCalzada(cam.x, cam.y);
    if (q && q.m < 2) {
      const lim = Math.round(q.e.vmax * 3.6 / 10) * 10;
      const x = 88, y = H - 30;
      ctx.fillStyle = '#f4f4f4'; ctx.beginPath(); ctx.arc(x + 11, y + 11, 11, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#d82020'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x + 11, y + 11, 9.5, 0, Math.PI * 2); ctx.stroke();
      T(String(lim), x + 11, y + 8, { color: '#101014', align: 'center' });
      if (kmh > lim + 8 && (frame >> 4) & 1) T('!', x + 24, y + 6, { color: '#ff2a6d' });
    }
    // calle actual
    if (q && q.m < 2 && q.e.nombre) { const n = q.e.nombre.toUpperCase().slice(0, 30); panel(116, H - 15, GR.textW(n) + 10, 12, 0.6); T(n, 121, H - 12, { color: '#d1f7ff' }); }
    // indicaciones del GPS y encargo
    if (enc && gps) ayudaGiro();
    if (enc && gps) {
      const sNow = gpsS;
      const sig = gps.indic.find(t => t.s > sNow + 2);
      const resto = Math.max(0, gps.len - sNow);
      panel(116, H - 44, W - 120, 28);
      const kmR = resto * (gps.real / Math.max(1, gps.len)) / 1000;
      { const nl = EMP.nombreLugar(enc.fase === 'retiro' ? enc.de : enc.a, M); T(((enc.fase === 'retiro' ? 'RETIRO: ' : 'ENTREGA: ') + (nl.tipo === 'DOMICILIO' ? nl.calle : nl.tipo + ' · ' + nl.ciudad)).slice(0, 36), 121, H - 40, { color: enc.fase === 'retiro' ? '#80e0ff' : '#f9f871' }); }
      T((kmR < 1 ? Math.round(kmR * 1000) + ' M' : kmR.toFixed(1).replace('.', ',') + ' KM'), W - 9 - GR.textW(kmR < 1 ? Math.round(kmR * 1000) + ' M' : kmR.toFixed(1).replace('.', ',') + ' KM'), H - 40, { color: '#fff' });
      if (sig && sig.s - sNow < 400) {
        const dd = Math.round((sig.s - sNow) / 10) * 10;
        const txt = (FLECHA[sig.giro] || '') + ' ' + (dd < 15 ? 'AHORA' : 'EN ' + dd + ' M') + ' ' + (sig.giro === 'AUTOPISTA' ? 'TOMA LA ' + sig.nombre.toUpperCase() : 'A LA ' + sig.giro + (sig.nombre ? ' · ' + sig.nombre.toUpperCase() : ''));
        T(txt.slice(0, 44), 121, H - 30, { color: dd < 60 && (frame >> 3) & 1 ? '#ffffff' : '#50e0ff' });
      } else if (resto < 60) T(enc.fase === 'retiro' ? 'LLEGANDO: DETENTE PARA CARGAR' : 'LLEGANDO: DETENTE PARA ENTREGAR', 121, H - 30, { color: '#7cff4f' });
      else { const qc = M.enCalzada(cam.x, cam.y); T(('SIGUE DERECHO' + (qc && qc.e.nombre ? ' POR ' + qc.e.nombre.toUpperCase() : '')).slice(0, 44), 121, H - 30, { color: '#50e0ff' }); }
      // datos de la carga
      panel(4, 38, 132, 40);
      T(enc.n.slice(0, 21), 9, 43, { color: '#ffd080' });
      const tarde = partida.t > enc.limite;
      T(pesoTxt(enc.peso) + ' · ' + (enc.fase === 'retiro' ? 'POR RETIRAR' : 'DAÑO ' + Math.round(enc.dano) + '%'), 9, 53, { color: enc.dano > 20 ? '#ff6060' : '#c0c0d0' });
      T((tarde ? 'ATRASADO, ERA ' : 'ENTREGA HASTA ') + C.hora(enc.limite), 9, 63, { color: tarde ? '#ff9a20' : '#7cff4f' });
    } else if (!enc) {
      const t = TACTIL ? 'TOCA PEDIDOS O EMPRESA' : 'ESPACIO: PEDIDOS · E: EMPRESA';
      panel(116, H - 31, Math.min(W - 120, GR.textW(t) + 10), 13); T(t.slice(0, 46), 121, H - 28, { color: '#7cff4f' });
    }
    if (avisoCalle && (frame >> 4) & 1) { const w = GR.textW(avisoCalle) + 12; panel(W / 2 - w / 2, 64, w, 13, 0.8); T(avisoCalle, W / 2, 67, { color: '#ffb040', align: 'center' }); }
    // radio
    if (stT - radioMsgT < 4 || RADIO.estado === 'conectando') {
      const t = '♪ ' + RADIO.texto();
      const tt = t.replace('♪', '>');
      panel(W / 2 - GR.textW(tt) / 2 - 6, 82, GR.textW(tt) + 12, 13); T(tt, W / 2, 85, { color: '#ff6ec7', align: 'center' });
    } else if (RADIO.actual()) { T('> ' + RADIO.actual().nombre.slice(0, 20), W - 100, 72, { color: 'rgba(255,110,199,0.8)' }); }
    if (cam.fuera && Math.abs(cam.v) > 1) T('FUERA DEL CAMINO', W / 2, 60, { color: '#ffb040', align: 'center', outline: '#000' });
  }
  const pesoTxt = kg => kg < 1000 ? kg + ' KG' : (kg / 1000).toFixed(kg < 10000 ? 1 : 0).replace('.', ',') + ' T';
  function dibujarMsgs() {
    // que no tapen el camión: en la isométrica va al centro, en la vista de atrás abajo
    let y = estado === 'mapa' ? 24 : vista === '3p' ? 98 : 136;
    for (const m of msgs) {
      const a = Math.min(1, (m.dur - m.t) * 3);
      ctx.globalAlpha = a;
      if (m.style === 'big') {
        const w = Math.max(GR.textW(m.text), m.sub ? GR.textW(m.sub) : 0) + 16;
        panel(W / 2 - w / 2, y, w, m.sub ? 24 : 14, 0.8);
        T(m.text, W / 2, y + 4, { color: '#f9f871', align: 'center' });
        if (m.sub) T(m.sub, W / 2, y + 14, { color: '#d1f7ff', align: 'center' });
        y += m.sub ? 28 : 18;
      } else { const w = GR.textW(m.text) + 12; panel(W / 2 - w / 2, y, w, 13, 0.7); T(m.text, W / 2, y + 3, { color: '#fff', align: 'center' }); y += 16; }
      ctx.globalAlpha = 1;
    }
  }
  function dibujarBolsa() {
    ctx.fillStyle = 'rgba(4,6,18,0.82)'; ctx.fillRect(14, 14, W - 28, H - 28);
    ctx.strokeStyle = '#05d9e8'; ctx.strokeRect(14.5, 14.5, W - 29, H - 29);
    const veh = EMP.veh(partida);
    T('PEDIDOS PARA TU ' + veh.n, W / 2, 20, { color: '#f9f871', align: 'center', scale: 1 });
    T('CAPACIDAD ' + pesoTxt(veh.cap) + (veh.evitar ? (veh.id === 'bici' ? ' · SIN AUTOPISTA' : veh.tier >= 6 ? ' · SOLO VÍAS ANCHAS' : ' · SIN PASAJES') : ''), W / 2, 31, { color: '#a0e0ff', align: 'center' });
    if (!ofertas.length) T('NO HAY PEDIDOS CERCA AHORA', W / 2, 80, { color: '#fff', align: 'center' });
    ofertas.forEach((o, i) => {
      const y = 44 + i * 32, sel = i === selOf;
      ctx.fillStyle = sel ? 'rgba(5,217,232,0.22)' : 'rgba(255,255,255,0.04)'; ctx.fillRect(20, y, W - 40, 29);
      if (sel) { ctx.strokeStyle = '#05d9e8'; ctx.strokeRect(20.5, y + 0.5, W - 41, 28); }
      const nde = EMP.nombreLugar(o.de, M), nda = EMP.nombreLugar(o.a, M);
      T(o.n.slice(0, 30), 26, y + 4, { color: sel ? '#fff' : '#d0d0e0' });
      T(C.fmt(o.pago), W - 26, y + 4, { color: '#7cff4f', align: 'right' });
      const ruta = (nde.tipo === 'DOMICILIO' ? 'CASA' : nde.tipo) + ' → ' + (nda.tipo === 'DOMICILIO' ? 'CASA' : nda.tipo) + (o.de.ciudad !== o.a.ciudad ? ' · ' + nda.ciudad : '');
      T(ruta.slice(0, 44), 26, y + 13, { color: o.de.ciudad !== o.a.ciudad ? '#ffd080' : '#a0a0c0' });
      T(o.km.toFixed(1).replace('.', ',') + ' KM', W - 26, y + 13, { color: '#d1f7ff', align: 'right' });
      T(pesoTxt(o.peso) + ' · RETIRO A ' + (o.aRetiro < 1000 ? Math.round(o.aRetiro / 10) * 10 + ' M' : (o.aRetiro / 1000).toFixed(1).replace('.', ',') + ' KM') + ' · PLAZO ' + Math.round(o.plazo / 60) + ' MIN', 26, y + 21, { color: '#8080a0' });
    });
    const yS = 44 + ofertas.length * 32;
    const sel = selOf === ofertas.length;
    T(sel ? '> CERRAR <' : 'CERRAR', W / 2, yS + 4, { color: sel ? '#fff' : '#8080a0', align: 'center' });
    T(TACTIL ? '↑↓ ELEGIR · PEDIDOS: ACEPTAR' : '↑↓ ELEGIR · ESPACIO: ACEPTAR · ESC: CERRAR', W / 2, H - 24, { color: '#a080c0', align: 'center' });
  }
  function dibujarEntrega() {
    const r = resumen;
    ctx.fillStyle = 'rgba(4,6,18,0.85)'; ctx.fillRect(60, 30, W - 120, H - 60); ctx.strokeStyle = '#7cff4f'; ctx.strokeRect(60.5, 30.5, W - 121, H - 61);
    T('ENTREGA COMPLETA', W / 2, 38, { color: '#7cff4f', align: 'center' });
    T(r.n, W / 2, 50, { color: '#ffd080', align: 'center' });
    const filas = [['PAGO', C.fmt(r.pago), '#fff'], [r.aTiempo ? 'BONO A TIEMPO' : 'LLEGASTE TARDE', r.aTiempo ? '+' + C.fmt(r.bono) : '$0', r.aTiempo ? '#7cff4f' : '#ff9a20'],
      ['DAÑO A LA CARGA ' + Math.round(r.dano) + '%', '-' + C.fmt(r.desc), r.desc ? '#ff6060' : '#a0a0c0'], ['COMBUSTIBLE', '-' + C.fmt(r.diesel), r.diesel ? '#ff9a20' : '#a0a0c0']];
    filas.forEach(([a, b, c], i) => { T(a, 72, 66 + i * 11, { color: '#c0c0d0' }); T(b, W - 72, 66 + i * 11, { color: c, align: 'right' }); });
    ctx.fillStyle = '#05d9e8'; ctx.fillRect(72, 112, W - 144, 1);
    T('GANANCIA', 72, 117, { color: '#fff' }); T(C.fmt(r.neto), W - 72, 117, { color: r.neto >= 0 ? '#7cff4f' : '#ff6060', align: 'right' });
    T(r.km.toFixed(1).replace('.', ',') + ' KM EN ' + Math.round(r.duracion / 60) + ' MIN DEL JUEGO', W / 2, 134, { color: '#a0a0c0', align: 'center' });
    T('EN CAJA: ' + C.fmt(partida.dinero) + ' · ' + partida.entregas + ' ENTREGAS', W / 2, 146, { color: '#d1f7ff', align: 'center' });
    T('VALOR DE LA EMPRESA ' + C.fmt(EMP.valor(partida)), W / 2, 158, { color: '#c0d0ff', align: 'center' });
    if ((frame >> 4) & 1) T(TACTIL ? 'PEDIDOS: SEGUIR' : 'ESPACIO: SEGUIR', W / 2, H - 44, { color: '#f9f871', align: 'center' });
  }
  let mapaCache = {};
  function dibujarMapa() {
    // zoom 0: todo el mapa centrado; 1: la ciudad alrededor del camión; 2: el barrio
    const L = M.lim, wu = (L.x1 - L.y0) - (L.x0 - L.y1), wv = ((L.x1 + L.y1) - (L.x0 + L.y0)) / 2;
    const SCS = [Math.min((W - 20) / wu, (H - 50) / wv), 0.06, 0.16];
    const sc = SCS[mapaZoom];
    ctx.fillStyle = '#0c1410'; ctx.fillRect(0, 0, W, H);
    let mm = mapaCache[mapaZoom];
    if (!mm && mapaZoom < 2) mm = mapaCache[mapaZoom] = GR.buildMinimapa(M, sc);
    const cx = mapaZoom ? cam.x : (L.x0 + L.x1) / 2 + 0, cy = mapaZoom ? cam.y : (L.y0 + L.y1) / 2;
    if (mm) {
      const [u, v] = mm.map(cx, cy);
      ctx.drawImage(mm.cv, Math.round(W / 2 - u), Math.round(H / 2 - v));
      var map = (x, y) => { const [a, b] = mm.map(x, y); return [Math.round(W / 2 - u + a), Math.round(H / 2 - v + b)]; };
    } else { // zoom cercano: se dibuja al vuelo
      var map = (x, y) => [Math.round(W / 2 + ((x - cx) - (y - cy)) * sc), Math.round(H / 2 + ((x - cx) + (y - cy)) / 2 * sc)];
      const R = 1500, segs = M.segsRect(cx - R, cy - R, cx + R, cy + R);
      ctx.strokeStyle = '#8a8a90'; ctx.lineWidth = 1; ctx.beginPath();
      for (let i = 0; i < segs.length; i += 2) { const e = M.ejes[segs[i]], j = segs[i + 1]; const [a1, b1] = map(...e.pts[j]), [a2, b2] = map(...e.pts[j + 1]); ctx.moveTo(a1, b1); ctx.lineTo(a2, b2); }
      ctx.stroke();
    }
    if (gps) { ctx.strokeStyle = '#50e0ff'; ctx.lineWidth = 2; ctx.beginPath(); gps.pts.forEach((p, k) => { const [a, b] = map(p[0], p[1]); k ? ctx.lineTo(a, b) : ctx.moveTo(a, b); }); ctx.stroke(); }
    for (const d of M.depositos) { const [a, b] = map(d.x, d.y); ctx.fillStyle = '#000'; ctx.fillRect(a - 3, b - 3, 7, 7); ctx.fillStyle = esDestino(d) ? ((frame >> 3) & 1 ? '#f9f871' : '#ff9a20') : ICONO[d.cat]; ctx.fillRect(a - 2, b - 2, 5, 5); }
    { const dd = destino(); if (dd) { const [a, b] = map(dd.x, dd.y); ctx.fillStyle = '#000'; ctx.fillRect(a - 3, b - 3, 7, 7); ctx.fillStyle = (frame >> 3) & 1 ? '#f9f871' : '#ff9a20'; ctx.fillRect(a - 2, b - 2, 5, 5); } }
    for (const ci of M.ciudades) { const [a, b] = map((ci.x0 + ci.x1) / 2, ci.y0 + 200); T(ci.nombre.toUpperCase(), a, b, { color: '#ffffff', align: 'center', outline: '#000' }); }
    const [a, b] = map(cam.x, cam.y);
    ctx.fillStyle = '#ff2a6d'; ctx.fillRect(a - 2, b - 2, 5, 5); if ((frame >> 3) & 1) { ctx.fillStyle = '#fff'; ctx.fillRect(a - 1, b - 1, 3, 3); }
    panel(4, 4, W - 8, 13, 0.75);
    T('MAPA · ' + ['TODO', 'CIUDAD', 'BARRIO'][mapaZoom] + ' · NORTE ARRIBA A LA DERECHA' + (TACTIL ? ' · ↑↓ ZOOM' : ' · ↑↓ ZOOM · M: VOLVER'), 9, 7, { color: '#d1f7ff' });
    // leyenda
    const cats = ['puerto', 'pesquera', 'supermercado', 'industria', 'bodega', 'combustible', 'ferreteria', 'feria', 'hospital'];
    panel(4, H - 24, W - 8, 20, 0.75);
    let x = 9;
    for (const c of cats) { ctx.fillStyle = ICONO[c]; ctx.fillRect(x, H - 19, 5, 5); const t = (C.CATS[c] || c).split(' ')[0].slice(0, 7); T(t, x + 7, H - 20, { color: '#c0c0d0' }); x += 9 + GR.textW(t) + 4; if (x > W - 40) break; }
    T('(C) OPENSTREETMAP', W - 9, H - 11, { color: '#707080', align: 'right' });
  }
  // ---------- empresa: concesionario, flota y empleados ----------
  function opcionesEmpresa(veh) {
    const ops = [], P = partida, hay = P.flota[veh.id] || 0, propio = P.vehiculo === veh.id, abierto = EMP.disponible(P, veh);
    if (!abierto) return [['VOLVER', null]];
    if (!propio) ops.push(['COMPRARLO Y MANEJARLO (' + C.fmt(veh.precio) + ')', 'propio']);
    if (veh.tier <= P.maxTier) ops.push(['COMPRAR UNO PARA UN EMPLEADO (' + C.fmt(veh.precio) + ')', 'flota']);
    if (hay && !propio) ops.push(['MANEJAR UNO DE LA FLOTA', 'cambiar']);
    if (hay) ops.push(['VENDER UNO DE LA FLOTA (' + C.fmt(EMP.valorVeh(veh)) + ')', 'vender']);
    ops.push(['VOLVER', null]);
    return ops;
  }
  function actEmpresa() {
    const n = EMP.VEH.length;
    if (!empSub) {
      if (P('up')) { empSel = (empSel + n - 1) % n; AU.move(); }
      if (P('down')) { empSel = (empSel + 1) % n; AU.move(); }
      if (P('accion') || P('right')) { empSub = EMP.VEH[empSel]; empSubSel = 0; AU.blip(); }
      if (P('pausa') || P('left') || P('empresa')) estado = 'manejo';
      return;
    }
    const ops = opcionesEmpresa(empSub);
    if (P('up')) { empSubSel = (empSubSel + ops.length - 1) % ops.length; AU.move(); }
    if (P('down')) { empSubSel = (empSubSel + 1) % ops.length; AU.move(); }
    if (P('pausa') || P('left')) { empSub = null; return; }
    if (P('accion') || P('right')) {
      const [, accion] = ops[Math.min(empSubSel, ops.length - 1)], id = empSub.id;
      let ok = true, txt = '';
      if (!accion) { empSub = null; return; }
      if ((accion === 'propio' || accion === 'cambiar') && partida.encargo) { ok = false; txt = 'TERMINA EL ENCARGO ANTES DE CAMBIAR DE VEHÍCULO'; }
      else if ((accion === 'propio' || accion === 'flota') && partida.dinero < empSub.precio) { ok = false; txt = 'TE FALTAN ' + C.fmt(empSub.precio - partida.dinero); }
      else if (accion === 'propio') { ok = EMP.comprarPropio(partida, id); txt = '¡TU ' + EMP.art(empSub, 'NUEVA ', 'NUEVO ') + empSub.n + '!'; if (ok) cambiarVehiculo(); }
      else if (accion === 'flota') { ok = EMP.comprarFlota(partida, id); txt = 'CONTRATASTE UN EMPLEADO CON ' + EMP.art(empSub, 'UNA ', 'UN ') + empSub.n; }
      else if (accion === 'cambiar') { ok = EMP.cambiar(partida, id); txt = 'AHORA MANEJAS ' + empSub.n; if (ok) cambiarVehiculo(); }
      else if (accion === 'vender') { ok = EMP.vender(partida, id); txt = 'VENDISTE ' + EMP.art(empSub, 'UNA ', 'UN ') + empSub.n; }
      if (ok) { AU.buy(); msg(txt, 3, 'big', 'VALOR DE LA EMPRESA ' + C.fmt(EMP.valor(partida))); empSub = null; for (const h of EMP.revisarHitos(partida)) msg('¡' + h.t + '!', 4, 'big'); guardar(); }
      else { AU.error(); msg(txt || 'NO SE PUEDE', 2, 'small'); }
    }
  }
  // cambia el vehículo que manejas por el de la partida, en el mismo lugar
  function cambiarVehiculo() {
    const x = cam.x, y = cam.y, a = cam.a, km = cam.kmReal;
    cam = N.nuevoVehiculo(partida.vehiculo, x, y, a); cam.kmReal = km;
    if (vista3) vista3.reiniciar();
  }
  function dibujarEmpresa() {
    const P = partida, f = EMP.flotaPorHora(P), valor = EMP.valor(P);
    ctx.fillStyle = 'rgba(4,6,18,0.88)'; ctx.fillRect(8, 8, W - 16, H - 16); ctx.strokeStyle = '#05d9e8'; ctx.strokeRect(8.5, 8.5, W - 17, H - 17);
    T('TU EMPRESA DE REPARTOS', W / 2, 13, { color: '#f9f871', align: 'center' });
    // meta
    const pr = Math.max(0, Math.min(1, valor / EMP.META));
    T('VALOR ' + C.fmt(valor), 16, 25, { color: '#7cff4f' }); T('META ' + C.fmt(EMP.META), W - 16, 25, { color: '#c0c0d0', align: 'right' });
    ctx.fillStyle = '#20243a'; ctx.fillRect(16, 34, W - 32, 4); ctx.fillStyle = '#7cff4f'; ctx.fillRect(16, 34, Math.round((W - 32) * pr), 4);
    T('CAJA ' + C.fmt(P.dinero) + ' · FLOTA ' + f.vehiculos + ' · ' + (f.neto >= 0 ? '+' : '') + C.fmt(f.neto) + ' POR HORA · ' + EMP.fmtTiempo(P.tReal), W / 2, 42, { color: '#d1f7ff', align: 'center' });
    // vehículos
    EMP.VEH.forEach((v, i) => {
      const y = 54 + i * 17, sel = i === empSel, abierto = EMP.disponible(P, v), hay = P.flota[v.id] || 0;
      ctx.fillStyle = sel ? 'rgba(5,217,232,0.22)' : 'rgba(255,255,255,0.03)'; ctx.fillRect(14, y, W - 28, 15);
      if (sel) { ctx.strokeStyle = '#05d9e8'; ctx.strokeRect(14.5, y + 0.5, W - 29, 14); }
      const col = !abierto ? '#505068' : P.vehiculo === v.id ? '#f9f871' : '#e0e0f0';
      T(v.n.slice(0, 24), 19, y + 4, { color: col });
      const info = !abierto ? 'BLOQUEADO' : (P.vehiculo === v.id ? 'TUYO · ' : '') + (hay ? hay + ' EN LA FLOTA · ' : '') + pesoTxt(v.cap);
      T(info, 178, y + 4, { color: abierto ? '#a0a0c0' : '#505068' });
      T(C.fmt(v.precio), W - 19, y + 4, { color: abierto ? (P.dinero >= v.precio ? '#7cff4f' : '#c08080') : '#505068', align: 'right' });
    });
    // detalle del elegido
    const v = EMP.VEH[empSel], y0 = 54 + EMP.VEH.length * 17 + 2;
    if (!empSub) {
      const neto = v.prod * EMP.rinde(v, P.flota[v.id] || 0) - v.gasto;
      const t = EMP.disponible(P, v) ? 'CON UN EMPLEADO DEJA ' + C.fmt(neto) + ' POR HORA DEL JUEGO' + ((P.flota[v.id] || 0) >= v.mercado ? ' (MERCADO SATURADO)' : '') : 'SE DESBLOQUEA AL TENER ' + EMP.VEH[v.tier - 1].n;
      T(t, W / 2, y0, { color: '#c0d0ff', align: 'center' });
      T(TACTIL ? '↑↓ ELEGIR · PEDIDOS: OPCIONES · EMPRESA: SALIR' : '↑↓ ELEGIR · ESPACIO: OPCIONES · ESC: SALIR', W / 2, H - 18, { color: '#a080c0', align: 'center' });
    } else {
      const ops = opcionesEmpresa(empSub), h = ops.length * 11 + 16, yy = Math.round(H / 2 - h / 2);
      panel(60, yy, W - 120, h, 0.95);
      T(empSub.n, W / 2, yy + 4, { color: '#f9f871', align: 'center' });
      ops.forEach(([t], i) => T((i === empSubSel ? '> ' : '  ') + t, W / 2, yy + 15 + i * 11, { color: i === empSubSel ? '#fff' : '#9090b0', align: 'center' }));
    }
  }
  // ---------- meta lograda ----------
  function leerRecord() { try { return JSON.parse(localStorage.getItem('fletesRecord') || 'null'); } catch (e) { return null; } }
  function guardarRecord() {
    const r = leerRecord(), m = partida.meta;
    if (!m) return;
    if (!r || m.real < r.real) try { localStorage.setItem('fletesRecord', JSON.stringify({ real: m.real, t: m.t })); } catch (e) { /* sin almacenamiento */ }
  }
  function dibujarMeta() {
    const m = partida.meta, f = EMP.flotaPorHora(partida);
    ctx.fillStyle = 'rgba(4,6,18,0.9)'; ctx.fillRect(30, 24, W - 60, H - 48); ctx.strokeStyle = '#f9f871'; ctx.strokeRect(30.5, 24.5, W - 61, H - 49);
    T('¡LO LOGRASTE!', W / 2, 34, { color: '#f9f871', align: 'center', scale: 2 });
    T('ERES LA EMPRESA DE REPARTOS DEL SUR', W / 2, 56, { color: '#7cff4f', align: 'center' });
    T('EMPEZASTE EN MOTO Y HOY TIENES ' + f.vehiculos + ' VEHÍCULOS', W / 2, 72, { color: '#d1f7ff', align: 'center' });
    T('TIEMPO DE JUEGO: ' + EMP.fmtTiempo(m.real) + ' · DÍA ' + (1 + Math.floor(m.t / 86400)), W / 2, 88, { color: '#fff', align: 'center' });
    T('VALOR DE LA EMPRESA ' + C.fmt(EMP.valor(partida)), W / 2, 100, { color: '#c0d0ff', align: 'center' });
    const r = leerRecord(); if (r) T('TU RÉCORD: ' + EMP.fmtTiempo(r.real), W / 2, 116, { color: '#f9f871', align: 'center' });
    T('PUEDES SEGUIR CRECIENDO', W / 2, 140, { color: '#a0a0c0', align: 'center' });
    if ((frame >> 4) & 1) T(TACTIL ? 'PEDIDOS: SEGUIR' : 'ESPACIO: SEGUIR', W / 2, H - 40, { color: '#fff', align: 'center' });
  }
  function dibujarPausa() {
    ctx.fillStyle = 'rgba(4,6,18,0.8)'; ctx.fillRect(0, 0, W, H);
    T('PAUSA', W / 2, 40, { color: '#f9f871', align: 'center', scale: 2 });
    ['SEGUIR MANEJANDO', 'COLOR DE LA EMPRESA: ' + tractoCol.toUpperCase(), 'GUARDAR Y SALIR AL TÍTULO'].forEach((t, i) => T((i === pausaSel ? '> ' : '  ') + t, W / 2, 80 + i * 14, { color: i === pausaSel ? '#fff' : '#8080a0', align: 'center' }));
    const ayuda = ['FLECHAS: MANEJAR (ABAJO DETENIDO: REVERSA)', 'ESPACIO: PEDIDOS · E: EMPRESA · R: RADIO (MAYÚS+R: ANTERIOR)', 'M: MAPA · C: VISTA · H: BOCINA · S: SILENCIO · ESC: PAUSA'];
    ayuda.forEach((t, i) => T(t, W / 2, 140 + i * 11, { color: '#a080c0', align: 'center' }));
    T('CALLES: © COLABORADORES DE OPENSTREETMAP · RADIOS: RADIO-BROWSER.INFO', W / 2, H - 16, { color: '#606070', align: 'center' });
  }
  function dibujarTitulo() {
    ctx.fillStyle = 'rgba(4,6,18,0.45)'; ctx.fillRect(0, 0, W, H);
    // camión grande de adorno
    const s = camSpr.tractos.rojo[Math.floor(stT * 2) % 32], r = camSpr.rem.frigo[0][Math.floor(stT * 2) % 32];
    const ang = Math.floor(stT * 2) % 32 / 32 * Math.PI * 2, bx = W / 2, by = 150;
    const q = N.CAMION.quinta * S, rx = bx + (Math.cos(ang) - Math.sin(ang)) * q, ry = by + (Math.cos(ang) + Math.sin(ang)) / 2 * q;
    const orden = (Math.cos(ang) + Math.sin(ang)) > 0;
    if (orden) { ctx.drawImage(r.cv, Math.round(rx - r.ox), Math.round(ry - r.oy)); ctx.drawImage(s.cv, bx - s.ox, by - s.oy); }
    else { ctx.drawImage(s.cv, bx - s.ox, by - s.oy); ctx.drawImage(r.cv, Math.round(rx - r.ox), Math.round(ry - r.oy)); }
    T('FLETES', W / 2, 26, { color: '#f9f871', align: 'center', scale: 4, shadow: '#ff2a6d' });
    T('DE LA MOTO A LA EMPRESA DE REPARTOS DEL SUR', W / 2, 62, { color: '#d1f7ff', align: 'center' });
    T('PUERTO MONTT · RUTA 5 · PUERTO VARAS', W / 2, 73, { color: '#05d9e8', align: 'center' });
    const g = leerGuardado(), rec = leerRecord();
    if ((frame >> 4) & 1) T(TACTIL ? '↑ ACELERAR PARA ' + (g ? 'SEGUIR' : 'EMPEZAR') : 'ESPACIO PARA ' + (g ? 'SEGUIR' : 'EMPEZAR'), W / 2, 178, { color: '#fff', align: 'center' });
    if (g) T('EN CAJA ' + C.fmt(g.dinero) + ' · ' + (EMP.porId[g.vehiculo] || EMP.VEH[0]).n + ' · ↓ PARTIDA NUEVA', W / 2, 190, { color: '#a0a0c0', align: 'center' });
    else if (guardadoViejo()) T('NUEVA VERSIÓN: EMPIEZAS DE CERO, EN MOTO', W / 2, 190, { color: '#ffd080', align: 'center' });
    if (rec) T('RÉCORD: LA EMPRESA DEL SUR EN ' + EMP.fmtTiempo(rec.real), W / 2, 200, { color: '#f9f871', align: 'center' });
    ctx.fillStyle = 'rgba(4,6,18,0.75)'; ctx.fillRect(0, H - 16, W, 16);
    T('CALLES REALES DE OPENSTREETMAP · RADIOS EN VIVO', W / 2, H - 12, { color: '#9090b0', align: 'center' });
  }

  function dibujar() {
    if (estado === 'cargando') { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); T('CARGANDO MAPA…'.replace('…', '...'), W / 2, H / 2, { color: '#05d9e8', align: 'center' }); return; }
    if (estado === 'mapa') { dibujarMapa(); dibujarMsgs(); }
    else {
      if (vista === '3p' && estado !== 'titulo' && cam) { vista3.dibujar(dtCuadro); efectos((x, y) => vista3.pantalla(x, y, 0), true); }
      else dibujarMundo();
      if (estado === 'titulo') { dibujarTitulo(); }
      else {
        hud();
        if (estado === 'bolsa') dibujarBolsa();
        else if (estado === 'entrega') dibujarEntrega();
        else if (estado === 'pausa') dibujarPausa();
        else if (estado === 'empresa') dibujarEmpresa();
        else if (estado === 'meta') dibujarMeta();
        if (estado === 'manejo') dibujarMsgs(); // los avisos no tapan los menús
      }
    }
    gctx.clearRect(0, 0, W, H); gctx.drawImage(cv, 0, 0);
  }

  // ---------- bucle ----------
  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now; dtCuadro = dt;
    if (estado === 'cargando') { dibujar(); iniciar(); }
    else { actualizar(dt); dibujar(); }
    requestAnimationFrame(loop);
  }
  RADIO.onCambio = () => { radioMsgT = stT; };
  // ganchos para probar desde la consola o el navegador automatizado
  window.__fletes = {
    get estado() { return estado; }, get cam() { return cam; }, get partida() { return partida; }, get gps() { return gps; }, get autos() { return autos; },
    press(k) { if (KM[k]) { press(KM[k]); setTimeout(() => release(KM[k]), 120); } else pressed.add(ACC[k] || k); },
    teclas: keys,
    get vista3() { return vista3; }, get vista() { return vista; },
    ff(seg) { for (let t = 0; t < seg; t += 1 / 60) actualizar(1 / 60); },
    ir(x, y, a) { cam.x = x; cam.y = y; cam.a = a || 0; N.ponerRemolque(cam, cam.remolque, cam.carga); camPos = { x, y }; },
  };
  requestAnimationFrame(loop);
})();
