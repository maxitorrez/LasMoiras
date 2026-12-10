// FR-003 / FR-004: sesiones de Claude Code y sus subagentes, armadas con los hooks.
// Dominio puro: el reloj se inyecta y nada se guarda del cuerpo salvo los campos que se usan,
// con los textos enmascarados (T-11/T-12) y la ruta reducida al nombre de la carpeta.
import { enmascarar } from '../registro/registro.js';

export const TOPE_SESIONES = 50;
export const TOPE_SUBAGENTES = 200;
export const INACTIVA_MS = 15 * 60_000;     // umbral propuesto (FR-003 «inactiva»)
export const CERRADA_MS = 10 * 60_000;      // una sesión cerrada se quita a los 10 min
export const PENDIENTE_MS = 2 * 60_000;     // vigencia de una descripción de pre-tool-use
const TOPE_PENDIENTES = 10;
const MAX_RESUMEN = 300, MAX_TAREA = 120, MAX_TIPO = 40, MAX_PROYECTO = 60;
const NOTIFICACIONES_DE_ESPERA = new Set(['permission_prompt', 'idle_prompt']);   // según documentación, sin fixture

const DETALLE = { espera: 'te espera', trabajando: 'trabajando', termino: 'terminó', inactiva: 'inactiva', cerrada: 'cerrada' };
const ORDEN_ESTADO = { espera: 0 };

const dos = (n) => String(n).padStart(2, '0');
/** m:ss bajo una hora; «h hh» desde la hora (evita confundir 1:05 min con 1:05 h). */
export function formatearTiempo(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  if (s >= 3600) return `${Math.floor(s / 3600)} h ${dos(Math.floor((s % 3600) / 60))}`;
  return `${Math.floor(s / 60)}:${dos(s % 60)}`;
}

/** Enmascara primero y recorta después (un secreto cortado a medias ya no se reconocería). */
function texto(v, max) {
  if (typeof v !== 'string') return '';
  const t = enmascarar(v).replace(/\s+/g, ' ').trim();
  return t.length > max ? t.slice(0, max - 1) + '…' : t;
}
function carpeta(cwd) {
  if (typeof cwd !== 'string') return '(sin carpeta)';
  const partes = cwd.split(/[\\/]+/).filter(Boolean);
  return texto(partes.at(-1) ?? '', MAX_PROYECTO) || '(sin carpeta)';
}
const esObjeto = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const cadena = (x) => (typeof x === 'string' && x.length > 0 && x.length <= 200 ? x : null);

