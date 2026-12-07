// Evalúa redes en segundo plano para que el mapa no se congele.
importScripts('datos/ciudad.js', 'nucleo.js');
const ciu = METRO.prepararCiudad(CIUDAD);
onmessage = (m) => {
  const { id, red, fecha, op } = m.data;
  const t = Date.now();
  const ev = METRO.resumirEval(METRO.evaluar(ciu, red, fecha, op || {}));
  ev.ms = Date.now() - t;
  postMessage({ id, ev });
};
