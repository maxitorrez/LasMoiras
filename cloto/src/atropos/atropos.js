// FR-005 / FR-006: Átropos. Ciclo de vida de un permiso de Claude Code (PermissionRequest) y decisión desde el teléfono.
// Dominio puro: reloj, temporizador y generador de ids se inyectan. Todo vive en memoria (BR-004): al reiniciar Cloto
// los permisos mueren y la terminal decide. La respuesta al hook solo puede llevar allow/deny (ADR-005): jamás
// `updatedInput`, `updatedPermissions` ni `interrupt`.
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { enmascarar } from '../registro/registro.js';
import { clasificar } from './riesgo.js';

export const VIGENCIA_MS = 120_000;        // el hook espera 120 s (el timeout instalado es 130 s)
export const CONFIRMACION_MS = 5_000;      // vigencia del token del segundo toque (BR-005)
export const TOPE_PERMISOS = 20;           // permisos abiertos a la vez; de ahí en más decide la terminal
export const OLVIDO_MS = 10 * 60_000;      // un permiso cerrado se recuerda 10 min (decisión repetida → ya-respondido)
const TOPE_CERRADOS = 200;
const TOPE_DETALLE = 4000;
const TOPE_LOG = 300;

const RESPUESTA = (decision) => ({ hookSpecificOutput: { hookEventName: 'PermissionRequest', decision } });
const ALLOW = () => RESPUESTA({ behavior: 'allow' });
const DENY = () => RESPUESTA({ behavior: 'deny', message: 'Denegado desde el teléfono (Las Moiras)' });

const esObjeto = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const cadena = (x) => (typeof x === 'string' && x.length > 0 && x.length <= 200 ? x : null);
const id128 = () => randomBytes(16).toString('base64url');

/** JSON con las claves ordenadas: dos entradas iguales dan el mismo texto sin importar el orden. */
function canonico(v) {
  if (Array.isArray(v)) return '[' + v.map(canonico).join(',') + ']';
  if (esObjeto(v)) return '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + canonico(v[k])).join(',') + '}';
  return JSON.stringify(v) ?? 'null';
}

function carpeta(cwd) {
  if (typeof cwd !== 'string') return '(sin carpeta)';
  const ultima = cwd.split(/[\\/]+/).filter(Boolean).at(-1) ?? '';
  return enmascarar(ultima).slice(0, 60) || '(sin carpeta)';
}

/** Enmascara primero y recorta después (un secreto cortado a medias ya no se reconocería). */
function recortado(t) {
  const m = enmascarar(t);
  return m.length > TOPE_DETALLE ? m.slice(0, TOPE_DETALLE) + `… (recortado: ${m.length - TOPE_DETALLE} caracteres más)` : m;
}
const par = (e) => `${typeof e?.old_string === 'string' ? e.old_string : ''}\n→\n${typeof e?.new_string === 'string' ? e.new_string : ''}`;

/** §3 del contrato: lo que ve el Señor para decidir. */
function detalleDe(herramienta, entrada) {
  const i = esObjeto(entrada) ? entrada : {};
  if (herramienta === 'Bash' || herramienta === 'PowerShell') {
    return typeof i.command === 'string' ? enmascarar(i.command) : recortado(JSON.stringify(entrada) ?? '');   // el comando va completo (T-09)
  }
  if (['Write', 'Edit', 'MultiEdit', 'NotebookEdit'].includes(herramienta)) {
    const ruta = i.file_path ?? i.notebook_path ?? i.path;
    const r = typeof ruta === 'string' ? enmascarar(ruta) : '(sin ruta)';
    let cambio = '';
    if (herramienta === 'Write') cambio = typeof i.content === 'string' ? i.content : '';
    else if (herramienta === 'Edit') cambio = par(i);
    else if (herramienta === 'MultiEdit') cambio = Array.isArray(i.edits) ? i.edits.map(par).join('\n---\n') : '';
    else cambio = typeof i.new_source === 'string' ? i.new_source : '';
    return cambio === '' ? r : r + '\n' + recortado(cambio);
  }
  return recortado(`${herramienta} ${JSON.stringify(entrada) ?? ''}`.trim());
}

const igual = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };

/**
 * @param {object} o
 * @param {() => number} [o.ahora]
 * @param {(fn: Function, ms: number) => (() => void)} [o.programar]  devuelve la función que cancela
 * @param {{anotar: Function}} [o.registro]
 * @param {() => string} [o.aleatorio]  ids y tokens (128 bits)
 */
