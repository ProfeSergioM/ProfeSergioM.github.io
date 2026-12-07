// FLETES — audio con WebAudio (todo sintetizado). Base de TURBO 40, con el motor de cada vehículo (moto, bencinero,
// diésel con su golpeteo), la bicicleta (piñón libre y cadena), neumáticos, viento, el tráfico con estéreo y efecto
// Doppler, lluvia sobre el techo, truenos, pájaros de día, grillos de noche, gaviotas junto al mar y bocinas propias.
(function (G) {
  'use strict';
  const AU = { ctx: null, muted: false, musicOn: false, motorVol: 1 };
  let master, music, sfx, noiseBuf, pulse;
  let eng = null, screech = null, rumble = null, comp = null;
  let rodN = null, mojN = null, vienN = null, zumN = null, cadN = null;
  const voices = [];
  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

  AU.init = function () {
    if (AU.ctx) { if (AU.ctx.state === 'suspended') AU.ctx.resume(); return; }
    const AC = G.AudioContext || G.webkitAudioContext; if (!AC) return;
    const c = AU.ctx = new AC();
    // compresor al final: muchos sonidos a la vez no saturan
    comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.knee.value = 10; comp.ratio.value = 4; comp.attack.value = 0.005; comp.release.value = 0.2;
    comp.connect(c.destination); AU.salida = comp; // (para medir niveles en pruebas)
    master = c.createGain(); master.gain.value = 0.55; master.connect(comp);
    music = c.createGain(); music.gain.value = 0.32; music.connect(master);
    sfx = c.createGain(); sfx.gain.value = 0.9; sfx.connect(master);
    noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // onda de pulso 25% estilo consola
    const N = 32, re = new Float32Array(N), im = new Float32Array(N);
    for (let n = 1; n < N; n++) im[n] = (2 / (n * Math.PI)) * Math.sin(n * Math.PI * 0.25);
    pulse = c.createPeriodicWave(re, im);
    // motor
    const o1 = c.createOscillator(), o2 = c.createOscillator(), o3 = c.createOscillator();
    o1.type = 'sawtooth'; o2.setPeriodicWave(pulse); o3.type = 'square';
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; lp.Q.value = 4;
    const g = c.createGain(); g.gain.value = 0;
    o1.connect(lp); o2.connect(lp); o3.connect(lp); lp.connect(g); g.connect(sfx);
    o1.start(); o2.start(); o3.start();
    // cuerpo grave (seno a media frecuencia) y golpeteo del diésel: ruido filtrado que late con cada explosión
    const sub = c.createOscillator(); sub.type = 'sine'; const subG = c.createGain(); subG.gain.value = 0; sub.connect(subG); subG.connect(g); sub.start();
    const cs = c.createBufferSource(); cs.buffer = noiseBuf; cs.loop = true;
    const cf = c.createBiquadFilter(); cf.type = 'bandpass'; cf.frequency.value = 1300; cf.Q.value = 1.1;
    const cg = c.createGain(); cg.gain.value = 0; cs.connect(cf); cf.connect(cg); cg.connect(sfx); cs.start();
    const lfo = c.createOscillator(); lfo.type = 'square'; const lfoG = c.createGain(); lfoG.gain.value = 0; lfo.connect(lfoG); lfoG.connect(cg.gain); lfo.start();
    eng = { o1, o2, o3, lp, g, sub, subG, cg, lfo, lfoG };
    // rodado, calle mojada, viento, zumbido de la ciudad y cadena de la bici (ruidos en bucle, en silencio al empezar)
    rodN = loopNoise('lowpass', 380, 0.7); mojN = loopNoise('bandpass', 2600, 0.7); vienN = loopNoise('bandpass', 650, 0.5);
    zumN = loopNoise('lowpass', 150, 0.6); cadN = loopNoise('bandpass', 1500, 3);
    // motores de los rivales: 4 voces con paneo estéreo
    for (let v = 0; v < 4; v++) {
      const a = c.createOscillator(), b = c.createOscillator();
      a.type = 'sawtooth'; b.setPeriodicWave(pulse);
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 700; f.Q.value = 3;
      const gg = c.createGain(); gg.gain.value = 0;
      const pan = c.createStereoPanner ? c.createStereoPanner() : null;
      a.connect(f); b.connect(f); f.connect(gg);
      if (pan) { gg.connect(pan); pan.connect(sfx); } else gg.connect(sfx);
      a.start(); b.start();
      voices.push({ a, b, f, g: gg, pan, car: null });
    }
    screech = loopNoise('bandpass', 2300, 6);
    rumble = loopNoise('lowpass', 260, 1);
  };
  function loopNoise(type, f, q) {
    const c = AU.ctx, s = c.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    const g = c.createGain(); g.gain.value = 0;
    s.connect(fl); fl.connect(g); g.connect(sfx); s.start();
    return { g, fl };
  }
  AU.toggleMute = function () { AU.muted = !AU.muted; if (master) master.gain.value = AU.muted ? 0 : 0.55; };

  // estado continuo del auto del jugador
  // perfiles: moto (aguda y áspera), bencina (suave) y diésel (grave, con golpeteo)
  const SON = {
    moto: { lp0: 520, lpR: 2300, lpT: 500, sub: 0, clat: 0, g0: 0.045, gT: 0.06 },
    bencina: { lp0: 300, lpR: 1100, lpT: 350, sub: 0.35, clat: 0.008, g0: 0.045, gT: 0.05 },
    diesel: { lp0: 220, lpR: 620, lpT: 300, sub: 0.42, clat: 0.024, g0: 0.045, gT: 0.045 },
  };
  AU.car = function (on, rpm, thr, slip, grass) {
    if (!AU.ctx) return;
    const t = AU.ctx.currentTime;
    const mo = AU.motor || { base: 22, esc: 62, vol: 1 }, S = SON[mo.son || 'diesel'];
    const f = mo.base + rpm * mo.esc;
    eng.o1.frequency.setTargetAtTime(f, t, 0.03);
    eng.o2.frequency.setTargetAtTime(f * 1.005, t, 0.03);
    eng.o3.frequency.setTargetAtTime(f / 2, t, 0.03);
    eng.sub.frequency.setTargetAtTime(f / 2, t, 0.03);
    eng.lfo.frequency.setTargetAtTime(f, t, 0.03);
    eng.lp.frequency.setTargetAtTime(S.lp0 + rpm * S.lpR + thr * S.lpT, t, 0.05);
    const vol = on ? AU.motorVol * mo.vol : 0;
    eng.g.gain.setTargetAtTime(vol * (S.g0 + thr * S.gT), t, 0.05);
    eng.subG.gain.setTargetAtTime(S.sub, t, 0.1);
    const cl = vol * S.clat * (0.6 + thr * 0.8) * (1 - rpm * 0.4);
    eng.cg.gain.setTargetAtTime(cl, t, 0.05); eng.lfoG.gain.setTargetAtTime(cl, t, 0.05);
    screech.g.gain.setTargetAtTime(on ? Math.min(0.14, Math.max(0, slip - 28) / 140) : 0, t, 0.04);
    rumble.g.gain.setTargetAtTime(on && grass ? 0.35 : 0, t, 0.05);
  };

  // list: [{car, rpm, vol, pan, dop}] de los rivales más cercanos (máx. 4)
  AU.others = function (list) {
    if (!AU.ctx) return;
    const t = AU.ctx.currentTime;
    const want = new Map(list.map(o => [o.car, o]));
    // mantener la voz asignada a cada auto para que no salte el tono
    for (const v of voices) if (v.car && !want.has(v.car)) v.car = null;
    for (const o of list) if (!voices.some(v => v.car === o.car)) { const v = voices.find(v => !v.car); if (v) v.car = o.car; }
    for (const v of voices) {
      const o = v.car && want.get(v.car);
      if (!o) { v.g.gain.setTargetAtTime(0, t, 0.08); continue; }
      const det = 1 + ((o.car.id * 37) % 11 - 5) * 0.012; // cada auto suena un poco distinto
      const f = (o.grave ? 22 + o.rpm * 60 : 36 + o.rpm * 115) * det * o.dop;
      v.a.frequency.setTargetAtTime(f, t, 0.04);
      v.b.frequency.setTargetAtTime(f * 0.5 * 1.01, t, 0.04);
      v.f.frequency.setTargetAtTime((o.grave ? 260 : 400) + o.rpm * (o.grave ? 500 : 1000), t, 0.05);
      v.g.gain.setTargetAtTime(o.vol, t, 0.06);
      if (v.pan) v.pan.pan.setTargetAtTime(o.pan, t, 0.05);
    }
  };

  function tone(freq, t0, dur, type, vol, dest, slide) {
    const c = AU.ctx, o = c.createOscillator(), g = c.createGain();
    if (type === 'pulse') o.setPeriodicWave(pulse); else o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t0 + dur);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
    o.connect(g); g.connect(dest || sfx); o.start(t0); o.stop(t0 + dur + 0.02);
  }
  function noise(t0, dur, vol, f, type, dest) {
    const c = AU.ctx, s = c.createBufferSource(); s.buffer = noiseBuf;
    const fl = c.createBiquadFilter(); fl.type = type || 'highpass'; fl.frequency.value = f || 5000;
    const g = c.createGain(); g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
    s.connect(fl); fl.connect(g); g.connect(dest || sfx); s.start(t0, Math.random()); s.stop(t0 + dur + 0.02);
  }

  AU.beep = function (hi) { if (!AU.ctx) return; const t = AU.ctx.currentTime; tone(hi ? 880 : 440, t, hi ? 0.6 : 0.25, 'square', 0.18); };
  AU.backfire = function () { if (!AU.ctx) return; const t = AU.ctx.currentTime; noise(t, 0.09, 0.5, 600, 'lowpass'); tone(90, t, 0.08, 'square', 0.15, sfx, 40); };
  AU.crash = function (v) { if (!AU.ctx) return; const t = AU.ctx.currentTime; const vol = Math.min(0.7, 0.15 + v / 200); noise(t, 0.25, vol, 900, 'lowpass'); tone(120, t, 0.15, 'square', vol * 0.4, sfx, 50); };
  AU.thud = function (v) { if (!AU.ctx) return; const t = AU.ctx.currentTime; tone(70, t, 0.2, 'triangle', Math.min(0.6, v / 150), sfx, 35); noise(t, 0.12, 0.2, 400, 'lowpass'); };
  AU.pickup = function (kind) {
    if (!AU.ctx) return; const t = AU.ctx.currentTime;
    const seq = { cash: [84, 91], llave: [72, 79, 84], goma: [67, 74], aceite: [70, 77], nitro: [60, 72, 84, 96], caja: [76, 80, 83, 88] }[kind] || [84];
    seq.forEach((m, i) => tone(mtof(m), t + i * 0.05, 0.12, 'pulse', 0.14));
    if (kind === 'nitro') noise(t, 0.6, 0.25, 1200, 'bandpass');
  };
  let rainN = null, rainB = null;
  AU.rain = function (on) {
    if (!AU.ctx) return;
    if (!rainN) { rainN = loopNoise('highpass', 3500, 0.5); rainB = loopNoise('bandpass', 900, 0.4); }
    rainN.g.gain.setTargetAtTime(on ? 0.05 : 0, AU.ctx.currentTime, 0.6);
    rainB.g.gain.setTargetAtTime(on ? 0.035 : 0, AU.ctx.currentTime, 0.6);
  };
  AU.thunder = function (lejos) {
    if (!AU.ctx) return; const t = AU.ctx.currentTime + 0.25 + (lejos || 0);
    const v = lejos ? 0.5 : 0.9;
    noise(t, 0.35, v * 0.6, 900, 'lowpass'); noise(t + 0.05, 2.6, v, 220, 'lowpass'); noise(t + 0.4, 1.8, v * 0.6, 120, 'lowpass'); noise(t + 1.1, 1.6, v * 0.35, 90, 'lowpass');
  };
  AU.whistle = function () { if (!AU.ctx) return; const t = AU.ctx.currentTime; [0, 0.18].forEach(d => tone(2700, t + d, 0.12, 'square', 0.06)); };
  AU.honk = function () { if (!AU.ctx) return; const t = AU.ctx.currentTime; tone(420, t, 0.18, 'square', 0.1); tone(530, t, 0.18, 'square', 0.08); };
  // bocina de camión, frenos de aire y pitido de retroceso
  AU.bocina = function () { if (!AU.ctx) return; const t = AU.ctx.currentTime; tone(233, t, 0.55, 'sawtooth', 0.09); tone(277, t, 0.55, 'sawtooth', 0.08); tone(349, t, 0.55, 'square', 0.04); };
  AU.bocinaDe = function (tipo) {
    if (!AU.ctx) return; const t = AU.ctx.currentTime;
    if (tipo === 'bici') { for (const d of [0, 0.16]) { tone(2093, t + d, 0.4, 'sine', 0.11); tone(5240, t + d, 0.18, 'sine', 0.04); tone(3150, t + d, 0.3, 'sine', 0.03); } return; } // timbre
    if (tipo === 'moto') { for (const d of [0, 0.17]) { tone(520, t + d, 0.13, 'square', 0.06); tone(655, t + d, 0.13, 'square', 0.045); } return; }
    if (tipo === 'auto') { tone(410, t, 0.42, 'square', 0.07); tone(515, t, 0.42, 'square', 0.06); return; }
    if (tipo === 'furgon' || tipo === 'camioneta') { tone(330, t, 0.5, 'sawtooth', 0.07); tone(415, t, 0.5, 'square', 0.05); return; }
    AU.bocina();
  };
  // al cobrar: monedas y la campanilla de la caja registradora
  AU.cobrar = function () {
    if (!AU.ctx) return; const t = AU.ctx.currentTime;
    [[2637, 0], [3136, 0.06], [2794, 0.12], [3520, 0.17]].forEach(([f, d]) => { tone(f, t + d, 0.09, 'sine', 0.06); noise(t + d, 0.03, 0.05, 6500, 'highpass'); });
    tone(1568, t + 0.28, 0.9, 'sine', 0.12); tone(3136, t + 0.28, 0.5, 'sine', 0.035);
  };
  // ---------- entorno: rodado, viento, bici, ambiente y tráfico (se llama en cada cuadro de manejo) ----------
  let acTic = 0, acGota = 0, tPajaro = 3, tGrillo = 1, tGaviota = 8;
  function panTo(dest, p) { const c = AU.ctx; if (!c.createStereoPanner) return dest; const n = c.createStereoPanner(); n.pan.value = p; n.connect(dest); return n; }
  function pio(t0, pan, vol) { // un pájaro: varios silbidos que suben
    const dst = panTo(sfx, pan), n = 3 + (Math.random() * 4 | 0), f0 = 2600 + Math.random() * 1500;
    for (let i = 0; i < n; i++) { const t = t0 + i * (0.09 + Math.random() * 0.05); tone(f0 * (0.95 + Math.random() * 0.1), t, 0.07, 'sine', vol, dst, f0 * 1.45); }
  }
  function grillo(t0, pan) { const dst = panTo(sfx, pan); for (let k = 0; k < 2; k++) for (let i = 0; i < 4; i++) tone(4600, t0 + k * 0.28 + i * 0.035, 0.025, 'sine', 0.012, dst); }
  function gaviota(t0, pan) {
    const dst = panTo(sfx, pan), n = 2 + (Math.random() * 3 | 0);
    for (let i = 0; i < n; i++) { const t = t0 + i * 0.32; tone(1500, t, 0.24, 'sawtooth', 0.016, dst, 950); tone(2950, t, 0.18, 'sine', 0.008, dst, 1900); }
  }
  // o: { dt, v, expuesto, cabina, lluvia, fuera, dia (0 noche .. 1 día), urbano, agua, bici: { pedal } }; null: todo a silencio
  AU.entorno = function (o) {
    if (!AU.ctx || !rodN) return;
    const c = AU.ctx, t = c.currentTime;
    if (!o) { for (const n of [rodN, mojN, vienN, zumN, cadN]) n.g.gain.setTargetAtTime(0, t, 0.15); return; }
    const v = o.v;
    rodN.fl.frequency.setTargetAtTime(240 + v * 14 + (o.fuera ? 200 : 0), t, 0.1);
    rodN.g.gain.setTargetAtTime(Math.min(1, v / 22) * (o.expuesto ? 0.05 : 0.08) * (o.fuera ? 1.8 : 1), t, 0.1);
    mojN.g.gain.setTargetAtTime(o.lluvia ? Math.min(1, v / 14) * 0.07 : 0, t, 0.2);
    vienN.fl.frequency.setTargetAtTime(420 + v * 26, t, 0.2);
    vienN.g.gain.setTargetAtTime(Math.min(1, (v / 26) * (v / 26)) * (o.expuesto ? 0.16 : 0.045), t, 0.15);
    zumN.g.gain.setTargetAtTime(o.urbano ? 0.035 : 0.012, t, 1);
    // bicicleta: la cadena al pedalear; el piñón libre hace tic-tic al rodar sin pedalear
    cadN.g.gain.setTargetAtTime(o.bici && o.bici.pedal && v > 0.5 ? Math.min(1, v / 6) * 0.03 : 0, t, 0.08);
    if (o.bici && !o.bici.pedal && v > 0.6) {
      acTic += o.dt * v * 6;
      while (acTic >= 1) { acTic -= 1; noise(t + Math.random() * 0.01, 0.006, 0.05, 4200, 'highpass'); }
    } else acTic = 0;
    // gotas sobre el casco o el techo
    if (o.lluvia) {
      acGota += o.dt * (o.cabina ? 22 : 14);
      while (acGota >= 1) { acGota -= 1; const tt = t + Math.random() * 0.05; if (o.cabina) noise(tt, 0.02, 0.02 + Math.random() * 0.03, 700 + Math.random() * 900, 'bandpass'); else noise(tt, 0.008, 0.01 + Math.random() * 0.02, 3000, 'highpass'); }
    }
    // pájaros de día (menos en el centro), grillos de noche fuera de la ciudad, gaviotas cerca del agua
    const tranquilo = !o.lluvia;
    tPajaro -= o.dt; if (tPajaro <= 0) { tPajaro = (o.urbano ? 7 : 3) + Math.random() * 6; if (tranquilo && o.dia > 0.6) pio(t + 0.05, Math.random() * 1.6 - 0.8, o.urbano ? 0.012 : 0.02); }
    tGrillo -= o.dt; if (tGrillo <= 0) { tGrillo = 0.7 + Math.random() * 1.6; if (tranquilo && o.dia < 0.3 && !o.urbano) grillo(t + 0.05, Math.random() * 1.6 - 0.8); }
    tGaviota -= o.dt; if (tGaviota <= 0) { tGaviota = 6 + Math.random() * 12; if (o.agua && o.dia > 0.4) gaviota(t + 0.05, Math.random() * 1.6 - 0.8); }
  };
  AU.aire = function () { if (!AU.ctx) return; const t = AU.ctx.currentTime; noise(t, 0.45, 0.22, 2600, 'highpass'); };
  AU.retroceso = function () { if (!AU.ctx) return; const t = AU.ctx.currentTime; tone(1180, t, 0.18, 'square', 0.045); };
  AU.caja = function () { if (!AU.ctx) return; const t = AU.ctx.currentTime; [72, 76, 79, 84].forEach((m, i) => tone(mtof(m), t + i * 0.09, 0.2, 'pulse', 0.12)); };
  AU.alarm = function () { if (!AU.ctx) return; const t = AU.ctx.currentTime; tone(988, t, 0.09, 'square', 0.08); tone(740, t + 0.11, 0.09, 'square', 0.08); };
  AU.boom = function () {
    if (!AU.ctx) return; const t = AU.ctx.currentTime;
    noise(t, 1.2, 0.8, 500, 'lowpass'); tone(110, t, 0.8, 'square', 0.4, sfx, 30); tone(60, t + 0.1, 1.0, 'triangle', 0.5, sfx, 25);
  };
  AU.buy = function () { if (!AU.ctx) return; const t = AU.ctx.currentTime; tone(1568, t, 0.07, 'square', 0.12); tone(2093, t + 0.07, 0.18, 'square', 0.12); };
  AU.error = function () { if (!AU.ctx) return; const t = AU.ctx.currentTime; tone(140, t, 0.18, 'square', 0.14); };
  AU.move = function () { if (!AU.ctx) return; const t = AU.ctx.currentTime; tone(660, t, 0.035, 'pulse', 0.08); };
  AU.blip = function () { if (!AU.ctx) return; const t = AU.ctx.currentTime; tone(1320, t, 0.06, 'pulse', 0.1); };
  AU.jingle = function (kind) {
    if (!AU.ctx) return; const t = AU.ctx.currentTime;
    const seqs = {
      lap: [[72, 0], [76, 0.08], [79, 0.16], [84, 0.24]],
      final: [[81, 0], [84, 0.12], [81, 0.24], [84, 0.36], [81, 0.48], [88, 0.6]],
      record: [[84, 0], [88, 0.07], [91, 0.14], [96, 0.21], [91, 0.28], [96, 0.35]],
      win: [[72, 0], [72, 0.15], [72, 0.3], [76, 0.45], [79, 0.75], [76, 0.95], [79, 1.1], [84, 1.3]],
      lose: [[72, 0], [71, 0.2], [70, 0.4], [69, 0.6]],
    };
    (seqs[kind] || []).forEach(([m, dt], i, a) => tone(mtof(m), t + dt, i === a.length - 1 ? 0.6 : 0.16, 'pulse', 0.16));
  };

  // ---------- música tranquila 8 bits (la "radio" de la cabina cuando no hay internet) ----------
  const BPM = 84, STEP = 60 / BPM / 4;
  const ROOTS = [48, 45, 41, 43, 48, 45, 41, 43];
  const CH = [[0, 4, 7, 11], [0, 3, 7, 10], [0, 4, 7, 11], [0, 4, 7, 10], [0, 4, 7, 11], [0, 3, 7, 10], [0, 4, 7, 9], [0, 4, 7, 10]];
  const MEL = [
    [[0, 76, 4], [6, 74, 2], [8, 72, 6]], [[0, 72, 2], [2, 74, 2], [4, 76, 6], [12, 79, 4]],
    [[0, 77, 6], [8, 76, 4], [12, 72, 4]], [[0, 74, 8], [10, 71, 2], [12, 74, 4]],
    [[0, 76, 4], [4, 79, 4], [8, 84, 6]], [[0, 83, 2], [2, 81, 2], [4, 79, 8], [12, 76, 4]],
    [[0, 77, 4], [4, 76, 2], [6, 74, 2], [8, 72, 8]], [[0, 74, 6], [8, 79, 8]],
  ];
  let step = 0, nextT = 0, timer = null, mode = 'race';
  function schedule() {
    const c = AU.ctx;
    while (nextT < c.currentTime + 0.2) {
      const bar = Math.floor(step / 16) % 8, s = step % 16;
      const root = ROOTS[bar], ch = CH[bar];
      if (s % 4 === 0) tone(mtof(root - 12), nextT, STEP * 3.6, 'triangle', 0.32, music);
      if (s % 2 === 0) tone(mtof(root + 12 + ch[(s / 2) % 4]), nextT, STEP * 1.8, 'pulse', 0.045, music);
      if (s === 0 || s === 10) tone(90, nextT, 0.1, 'sine', 0.35, music, 50);
      if (s % 4 === 2) noise(nextT, 0.04, 0.05, 7000, 'highpass', music);
      if (mode === 'race') for (const [ms, m, l] of MEL[bar]) if (ms === s) tone(mtof(m), nextT, STEP * l * 0.9, 'triangle', 0.16, music);
      nextT += STEP; step++;
    }
  }
  AU.music = function (on, m) {
    if (!AU.ctx) return;
    if (m) mode = m;
    if (on && !timer) { step = 0; nextT = AU.ctx.currentTime + 0.05; timer = setInterval(schedule, 25); }
    if (!on && timer) { clearInterval(timer); timer = null; }
  };
  G.AU = AU;
})(window);
