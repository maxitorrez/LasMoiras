// Catálogo de acciones (BR-001, T-06; acciones-v1 §1). Única fuente: %LOCALAPPDATA%\LasMoiras\acciones.json.
import { readFileSync, writeFileSync, statSync, lstatSync, existsSync, mkdirSync, renameSync } from 'node:fs';
import { dirname, isAbsolute, join, basename } from 'node:path';
import { protegerArchivoWindows } from '../almacen/dispositivos.js';

export const ID_ACCION = /^[a-z0-9][a-z0-9.-]{0,39}$/;
export const TECLAS = Object.freeze({
  'media.play': 179, 'media.siguiente': 176, 'media.anterior': 177, 'vol.mas': 175, 'vol.menos': 174, 'vol.silencio': 173
});
export const AUDIO = Object.freeze(['mic.alternar']);
const TOPE = 40;
const ICONO = /^i-[a-z0-9-]{1,30}$/;
// Controles (Cc), Unicode de formato (Cf: bidi, ancho cero) y separadores de línea y párrafo.
// Por clases, no por escapes: un editor que convierte escapes a caracteres rompería la expresión.
export const TEXTO_PROHIBIDO = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u;
const URL_OK = /^https?:\/\/[^\s"'^<>`\\]+$/i;

const COMUNES = ['id', 'etiqueta', 'icono', 'tipo', 'riesgo', 'grupo'];
const GRUPOS = ['botonera', 'panel'];
export const MIGRACION_PANEL = 'panel-1';
export const MIGRACION_LOGOS = 'panel-2';
const MIGRACIONES = Object.freeze([MIGRACION_PANEL, MIGRACION_LOGOS]);
const PROPIOS = { tecla: ['tecla'], audio: ['audio'], url: ['url'], programa: ['programa', 'argumentos', 'logo'] };

export const CATALOGO_INICIAL = Object.freeze({
  version: 1,
  acciones: [
    { id: 'media.play', etiqueta: 'Play/pausa', icono: 'i-play', tipo: 'tecla', tecla: 'media.play' },
    { id: 'media.siguiente', etiqueta: 'Siguiente', icono: 'i-sig', tipo: 'tecla', tecla: 'media.siguiente' },
    { id: 'vol.menos', etiqueta: 'Volumen −', icono: 'i-vol-menos', tipo: 'tecla', tecla: 'vol.menos' },
    { id: 'vol.mas', etiqueta: 'Volumen +', icono: 'i-vol-mas', tipo: 'tecla', tecla: 'vol.mas' },
    { id: 'mic', etiqueta: 'Silenciar mic', icono: 'i-mic', tipo: 'audio', audio: 'mic.alternar' },
    { id: 'web', etiqueta: 'Navegador', icono: 'i-web', tipo: 'url', url: 'https://www.google.com' }
  ]
});

const texto = (x, max) => typeof x === 'string' && x.length >= 1 && x.length <= max && !TEXTO_PROHIBIDO.test(x);

/** Alias de aplicación de Windows (p. ej. wt.exe): Node lo ve como enlace, no como archivo; Windows lo ejecuta. Solo en esa carpeta. */
function esAlias(p, env = process.env) {
  if (!env.LOCALAPPDATA) return false;
  const carpeta = join(env.LOCALAPPDATA, 'Microsoft', 'WindowsApps');
  if (dirname(p).toLowerCase() !== carpeta.toLowerCase()) return false;
  try { return lstatSync(p).isSymbolicLink(); } catch { return false; }
}

export function programaValido(p) {
  if (typeof p !== 'string' || !isAbsolute(p) || p.startsWith('\\\\') || p.startsWith('//')) return false;
  if (p.split(/[\\/]/).includes('..')) return false;
  if (!/\.exe$/i.test(p) || TEXTO_PROHIBIDO.test(p)) return false;
  try { if (statSync(p).isFile()) return true; } catch { /* puede ser un alias */ }
  return esAlias(p);
}

/** Logo de un atajo (panel-v1 §5): .exe/.ico/.png absoluto que existe; sin UNC ni «..». */
function logoValido(p) {
  if (typeof p !== 'string' || !isAbsolute(p) || p.startsWith('\\\\') || p.startsWith('//')) return false;
  if (p.split(/[\\/]/).includes('..') || !/\.(exe|ico|png)$/i.test(p) || TEXTO_PROHIBIDO.test(p)) return false;
  try { return statSync(p).isFile(); } catch { return false; }
}

/** Atajos iniciales del Panel (D-007; panel-v1 §1): solo los que existen en esta PC. */
export function atajosPanel(env = process.env, existe = (r) => existsSync(r) || esAlias(r, env)) {
  const wt = join(env.LOCALAPPDATA ?? '', 'Microsoft', 'WindowsApps', 'wt.exe');
  const claude = join(env.USERPROFILE ?? '', '.local', 'bin', 'claude.exe');
  const ps = join(env.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const lista = [
    { id: 'vscode', etiqueta: 'VS Code', icono: 'i-code', programa: join(env.LOCALAPPDATA ?? '', 'Programs', 'Microsoft VS Code', 'Code.exe'), argumentos: [] },
    { id: 'claude', etiqueta: 'Claude Code', icono: 'i-claude', programa: wt, argumentos: ['-d', 'P:\\Desarrollos', claude], requiere: claude },
    { id: 'powershell', etiqueta: 'PowerShell', icono: 'i-terminal', programa: wt, argumentos: ['-d', 'P:\\Desarrollos', ps], requiere: ps },
    { id: 'obsidian', etiqueta: 'Obsidian', icono: 'i-nota', programa: join(env.LOCALAPPDATA ?? '', 'Programs', 'Obsidian', 'Obsidian.exe'), argumentos: [] },
    // ollama app.exe no trae iconos embebidos: su logo es app.ico de la misma carpeta (panel-v1 §5)
    { id: 'ollama', etiqueta: 'Ollama', icono: 'i-modelo', programa: join(env.LOCALAPPDATA ?? '', 'Programs', 'Ollama', 'ollama app.exe'), argumentos: [], logoSi: join(env.LOCALAPPDATA ?? '', 'Programs', 'Ollama', 'app.ico') },
    { id: 'chrome', etiqueta: 'Chrome', icono: 'i-web', programa: join(env.ProgramFiles ?? 'C:\\Program Files', 'Google', 'Chrome', 'Application', 'chrome.exe'), argumentos: [] }
  ];
  return lista
    .filter((a) => existe(a.programa) && (!a.requiere || existe(a.requiere)))
    .map(({ requiere, logoSi, ...a }) => ({ ...a, ...(logoSi && existe(logoSi) ? { logo: logoSi } : {}), tipo: 'programa', grupo: 'panel' }));
}

/** Devuelve el motivo por el que la acción es inválida, o null si sirve. */
function motivo(a) {
  if (a === null || typeof a !== 'object' || Array.isArray(a)) return 'no es un objeto';
  if (typeof a.id !== 'string' || !ID_ACCION.test(a.id)) return 'id inválido';
  if (!Object.hasOwn(PROPIOS, a.tipo)) return 'tipo desconocido';
  const permitidos = new Set([...COMUNES, ...PROPIOS[a.tipo]]);
  const extra = Object.keys(a).find((k) => !permitidos.has(k));
  if (extra) return `campo no permitido «${extra.slice(0, 20)}»`;
  if (!texto(a.etiqueta, 24)) return 'etiqueta inválida';
  if (typeof a.icono !== 'string' || !ICONO.test(a.icono)) return 'icono inválido';
  if (a.riesgo !== undefined && a.riesgo !== 'normal' && a.riesgo !== 'alto') return 'riesgo inválido';
  if (a.grupo !== undefined && !GRUPOS.includes(a.grupo)) return 'grupo inválido';
  if (a.tipo === 'tecla' && !Object.hasOwn(TECLAS, a.tecla)) return 'tecla desconocida';
  if (a.tipo === 'audio' && !AUDIO.includes(a.audio)) return 'audio desconocido';
  if (a.tipo === 'url' && !(typeof a.url === 'string' && a.url.length <= 300 && URL_OK.test(a.url) && !/%00/.test(a.url) && !TEXTO_PROHIBIDO.test(a.url))) return 'url inválida';
  if (a.tipo === 'programa') {
    if (!programaValido(a.programa)) return 'programa inválido';
    const args = a.argumentos ?? [];
    if (!Array.isArray(args) || args.length > 10 || !args.every((x) => typeof x === 'string' && x.length <= 200 && !x.includes('"') && !TEXTO_PROHIBIDO.test(x))) return 'argumentos inválidos';
    if (a.logo !== undefined && !logoValido(a.logo)) return 'logo inválido';
  }
  return null;
}

/** Valida el catálogo. Una acción inválida se descarta sola; una forma general inválida da acciones: null. */
export function validarCatalogo(datos) {
  const formaOk = datos !== null && typeof datos === 'object' && !Array.isArray(datos) && datos.version === 1 && Array.isArray(datos.acciones)
    && Object.keys(datos).every((k) => ['version', 'acciones', 'migraciones'].includes(k))
    && (datos.migraciones === undefined || (Array.isArray(datos.migraciones) && datos.migraciones.length <= 20 && datos.migraciones.every((m) => typeof m === 'string')));
  if (!formaOk) {
    return { acciones: null, avisos: ['catálogo inválido: se espera {version: 1, acciones: [...], migraciones?: [...]}'] };
  }
  const acciones = []; const avisos = []; const vistos = new Set();
  for (const [i, a] of datos.acciones.entries()) {
    const m = motivo(a) ?? (vistos.has(a.id) ? 'id repetido' : null);
    if (m) { avisos.push(`acción ${i + 1}: ${m}`); continue; }
    if (acciones.length >= TOPE) { avisos.push(`más de ${TOPE} acciones: se ignoran las siguientes`); break; }
    vistos.add(a.id);
    const n = { id: a.id, etiqueta: a.etiqueta, icono: a.icono, tipo: a.tipo, riesgo: a.riesgo ?? 'normal', grupo: a.grupo ?? 'botonera' };
    if (a.tipo === 'tecla') n.tecla = a.tecla;
    if (a.tipo === 'audio') n.audio = a.audio;
    if (a.tipo === 'url') n.url = a.url;
    if (a.tipo === 'programa') { n.programa = a.programa; n.argumentos = Object.freeze([...(a.argumentos ?? [])]); if (a.logo !== undefined) n.logo = a.logo; }
    acciones.push(Object.freeze(n));
  }
  return { acciones, avisos };
}

/** Catálogo en disco: lo crea si falta, lo relee al cambiar la fecha y conserva el último válido. */
export function crearCatalogo({ ruta, atajos = atajosPanel(), proteger = protegerArchivoWindows, avisar = () => {} }) {
  let vigente = []; let marca = null;

  function escribir(datos) {
    mkdirSync(dirname(ruta), { recursive: true });
    const tmp = ruta + '.tmp';
    writeFileSync(tmp, JSON.stringify(datos, null, 2), 'utf8');
    renameSync(tmp, ruta);
    if (proteger(ruta) === false) avisar('no se pudo restringir el acceso a ' + basename(ruta));
  }
  const crearInicial = () => escribir({ ...CATALOGO_INICIAL, acciones: [...CATALOGO_INICIAL.acciones, ...atajos], migraciones: [...MIGRACIONES] });

  const PASOS = {
    /** panel-1: un catálogo válido anterior al Panel recibe los atajos una sola vez (panel-v1 §1). */
    [MIGRACION_PANEL]: (acciones) => {
      const ids = new Set(acciones.map((a) => a?.id));
      return [...acciones, ...atajos.filter((a) => !ids.has(a.id))];
    },
    /** panel-2: el atajo inicial sin logo recibe el suyo, solo si su programa sigue siendo el inicial (panel-v1 §5). */
    [MIGRACION_LOGOS]: (acciones) => acciones.map((a) => {
      const inicial = atajos.find((x) => x.id === a?.id);
      return inicial?.logo && a.logo === undefined && a.tipo === 'programa' && a.programa === inicial.programa ? { ...a, logo: inicial.logo } : a;
    })
  };
  const pendientes = (datos) => MIGRACIONES.filter((m) => !(datos.migraciones ?? []).includes(m));

  /** Aplica una sola vez, en orden, las migraciones que falten; lo que el Señor cambie después manda. */
  function migrar(datos) {
    const faltan = pendientes(datos);
    let acciones = datos.acciones;
    for (const m of faltan) acciones = PASOS[m](acciones);
    const nuevo = { ...datos, acciones, migraciones: [...(datos.migraciones ?? []), ...faltan] };
    escribir(nuevo);
    avisar('acciones.json: migraciones aplicadas: ' + faltan.join(', '));
    return nuevo;
  }

  function lista() {
    try {
      if (!existsSync(ruta)) crearInicial();
      const st = statSync(ruta);
      const m = `${st.mtimeMs}:${st.size}`;
      if (m !== marca) {
        marca = m;
        let datos;
        try { datos = JSON.parse(readFileSync(ruta, 'utf8')); } catch { datos = null; }
        let r = validarCatalogo(datos);
        if (r.acciones !== null && pendientes(datos).length) {
          r = validarCatalogo(migrar(datos));
          const st2 = statSync(ruta); marca = `${st2.mtimeMs}:${st2.size}`;
        }
        if (r.acciones === null) avisar('acciones.json inválido: se sigue con el último catálogo válido');
        else { vigente = r.acciones; for (const a of r.avisos) avisar('acciones.json: ' + a); }
      }
    } catch (e) { avisar('no se pudo leer acciones.json: ' + e.message); }
    return vigente;
  }
  return { lista };
}