export function crearAtropos({
  ahora = Date.now,
  programar = (fn, ms) => { const t = setTimeout(fn, ms); t.unref?.(); return () => clearTimeout(t); },
  registro = { anotar() {} },
  aleatorio = id128
} = {}) {
  const permisos = new Map();   // id → permiso (pendiente o cerrado, para responder «ya-respondido»)

  function anotar(p, resultado, dispositivo = null) {
    registro.anotar({ tipo: 'permiso', dispositivo, detalle: `${p.id} ${p.herramienta} ${p.riesgo}: ${p.resumen}`.slice(0, TOPE_LOG + 80), resultado });
  }

  function finalizar(p, estado, respuesta, resultado, dispositivo = null) {
    p.cancelar?.(); p.cancelar = null;
    p.estado = estado; p.cerradoEn = ahora(); p.token = null;
    const resolver = p.resolver; p.resolver = null;
    anotar(p, resultado, dispositivo);
    p.detalle = '';   // ya no hace falta en memoria
    resolver?.(respuesta);
  }

  function olvidar() {
    const t = ahora();
    const cerrados = [];
    for (const [id, p] of permisos) {
      if (p.estado === 'pendiente') continue;
      if (t - p.cerradoEn >= OLVIDO_MS) permisos.delete(id); else cerrados.push([id, p]);
    }
    cerrados.sort((a, b) => a[1].cerradoEn - b[1].cerradoEn);
    while (cerrados.length > TOPE_CERRADOS) permisos.delete(cerrados.shift()[0]);
  }

  const abiertos = () => [...permisos.values()].filter((p) => p.estado === 'pendiente');
  const vencer = (p) => { if (p.estado === 'pendiente') finalizar(p, 'vencido', null, 'vencido'); };

  function abrir(cuerpo, ctx) {
    if (!esObjeto(cuerpo) || !cadena(cuerpo.session_id) || typeof cuerpo.tool_name !== 'string' || !cuerpo.tool_name) return null;
    olvidar();
    if (abiertos().length >= TOPE_PERMISOS) return null;
    const { riesgo, motivos } = clasificar(cuerpo);
    const detalle = detalleDe(cuerpo.tool_name, cuerpo.tool_input);
    const t = ahora();
    const p = {
      id: aleatorio(), sesion: cuerpo.session_id, proyecto: carpeta(cuerpo.cwd), herramienta: cuerpo.tool_name.slice(0, 100), detalle, riesgo, motivos,
      creado: t, vence: t + VIGENCIA_MS, estado: 'pendiente', canon: canonico(cuerpo.tool_input), resumen: detalle.replace(/\s+/g, ' ').slice(0, TOPE_LOG),
      token: null, tokenVence: 0, resolver: null, cancelar: null, cerradoEn: null
    };
    permisos.set(p.id, p);
    const promesa = new Promise((resolve) => { p.resolver = resolve; });
    p.cancelar = programar(() => vencer(p), VIGENCIA_MS);
    ctx?.alCerrar?.(() => { if (p.estado === 'pendiente') finalizar(p, 'cerrado', null, 'conexion-cerrada'); });
    return promesa;
  }

  function cerrarPorTerminal(sesion, coincide) {
    for (const p of abiertos()) if (p.sesion === sesion && coincide(p)) finalizar(p, 'cerrado', null, 'cerrado-por-terminal');
  }

  /** Eventos de hook: abre permisos y cierra los que la terminal ya resolvió. Devuelve null o una promesa con la respuesta al hook. */
  function alHook(evento, cuerpo, ctx) {
    if (evento === 'permission-request') return abrir(cuerpo, ctx);
    if (!esObjeto(cuerpo) || !cadena(cuerpo.session_id)) return null;
    if (evento === 'post-tool-use' || evento === 'post-tool-use-failure') {
      const canon = canonico(cuerpo.tool_input);
      cerrarPorTerminal(cuerpo.session_id, (p) => p.herramienta === cuerpo.tool_name?.slice?.(0, 100) && p.canon === canon);
    } else if (evento === 'stop' || evento === 'session-end') {
      cerrarPorTerminal(cuerpo.session_id, () => true);
    }
    return null;
  }

  function pendientes() {
    olvidar();
    const t = ahora();
    return abiertos().filter((p) => t < p.vence)
      .sort((a, b) => a.creado - b.creado)
      .map(({ id, sesion, proyecto, herramienta, detalle, riesgo, motivos, creado, vence }) => ({ id, sesion, proyecto, herramienta, detalle, riesgo, motivos: [...motivos], creado, vence }));
  }

  const invalida = () => ({ status: 400, cuerpo: { error: 'decision-invalida' } });
  const aplicado = () => ({ status: 200, cuerpo: { resultado: 'aplicado' } });

  /** §4 del contrato. Nunca lanza. */
  function decidir(id, cuerpo, dispositivo = null) {
    if (!esObjeto(cuerpo) || !Object.keys(cuerpo).every((k) => k === 'decision' || k === 'confirmacion')) return invalida();
    if (cuerpo.decision !== 'aprobar' && cuerpo.decision !== 'denegar') return invalida();
    if (cuerpo.confirmacion !== undefined && typeof cuerpo.confirmacion !== 'string') return invalida();
    olvidar();
    const p = typeof id === 'string' ? permisos.get(id) : undefined;
    if (!p) return { status: 404, cuerpo: { error: 'no-encontrado' } };
    if (p.estado === 'vencido') return { status: 409, cuerpo: { error: 'vencido' } };
    if (p.estado !== 'pendiente') return { status: 200, cuerpo: { resultado: 'ya-respondido' } };
    if (ahora() >= p.vence) { vencer(p); return { status: 409, cuerpo: { error: 'vencido' } }; }

    if (cuerpo.decision === 'denegar') { finalizar(p, 'denegado', DENY(), 'denegado', dispositivo); return aplicado(); }
    if (p.riesgo === 'alto') {
      if (cuerpo.confirmacion === undefined) {
        p.token = aleatorio(); p.tokenVence = ahora() + CONFIRMACION_MS;   // un token nuevo invalida el anterior
        anotar(p, 'confirmacion-pedida', dispositivo);
        return { status: 200, cuerpo: { resultado: 'requiere-confirmacion', confirmacion: p.token, vence: p.tokenVence } };
      }
      const valido = p.token !== null && ahora() <= p.tokenVence && igual(cuerpo.confirmacion, p.token);
      if (!valido) { if (p.token !== null && ahora() > p.tokenVence) p.token = null; return { status: 409, cuerpo: { error: 'confirmacion-invalida' } }; }
      p.token = null;   // se consume
    }
    finalizar(p, 'aprobado', ALLOW(), 'aprobado', dispositivo);
    return aplicado();
  }

  function cerrarTodo() {
    for (const p of abiertos()) finalizar(p, 'cerrado', null, 'cloto-apagandose');
  }

  return { alHook, pendientes, decidir, cerrarTodo };
}
