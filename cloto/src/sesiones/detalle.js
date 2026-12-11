// W2 (FR-012, widgets-v1, T-24): detalle de una sesión de Claude Code leído del final de su transcript.
// Solo modelo y tokens del último mensaje del asistente principal; nunca texto de la conversación.
import { openSync, readSync, fstatSync, closeSync, realpathSync, lstatSync } from 'node:fs';
import { isAbsolute, join, normalize, sep } from 'node:path';
import { homedir } from 'node:os';

const COLA = 256 * 1024;
const MODELO = /^[a-z0-9][a-z0-9._-]{0,79}$/;
export const PROYECTOS = join(homedir(), '.claude', 'projects');

const entero = (v) => (Number.isInteger(v) && v >= 0 ? v : null);

/** La ruta del hook vale solo si es un .jsonl real dentro de `.claude\projects` (sin enlaces que salgan). */
export function rutaTranscriptValida(ruta, { proyectos = PROYECTOS } = {}) {
  if (typeof ruta !== 'string' || ruta.length > 1024 || ruta.includes('\0') || !isAbsolute(ruta) || ruta.startsWith('\\\\')) return null;
  if (!ruta.toLowerCase().endsWith('.jsonl')) return null;
  const n = normalize(ruta);
  try {
    const base = realpathSync(proyectos);
    if (lstatSync(n).isSymbolicLink()) return null;
    const real = realpathSync(n);
    if (!real.toLowerCase().startsWith(base.toLowerCase() + sep)) return null;
    return n;
  } catch { return null; }
}

/** R10-9 (revisión T-27): revalida la ruta justo antes de leer (entre el hook y la lectura pudo cambiar). */
export function detalleSeguro(ruta, op) {
  const v = rutaTranscriptValida(ruta, op);
  return v ? leerDetalle(v) : null;
}

/** Lee los últimos 256 KiB y devuelve { modelo, contexto, salida, ts } del último mensaje del asistente principal, o null. */
export function leerDetalle(ruta) {
  let texto;
  try {
    const fd = openSync(ruta, 'r');
    try {
      const n = fstatSync(fd).size; const largo = Math.min(n, COLA);
      const b = Buffer.alloc(largo); readSync(fd, b, 0, largo, n - largo);
      texto = b.toString('utf8');
      if (n > COLA) texto = texto.slice(texto.indexOf('\n') + 1);   // la primera línea puede estar cortada
    } finally { closeSync(fd); }
  } catch { return null; }
  const lineas = texto.split('\n');
  for (let i = lineas.length - 1; i >= 0; i--) {
    if (!lineas[i].includes('"assistant"')) continue;
    let x; try { x = JSON.parse(lineas[i]); } catch { continue; }
    if (x?.type !== 'assistant' || x.isSidechain === true) continue;
    const m = x.message; const u = m?.usage;
    if (typeof m?.model !== 'string' || !MODELO.test(m.model) || !u || typeof u !== 'object') return null;
    const partes = [u.input_tokens, u.cache_creation_input_tokens ?? 0, u.cache_read_input_tokens ?? 0].map(entero);
    const salida = entero(u.output_tokens);
    if (partes.includes(null) || salida === null) return null;
    const ts = Date.parse(x.timestamp);
    return { modelo: m.model, contexto: partes[0] + partes[1] + partes[2], salida, ts: Number.isFinite(ts) ? ts : null };
  }
  return null;
}
