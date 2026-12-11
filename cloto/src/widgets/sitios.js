// W7 (FR-017, widgets-v1 §5c): estado de los servidores de Desarrollos (puerto en 127.0.0.1) y de los sitios
// publicados de widgets.json. T-23: solo https a un host con nombre, sin seguir redirecciones, plazo de 5 s.
import { readFileSync } from 'node:fs';
import { lookup } from 'node:dns/promises';

// Elegido por el Señor (2026-12-10): solo el Portfolio publicado
export const SITIOS_POR_OMISION = Object.freeze([Object.freeze({ nombre: 'Portfolio publicado', url: 'https://maxitorrez.github.io/' })]);
const TOPE_SITIOS = 10;
const PLAZO_MS = 5000;
export const INTERVALO_MS = 30_000;   // AC-035: con el tick de 5 s y el sondeo de 10 s del teléfono queda < 1 min
const PROHIBIDO = /[\p{Cc}\p{Cf}]/u;

/** https a un host con nombre de dominio; nada local, sin credenciales ni puerto propio. */
export function urlSitioValida(texto) {
  if (typeof texto !== 'string' || texto.length > 300) return false;
  let u;
  try { u = new URL(texto); } catch { return false; }
  if (u.protocol !== 'https:' || u.username || u.password || u.port) return false;
  const h = u.hostname.toLowerCase();
  if (!/^[a-z0-9.-]+$/.test(h) || !h.includes('.') || h.endsWith('.')) return false;   // R10-5: «localhost.»
  if (h === 'localhost' || h.endsWith('.localhost') || /^\d{1,3}(\.\d{1,3}){3}$/.test(h)) return false;
  if (LOCALES.some((s) => h.endsWith(s))) return false;
  return true;
}
// R10-5 (revisión T-27): sufijos de red local o privada
const LOCALES = ['.local', '.lan', '.internal', '.corp', '.home', '.home.arpa', '.intranet', '.private'];

/** R10-5: ¿una dirección IP es de bucle, privada, enlace local, CGNAT o sin especificar? */
export function direccionLocal(ip) {
  let a = String(ip).toLowerCase();
  const m4 = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(a); if (m4) a = m4[1];
  const p = a.split('.').map(Number);
  if (p.length === 4 && p.every((x) => Number.isInteger(x) && x >= 0 && x <= 255)) {
    return p[0] === 0 || p[0] === 10 || p[0] === 127 || (p[0] === 169 && p[1] === 254) || (p[0] === 172 && p[1] >= 16 && p[1] <= 31)
      || (p[0] === 192 && p[1] === 168) || (p[0] === 100 && p[1] >= 64 && p[1] <= 127) || p[0] >= 224;
  }
  if (!a.includes(':')) return true;   // ni IPv4 ni IPv6: ante la duda, local
  return a === '::' || a === '::1' || /^fe[89ab]/.test(a) || /^f[cd]/.test(a) || /^ff/.test(a);
}
const resolverDns = (host) => lookup(host, { all: true, verbatim: true });

/** `sitios` de widgets.json (solo lectura). Sin la clave o ilegible → por omisión; entradas inválidas se descartan. */
export function leerSitios(ruta) {
  let j;
  try { j = JSON.parse(readFileSync(ruta, 'utf8')); } catch { return SITIOS_POR_OMISION.map((s) => ({ ...s })); }
  if (!j || !Array.isArray(j.sitios)) return SITIOS_POR_OMISION.map((s) => ({ ...s }));
  const lista = [];
  for (const s of j.sitios) {
    if (lista.length >= TOPE_SITIOS) break;
    if (!s || typeof s.nombre !== 'string' || s.nombre.length < 1 || s.nombre.length > 40 || PROHIBIDO.test(s.nombre) || !urlSitioValida(s.url)) continue;
    lista.push({ nombre: s.nombre, url: s.url });
  }
  return lista;
}

/** Un sondeo: HEAD (GET si contesta 405), sin seguir redirecciones; < 400 = arriba. */
export async function sondearWeb(url, { pedir = fetch, ahora = Date.now, resolver = resolverDns } = {}) {
  if (!urlSitioValida(url)) return { estado: 'caido', codigo: null, ms: null };
  const t0 = ahora();
  try {
    // R10-5: un nombre público que resuelve a la red local (p. ej. *.nip.io) no se pide. Riesgo residual: fetch
    // vuelve a resolver (rebinding de DNS); el daño posible es un HEAD al 443 local y al teléfono solo llega el estado.
    const dirs = await resolver(new URL(url).hostname);
    if (!Array.isArray(dirs) || !dirs.length || dirs.some((d) => direccionLocal(d?.address))) return { estado: 'caido', codigo: null, ms: null };
    let r = await pedir(url, { method: 'HEAD', redirect: 'manual', signal: AbortSignal.timeout(PLAZO_MS) });
    if (r.status === 405) r = await pedir(url, { method: 'GET', redirect: 'manual', signal: AbortSignal.timeout(PLAZO_MS) });
    try { await r.body?.cancel?.(); } catch { /* el cuerpo no se lee */ }
    return { estado: r.status < 400 ? 'arriba' : 'caido', codigo: r.status, ms: ahora() - t0 };
  } catch {
    return { estado: 'caido', codigo: null, ms: null };
  }
}

/**
 * @param {object} o
 * @param {() => Record<string, {puerto: number}>} o.servidores   servidores.json validado
 * @param {() => {nombre: string, url: string}[]} o.web
 */
export function crearSitios({ servidores, web, puertoAbierto, sondear = (u) => sondearWeb(u), activo, ahora = Date.now, intervaloMs = INTERVALO_MS }) {
  let dato = { sinDatos: true }; let ultimo = -Infinity;
  return {
    async tick() {
      if (!activo() || ahora() - ultimo < intervaloMs) return;
      ultimo = ahora();
      const sitios = [];
      for (const [nombre, s] of Object.entries(servidores() ?? {})) {
        sitios.push({ nombre, tipo: 'local', puerto: s.puerto, estado: (await puertoAbierto(s.puerto)) ? 'arriba' : 'caido' });
      }
      for (const s of web()) {
        const r = await sondear(s.url);
        sitios.push({ nombre: s.nombre, tipo: 'web', host: new URL(s.url).hostname, estado: r.estado, codigo: r.codigo, ms: r.ms });
      }
      dato = { sitios, ts: ultimo };
    },
    dato: () => dato
  };
}
