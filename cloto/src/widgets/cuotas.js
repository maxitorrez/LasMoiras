// W1 (FR-011, widgets-v1): cuotas de Claude. Claude Code las entrega solo a la línea de estado
// (`rate_limits.five_hour/seven_day`: used_percentage 0-100, resets_at en epoch s; Pro/Max/Ultra, tras la
// primera respuesta). El script pc/linea-estado.mjs guarda solo esos números; Cloto los lee para el teléfono.
import { readFileSync, writeFileSync, mkdirSync, renameSync } from 'node:fs';
import { dirname } from 'node:path';

const MAX_MS = 8.64e15;
const porcentaje = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 100;
const instante = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= MAX_MS;

function ventana(v) {
  if (!v || typeof v !== 'object' || !porcentaje(v.used_percentage) || !instante(v.resets_at) || v.resets_at * 1000 > MAX_MS) return null;
  return { usado: v.used_percentage, reinicia: v.resets_at * 1000 };
}

/** Del JSON de la línea de estado: { cinco?, siete?, ts } o null si no hay ninguna ventana válida. */
export function extraerCuotas(entrada, ahora = Date.now()) {
  const rl = entrada && typeof entrada === 'object' ? entrada.rate_limits : null;
  if (!rl || typeof rl !== 'object') return null;
  const cinco = ventana(rl.five_hour), siete = ventana(rl.seven_day);
  if (!cinco && !siete) return null;
  return { ...(cinco ? { cinco } : {}), ...(siete ? { siete } : {}), ts: ahora };
}

const limpio = (s) => String(s).replace(/[\p{Cc}\p{Cf}]/gu, '').slice(0, 40);

/** Texto de la línea de estado: modelo · cuotas · contexto. Nunca tira error. */
export function textoLinea(entrada) {
  try {
    if (!entrada || typeof entrada !== 'object') return 'Claude';
    const partes = [limpio(entrada.model?.display_name ?? entrada.model?.id ?? 'Claude') || 'Claude'];
    const c = extraerCuotas(entrada, 0);
    if (c?.cinco) partes.push(`5h ${Math.round(c.cinco.usado)}%`);
    if (c?.siete) partes.push(`7d ${Math.round(c.siete.usado)}%`);
    const u = entrada.context_window?.current_usage;
    if (u && typeof u === 'object') {
      const total = [u.input_tokens, u.cache_creation_input_tokens, u.cache_read_input_tokens].reduce((a, x) => a + (Number.isInteger(x) && x >= 0 ? x : 0), 0);
      if (total > 0) partes.push(`contexto ${Math.round(total / 1000)}k`);
    }
    return partes.join(' · ');
  } catch { return 'Claude'; }
}

/** Escritura atómica; null no toca el archivo (se conserva el último dato válido). */
export function guardarCuotas(ruta, cuotas) {
  if (!cuotas) return;
  mkdirSync(dirname(ruta), { recursive: true });
  const tmp = ruta + '.' + process.pid + '.tmp';
  writeFileSync(tmp, JSON.stringify(cuotas), 'utf8');
  renameSync(tmp, ruta);
}

/** Para el teléfono: ventanas válidas y no vencidas; si no queda ninguna, { sinDatos: true }. */
export function leerCuotas(ruta, ahora = Date.now()) {
  let d;
  try { d = JSON.parse(readFileSync(ruta, 'utf8')); } catch { return { sinDatos: true }; }
  const vale = (v) => v && typeof v === 'object' && porcentaje(v.usado) && instante(v.reinicia) && v.reinicia > ahora;
  const r = {};
  if (vale(d?.cinco)) r.cinco = { usado: d.cinco.usado, reinicia: d.cinco.reinicia };
  if (vale(d?.siete)) r.siete = { usado: d.siete.usado, reinicia: d.siete.reinicia };
  if (!r.cinco && !r.siete) return { sinDatos: true };
  return { ...r, ts: instante(d.ts) ? d.ts : null };
}