export function crearSesiones({ ahora = Date.now, validarRuta = () => null } = {}) {
  const sesiones = new Map();   // session_id → { id, proyecto, creado, ultimo, estado, cerradaEn, subs: Map, pendientes: [] }

  function purgar() {
    const t = ahora();
    for (const [id, s] of sesiones) if (s.estado === 'cerrada' && t - s.cerradaEn >= CERRADA_MS) sesiones.delete(id);
  }

  function topes() {
    while (sesiones.size > TOPE_SESIONES) {
      let viejo = null;
      for (const s of sesiones.values()) if (!viejo || s.ultimo < viejo.ultimo) viejo = s;
      sesiones.delete(viejo.id);
    }
    let total = 0;
    for (const s of sesiones.values()) total += s.subs.size;
    while (total > TOPE_SUBAGENTES) {
      let dueno = null, viejo = null;
      for (const s of sesiones.values()) for (const sa of s.subs.values()) if (!viejo || sa.inicio < viejo.inicio) { viejo = sa; dueno = s; }
      dueno.subs.delete(viejo.id); total--;
    }
  }

  function sesionDe(cuerpo, estadoInicial) {
    const t = ahora();
    let s = sesiones.get(cuerpo.session_id);
    if (!s) {
      s = { id: cuerpo.session_id, proyecto: carpeta(cuerpo.cwd), creado: t, ultimo: t, estado: estadoInicial, cerradaEn: null, subs: new Map(), pendientes: [] };
      sesiones.set(s.id, s);
    } else if (typeof cuerpo.cwd === 'string' && s.proyecto === '(sin carpeta)') s.proyecto = carpeta(cuerpo.cwd);
    // W2 (T-24): la ruta del transcript se valida una sola vez por sesión y no sale por la lista
    if (s.transcript === undefined && typeof cuerpo.transcript_path === 'string') {
      let r = null; try { r = validarRuta(cuerpo.transcript_path); } catch { r = null; }
      s.transcript = r ?? null;
    }
    s.ultimo = t;
    return s;
  }

  const trabajar = (s) => { if (s.estado !== 'espera') s.estado = 'trabajando'; };

  function nuevoSub(s, id, tipo, tarea, conDescripcion) {
    const sa = { id, tipo, estado: 'corriendo', tarea, conDescripcion, resumen: '', inicio: ahora(), fin: null };
    s.subs.set(id, sa);
    return sa;
  }

  function alHook(evento, cuerpo) {
    if (!esObjeto(cuerpo) || !cadena(cuerpo.session_id)) return null;
    purgar();
    const inicial = evento === 'session-start' || evento === 'notification' ? 'termino' : 'trabajando';
    const s = sesionDe(cuerpo, inicial);
    if (s.estado === 'cerrada' && evento !== 'session-end') { s.estado = 'termino'; s.cerradaEn = null; }   // la sesión se reanudó
    const t = ahora();
    const idAgente = cadena(cuerpo.agent_id);
    const tipoAgente = texto(cuerpo.agent_type, MAX_TIPO) || 'subagente';

    switch (evento) {
      case 'session-start': break;
      case 'session-end': s.estado = 'cerrada'; s.cerradaEn = t; break;
      case 'stop': s.estado = 'termino'; break;
      case 'permission-request': s.estado = 'espera'; break;
      case 'notification':
        if (NOTIFICACIONES_DE_ESPERA.has(cuerpo.notification_type)) s.estado = 'espera';
        break;
      case 'post-tool-use':
      case 'post-tool-use-failure': {
        s.estado = 'trabajando';   // la herramienta corrió: el permiso ya se resolvió
        // El post de la herramienta Agent trae la descripción y el id del subagente (tool_response.agentId).
        const sa = cadena(cuerpo.tool_response?.agentId) && s.subs.get(cuerpo.tool_response.agentId);
        const desc = cuerpo.tool_name === 'Agent' ? texto(cuerpo.tool_input?.description, MAX_TAREA) : '';
        if (sa && desc && !sa.conDescripcion) { sa.tarea = desc; sa.conDescripcion = true; }
        break;
      }
      case 'pre-tool-use': {
        trabajar(s);
        const desc = cuerpo.tool_name === 'Agent' ? texto(cuerpo.tool_input?.description, MAX_TAREA) : '';
        const tipo = cuerpo.tool_name === 'Agent' ? texto(cuerpo.tool_input?.subagent_type, MAX_TIPO) : '';
        if (desc && tipo) {
          s.pendientes.push({ tipo, tarea: desc, t });
          if (s.pendientes.length > TOPE_PENDIENTES) s.pendientes.shift();
        }
        break;
      }
      case 'subagent-start': {
        trabajar(s);
        if (!idAgente || s.subs.has(idAgente)) break;
        s.pendientes = s.pendientes.filter((p) => t - p.t <= PENDIENTE_MS);
        const i = s.pendientes.findIndex((p) => p.tipo === tipoAgente);
        const p = i >= 0 ? s.pendientes.splice(i, 1)[0] : null;
        nuevoSub(s, idAgente, tipoAgente, p ? p.tarea : tipoAgente, !!p);
        break;
      }
      case 'subagent-stop': {
        trabajar(s);
        if (!idAgente) break;
        const sa = s.subs.get(idAgente) ?? nuevoSub(s, idAgente, tipoAgente, tipoAgente, false);
        sa.estado = 'hecho'; sa.fin = t;
        sa.resumen = texto(cuerpo.last_assistant_message, MAX_RESUMEN);
        break;
      }
    }
    topes();
    return null;   // el paso 6 (Átropos) decidirá los permisos; acá nunca se bloquea
  }

  // Un evento desconocido no debe crear la sesión: se comprueba antes de tocar nada.
  const CONOCIDOS = new Set(['session-start', 'session-end', 'stop', 'permission-request', 'notification', 'post-tool-use', 'post-tool-use-failure', 'pre-tool-use', 'subagent-start', 'subagent-stop']);
  const alHookSeguro = (evento, cuerpo) => (CONOCIDOS.has(evento) ? alHook(evento, cuerpo) : null);

  function lista() {
    purgar();
    const t = ahora();
    const filas = [...sesiones.values()].map((s) => {
      const estado = s.estado !== 'cerrada' && t - s.ultimo >= INACTIVA_MS ? 'inactiva' : s.estado;
      return {
        creado: s.creado,
        fila: {
          id: s.id, proyecto: s.proyecto, estado, detalle: DETALLE[estado],
          tiempo: formatearTiempo((s.cerradaEn ?? t) - s.creado),
          subagentes: [...s.subs.values()].sort((a, b) => a.inicio - b.inicio).map((sa) => ({
            tipo: sa.tipo, estado: sa.estado, tarea: sa.tarea, resumen: sa.resumen, t: formatearTiempo((sa.fin ?? t) - sa.inicio)
          }))
        }
      };
    });
    filas.sort((a, b) => (ORDEN_ESTADO[a.fila.estado] ?? 1) - (ORDEN_ESTADO[b.fila.estado] ?? 1) || a.creado - b.creado);
    return filas.map((x) => x.fila);
  }

  const transcriptDe = (id) => sesiones.get(id)?.transcript ?? null;
  return { alHook: alHookSeguro, lista, transcriptDe };
}
