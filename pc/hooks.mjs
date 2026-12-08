// Las Moiras — instala o quita los hooks http de Cloto en ~/.claude/settings.json (paso 5).
// Uso: node hooks.mjs instalar | quitar | estado
// Solo toca los grupos cuyos hooks apuntan a http://127.0.0.1:5330/hooks/v1/…; todo lo demás queda igual.
// Antes de la primera instalación guarda una copia byte a byte; «quitar» la restaura si el resultado es equivalente.
import { readFileSync, writeFileSync, existsSync, copyFileSync, mkdirSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { pathToFileURL } from 'node:url';

const BASE = 'http://127.0.0.1:5330/hooks/v1/';
const URL_NUESTRA = /^http:\/\/127\.0\.0\.1:5330\/hooks\/v1\/[a-z-]+$/;

// [evento de Claude Code, ruta en Cloto, timeout s, matcher]
export const EVENTOS = [
  ['SessionStart', 'session-start', 5],
  ['SessionEnd', 'session-end', 5],
  ['Notification', 'notification', 5],
  ['Stop', 'stop', 5],
  ['SubagentStart', 'subagent-start', 5],
  ['SubagentStop', 'subagent-stop', 5],
  ['PermissionRequest', 'permission-request', 130],   // Átropos espera hasta 120 s (paso 6)
  ['PostToolUse', 'post-tool-use', 5],
  ['PostToolUseFailure', 'post-tool-use-failure', 5],
  ['PreToolUse', 'pre-tool-use', 5, 'Agent']           // solo para saber la tarea de cada subagente
];

export const esNuestro = (h) => !!h && h.type === 'http' && typeof h.url === 'string' && URL_NUESTRA.test(h.url);
const grupoNuestro = (g) => Array.isArray(g?.hooks) && g.hooks.length > 0 && g.hooks.every(esNuestro);

function grupo(ruta, timeout, matcher) {
  const h = { type: 'http', url: BASE + ruta, timeout, headers: { Authorization: 'Bearer $LASMOIRAS_HOOK_TOKEN' }, allowedEnvVars: ['LASMOIRAS_HOOK_TOKEN'] };
  return matcher ? { matcher, hooks: [h] } : { hooks: [h] };
}

/** Devuelve settings con nuestros hooks (idempotente; los ajenos no se tocan). */
export function instalarEn(settings) {
  const s = quitarDe(settings);
  s.hooks = s.hooks ?? {};
  for (const [evento, ruta, timeout, matcher] of EVENTOS) {
    s.hooks[evento] = [...(s.hooks[evento] ?? []), grupo(ruta, timeout, matcher)];
  }
  return s;
}

/** Devuelve settings sin nuestros hooks; quita eventos y el bloque hooks si quedan vacíos. */
export function quitarDe(settings) {
  const s = JSON.parse(JSON.stringify(settings));
  if (!s.hooks) return s;
  for (const evento of Object.keys(s.hooks)) {
    const resto = (s.hooks[evento] ?? []).filter((g) => !grupoNuestro(g));
    if (resto.length) s.hooks[evento] = resto; else delete s.hooks[evento];
  }
  if (Object.keys(s.hooks).length === 0) delete s.hooks;
  return s;
}

const equivalente = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function main(orden) {
  const ruta = process.env.MOIRAS_SETTINGS || join(homedir(), '.claude', 'settings.json');
  const datos = process.env.LASMOIRAS_DATOS || join(process.env.LOCALAPPDATA || '.', 'LasMoiras');
  const copia = join(datos, 'settings.json.antes-de-moiras');
  const texto = readFileSync(ruta, 'utf8');
  const actual = JSON.parse(texto);
  const escribir = (obj) => { const tmp = ruta + '.moiras.tmp'; writeFileSync(tmp, JSON.stringify(obj, null, 2) + '\n', 'utf8'); renameSync(tmp, ruta); };

  if (orden === 'estado') {
    const n = Object.values(actual.hooks ?? {}).flat().filter(grupoNuestro).length;
    console.log(n ? `Instalados: ${n} hooks de Las Moiras en ${ruta}` : `No hay hooks de Las Moiras en ${ruta}`);
    return 0;
  }
  if (orden === 'instalar') {
    if (!existsSync(copia)) { mkdirSync(datos, { recursive: true }); copyFileSync(ruta, copia); }
    const nuevo = instalarEn(actual);
    if (equivalente(nuevo, actual)) { console.log('Ya estaban instalados; no se cambió nada.'); return 0; }
    escribir(nuevo);
    console.log(`Instalados ${EVENTOS.length} hooks en ${ruta}. Copia previa: ${copia}`);
    return 0;
  }
  if (orden === 'quitar') {
    const limpio = quitarDe(actual);
    if (existsSync(copia) && equivalente(limpio, JSON.parse(readFileSync(copia, 'utf8')))) {
      copyFileSync(copia, ruta);   // REG-03: vuelve byte a byte a como estaba
      console.log(`Quitados. ${ruta} restaurado byte a byte desde la copia.`);
    } else if (!equivalente(limpio, actual)) {
      escribir(limpio);
      console.log(`Quitados (el archivo cambió desde la instalación, así que no se restauró la copia: solo se sacaron los hooks de Las Moiras).`);
    } else console.log('No había hooks de Las Moiras.');
    return 0;
  }
  console.log('Uso: node hooks.mjs instalar | quitar | estado');
  return 2;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) process.exitCode = main(process.argv[2]);
