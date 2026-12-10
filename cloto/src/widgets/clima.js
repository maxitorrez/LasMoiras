// W5 (FR-015, widgets-v1): clima de open-meteo pedido por Cloto. El teléfono nunca sale a la red.
// T-23: host fijo en código, HTTPS, sin seguir redirecciones, respuesta ≤ 256 KiB, solo coordenadas en la URL.
import { readFileSync, writeFileSync, existsSync, mkdirSync, renameSync } from 'node:fs';
import { dirname } from 'node:path';
import { protegerArchivoWindows } from '../almacen/dispositivos.js';

// Ciudad Autónoma de Buenos Aires (elegida por el Señor, widgets-v1 §6)
export const CLIMA_POR_OMISION = Object.freeze({ ciudad: 'Buenos Aires', latitud: -34.6037, longitud: -58.3816, zona: 'America/Argentina/Buenos_Aires' });
const HOST = 'api.open-meteo.com';
const TOPE = 256 * 1024;
const CF = /\p{Cf}|\p{Cc}/u;
const ZONA = /^[A-Za-z_]{1,20}(\/[A-Za-z_+-]{1,30}){0,2}$/;
export const INTERVALO_MS = 15 * 60_000;
export const REINTENTO_MS = 2 * 60_000;

const num = (v, min, max) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;

/** Lee `widgets.json` (solo lectura). Cualquier cosa inválida → Buenos Aires. */
export function leerConfigClima(ruta) {
  let j;
  try { j = JSON.parse(readFileSync(ruta, 'utf8')); } catch { return { ...CLIMA_POR_OMISION }; }
  const c = j?.clima;
  if (!c || typeof c.ciudad !== 'string' || c.ciudad.length < 1 || c.ciudad.length > 40 || CF.test(c.ciudad)
    || !num(c.latitud, -90, 90) || !num(c.longitud, -180, 180)) return { ...CLIMA_POR_OMISION };
  if (c.zona !== undefined && (typeof c.zona !== 'string' || c.zona.length > 40 || !ZONA.test(c.zona))) return { ...CLIMA_POR_OMISION };
  return { ciudad: c.ciudad, latitud: c.latitud, longitud: c.longitud, zona: c.zona ?? CLIMA_POR_OMISION.zona };
}

/** Crea `widgets.json` con CABA y ACL del usuario si no existe; si existe, no lo toca. */
export function asegurarConfigWidgets({ ruta, proteger = protegerArchivoWindows }) {
  if (existsSync(ruta)) return;
  mkdirSync(dirname(ruta), { recursive: true });
  const tmp = ruta + '.tmp';
  writeFileSync(tmp, JSON.stringify({ version: 1, clima: CLIMA_POR_OMISION }, null, 2), 'utf8');
  renameSync(tmp, ruta);
  proteger(ruta);
}

export function urlClima({ latitud, longitud, zona = CLIMA_POR_OMISION.zona }) {
  const u = new URL(`https://${HOST}/v1/forecast`);
  u.searchParams.set('latitude', String(latitud));
  u.searchParams.set('longitude', String(longitud));
  u.searchParams.set('current', 'temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m');
  u.searchParams.set('daily', 'temperature_2m_max,temperature_2m_min');
  u.searchParams.set('forecast_days', '1');
  u.searchParams.set('timezone', zona);
  return u.toString();
}

const WMO = new Map([
  [0, 'Despejado'], [1, 'Mayormente despejado'], [2, 'Parcialmente nublado'], [3, 'Nublado'],
  [45, 'Niebla'], [48, 'Niebla con escarcha'],
  [51, 'Llovizna débil'], [53, 'Llovizna'], [55, 'Llovizna intensa'], [56, 'Llovizna helada'], [57, 'Llovizna helada intensa'],
  [61, 'Lluvia débil'], [63, 'Lluvia'], [65, 'Lluvia intensa'], [66, 'Lluvia helada'], [67, 'Lluvia helada intensa'],
  [71, 'Nieve débil'], [73, 'Nieve'], [75, 'Nieve intensa'], [77, 'Granizo fino'],
  [80, 'Chaparrones débiles'], [81, 'Chaparrones'], [82, 'Chaparrones fuertes'], [85, 'Chaparrones de nieve'], [86, 'Chaparrones de nieve fuertes'],
  [95, 'Tormenta'], [96, 'Tormenta con granizo'], [99, 'Tormenta con granizo fuerte']
]);
export const descripcionClima = (codigo) => WMO.get(codigo) ?? 'Sin descripción';

/** Solo los campos esperados, con tipos exactos; si algo falta, null (sin datos). */
export function interpretarClima(j) {
  const c = j?.current; const d = j?.daily;
  if (!c || !d) return null;
  const temperatura = c.temperature_2m, humedad = c.relative_humidity_2m, codigo = c.weather_code, viento = c.wind_speed_10m;
  const maxima = Array.isArray(d.temperature_2m_max) ? d.temperature_2m_max[0] : undefined;
  const minima = Array.isArray(d.temperature_2m_min) ? d.temperature_2m_min[0] : undefined;
  if (!num(temperatura, -90, 70) || !num(humedad, 0, 100) || !Number.isInteger(codigo) || !num(codigo, 0, 99)
    || !num(viento, 0, 500) || !num(maxima, -90, 70) || !num(minima, -90, 70)) return null;
  return { temperatura, humedad, codigo, descripcion: descripcionClima(codigo), viento, maxima, minima };
}

/** GET real: plazo 5 s, sin redirecciones, tope de tamaño, solo al host fijo. */
export async function obtenerJson(url, { pedir = fetch } = {}) {
  const u = new URL(url);
  if (u.protocol !== 'https:') throw new Error('solo https');
  if (u.host !== HOST) throw new Error('host no permitido');
  const r = await pedir(url, { redirect: 'error', signal: AbortSignal.timeout(5000), headers: { accept: 'application/json' } });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const largo = Number(r.headers.get('content-length'));
  if (Number.isFinite(largo) && largo > TOPE) throw new Error('respuesta demasiado grande');
  const bytes = Buffer.from(await r.arrayBuffer());
  if (bytes.length > TOPE) throw new Error('respuesta demasiado grande');
  return JSON.parse(bytes.toString('utf8'));
}

/**
 * @param {{config: () => object, obtener: (url: string) => Promise<object>, activo: () => boolean, ahora?: () => number}} o
 */
export function crearClima({ config, obtener, activo, ahora = Date.now }) {
  let ultimo = null;   // { ...datos, ts }
  let ciudad = config().ciudad;
  let intento = -Infinity; let fallo = false;
  return {
    /** Llamado cada minuto: consulta solo con teléfono activo, cada 15 min (2 min tras una falla). */
    async tick() {
      if (!activo()) return;
      if (ahora() - intento < (fallo ? REINTENTO_MS : INTERVALO_MS)) return;
      intento = ahora();
      const antes = ultimo;
      await this.actualizar();
      fallo = ultimo === antes;
    },
    async actualizar() {
      if (!activo()) return;
      const cfg = config();
      if (cfg.ciudad !== ciudad) ultimo = null;   // otra ciudad: el dato anterior ya no corresponde
      ciudad = cfg.ciudad;
      try {
        const datos = interpretarClima(await obtener(urlClima(cfg)));
        if (datos) ultimo = { ...datos, ts: ahora() };
      } catch { /* se conserva el último dato con su ts: el teléfono lo marca «viejo» */ }
    },
    dato: () => (ultimo ? { ciudad, ...ultimo } : { ciudad, sinDatos: true })
  };
}
