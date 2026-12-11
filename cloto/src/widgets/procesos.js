// W4 (FR-014, widgets-v1 §2 y §5b, T-25): los procesos que más CPU y RAM usan, y cerrar uno con doble toque.
// Un ayudante PowerShell propio (procesos.ps1) contesta órdenes fijas. La línea de comandos y la ruta de cada
// proceso solo deciden la exclusión: nunca salen de la PC.
import { randomBytes, timingSafeEqual, createHash, createHmac } from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const SCRIPT_PROCESOS = fileURLToPath(new URL('./procesos.ps1', import.meta.url));
const CONFIRMACION_MS = 5000;
const LIMITE_POR_SEGUNDO = 10;
const CUANTOS = 5;
const PID = /^\d{1,7}$/;
const INICIO = /^\d{1,20}$/;

// Sistema de Windows: nunca se cierran desde el teléfono (en minúsculas, sin «.exe»)
// + consolas (su cierre tumba al proceso que la usa: R10-1), la terminal, Claude Code y el shell de Windows
// (R10-7, decisión del Señor 2026-12-10)
const NOMBRES_SISTEMA = new Set(['system', 'idle', 'registry', 'memory compression', 'csrss', 'winlogon', 'wininit', 'smss', 'lsass', 'services', 'svchost', 'dwm', 'fontdrvhost', 'sihost', 'explorer',
  'conhost', 'openconsole', 'windowsterminal', 'claude', 'startmenuexperiencehost', 'shellexperiencehost', 'searchhost', 'runtimebroker', 'taskhostw']);
// Ecosistema propio: Las Moiras (Cloto, vigilante, muestreador, ayudantes), HADES (y su escucha), PanelAres
// y Headroom (proxy de Claude Code y su MCP; decisión del Señor, 2026-12-10)
const MARCAS_PROTEGIDAS = ['\\desarrollos\\lasmoiras\\', '\\desarrollos\\proyectohades\\', '\\desarrollos\\panelares\\', '\\ares-desktop\\', '\\headroom-ai\\', '\\headroom.exe'];

const MOTIVOS = { cambio: 'el proceso ya no es el mismo', 'no-existe': 'el proceso ya no existe', 'sin-permiso': 'Windows no deja cerrarlo (permisos)', 'fallo-pc': 'no se pudo en la PC' };
const motivoDe = (r) => (r?.error ? (Object.hasOwn(MOTIVOS, r.error) ? MOTIVOS[r.error] : 'no se pudo en la PC') : 'la PC no respondió');
const igual = (a, b) => timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest());

const sinExe = (n) => n.replace(/\.exe$/i, '');
function nombreLimpio(n) {
  const t = sinExe(String(n)).replace(/[\p{Cc}\p{Cf}]/gu, '').replace(/\s+/g, ' ').trim();
  return t.length > 40 ? t.slice(0, 39) + '…' : t;
}

/** ¿Este proceso queda fuera del botón «cerrar»? Ante la duda, sí. */
export function esProtegido(p, { pidPropio }) {
  if (!p || typeof p !== 'object') return true;
  if (p.pid === 0 || p.pid === 4 || p.pid === pidPropio) return true;
  if (p.sesion !== undefined && p.sesion !== null && typeof p.sesion !== 'number') return true;
  if (p.sesion === 0) return true;   // servicios y sistema
  if (typeof p.nombre !== 'string' || NOMBRES_SISTEMA.has(sinExe(p.nombre).toLowerCase())) return true;
  const cmd = typeof p.cmd === 'string' ? p.cmd : '';
  const ruta = typeof p.ruta === 'string' ? p.ruta : '';
  if (!cmd && !ruta) return true;   // otro usuario o elevado: no se sabe qué es
  if (esEcosistema(p, pidPropio)) return true;
  // R10-1: el padre o un hijo directo del ecosistema (su consola, el cmd que lo lanzó) tampoco se cierra.
  // Solo contagia el ecosistema: los hijos de explorer (lo abierto desde el Inicio) siguen cerrables.
  return Array.isArray(p.familia) && p.familia.some((f) => f && typeof f === 'object' && esEcosistema(f, pidPropio));
}

/** Cloto, HADES, PanelAres, Headroom: por pid, por puerto en escucha (R10-4) o por marca en la ruta. */
function esEcosistema(p, pidPropio) {
  if (p.pid === pidPropio || p.escucha === true) return true;
  const texto = [p.cmd, p.ruta].filter((x) => typeof x === 'string').join('\n').toLowerCase().replaceAll('/', '\\').replace(/\\{2,}/g, '\\');
  return MARCAS_PROTEGIDAS.some((m) => texto.includes(m));
}

/** R10-3: identificador opaco de un proceso concreto (pid + instante de inicio), firmado con la clave de esta corrida. */
export function refProceso(clave, pid, inicio) {
  return createHmac('sha256', clave).update(`${pid}:${inicio}`).digest().subarray(0, 16).toString('base64url');
}
const REF = /^[A-Za-z0-9_-]{22}$/;
const conRef = (x, p, clave) => (clave && typeof p.inicio === 'string' && INICIO.test(p.inicio) ? { ...x, ref: refProceso(clave, p.pid, p.inicio) } : x);
const numero = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;

/** Respuesta del ayudante → { cpu: [5], ram: [5], ts } para el teléfono, o { sinDatos: true }. */
export function normalizarProcesos(r, { pidPropio, ahora = Date.now(), clave }) {
  if (!r || typeof r !== 'object' || r.ok !== true || !Array.isArray(r.lista)) return { sinDatos: true };
  const vistos = new Map();
  for (const p of r.lista) {
    if (!p || !Number.isInteger(p.pid) || p.pid < 0 || p.pid > 9_999_999) continue;
    if (!numero(p.cpu) || !numero(p.ram) || typeof p.nombre !== 'string') continue;
    if (vistos.has(p.pid)) continue;
    vistos.set(p.pid, conRef({
      pid: p.pid, nombre: nombreLimpio(p.nombre),
      cpu: Math.round(Math.min(p.cpu, 100) * 10) / 10,
      ramMb: Math.round(p.ram / (1024 * 1024)),
      cerrable: !esProtegido(p, { pidPropio }),
      _ram: p.ram
    }, p, clave));
  }
  const todos = [...vistos.values()];
  const sinInterno = ({ _ram, ...x }) => x;
  return {
    cpu: [...todos].sort((a, b) => b.cpu - a.cpu).slice(0, CUANTOS).map(sinInterno),
    ram: [...todos].sort((a, b) => b._ram - a._ram).slice(0, CUANTOS).map(sinInterno),
    ts: ahora
  };
}

const TOPE_TODOS = 500;

/** «Ver todos» (decisión del Señor, 2026-12-10): procesos de la sesión del usuario agrupados por nombre. */
export function normalizarTodos(r, { pidPropio, ahora = Date.now(), clave }) {
  if (!r || typeof r !== 'object' || r.ok !== true || !Array.isArray(r.lista)) return { sinDatos: true };
  const grupos = new Map(); const vistos = new Set(); let n = 0;
  for (const p of r.lista) {
    if (n >= TOPE_TODOS) break;
    if (!p || !Number.isInteger(p.pid) || p.pid < 0 || p.pid > 9_999_999 || vistos.has(p.pid)) continue;
    if (!numero(p.cpu) || !numero(p.ram) || typeof p.nombre !== 'string' || p.sesion === 0) continue;
    vistos.add(p.pid); n++;
    const nombre = nombreLimpio(p.nombre);
    const g = grupos.get(nombre.toLowerCase()) ?? { nombre, ram: 0, cpu: 0, procesos: [] };
    g.ram += p.ram; g.cpu += Math.min(p.cpu, 100);
    g.procesos.push(conRef({ pid: p.pid, nombre, cpu: Math.round(Math.min(p.cpu, 100) * 10) / 10, ramMb: Math.round(p.ram / 1048576), cerrable: !esProtegido(p, { pidPropio }), _ram: p.ram }, p, clave));
    grupos.set(nombre.toLowerCase(), g);
  }
  const lista = [...grupos.values()].sort((a, b) => b.ram - a.ram).map((g) => ({
    nombre: g.nombre, ramMb: Math.round(g.ram / 1048576), cpu: Math.round(Math.min(g.cpu, 100) * 10) / 10,
    procesos: g.procesos.sort((a, b) => b._ram - a._ram).map(({ _ram, ...x }) => x)
  }));
  return { grupos: lista, ts: ahora };
}

/**
 * @param {object} o
 * @param {{orden: (o: string) => Promise<object|null>}} o.ayudante   procesos.ps1 (crearAyudante)
 * @param {() => boolean} o.activo                                    widgets-v1 §1: solo con teléfono activo
 * @param {number} o.pidPropio                                         el pid de Cloto
 * @param {{anotar: Function}} o.registro
 */
export function crearProcesos({ ayudante, activo = () => true, pidPropio, registro, ahora = Date.now, aleatorio = () => randomBytes(16).toString('base64url'), clave: claveRef = randomBytes(32) }) {
  let dato = { sinDatos: true };
  let todosGuardado = null;   // R10-8: { ts, promesa }
  const tokens = new Map();   // `${dispositivo}\n${pid}` → { token, vence, inicio, nombre }
  const toques = new Map();
  const anotar = (dispositivo, detalle, resultado) => registro.anotar({ tipo: 'proceso', dispositivo, detalle, resultado });

  function dentroDelLimite(dispositivo) {
    const t = ahora();
    const l = (toques.get(dispositivo) ?? []).filter((x) => t - x < 1000);
    if (l.length >= LIMITE_POR_SEGUNDO) { toques.set(dispositivo, l); return false; }
    l.push(t); toques.set(dispositivo, l);
    return true;
  }

  function cuerpoValido(c) {
    if (c === null || typeof c !== 'object' || Array.isArray(c)) return false;
    const k = Object.keys(c);
    if (k.length !== 1) return false;   // R10-3: 1.er toque {ref}; 2.º toque {confirmacion}
    if (k[0] === 'ref') return typeof c.ref === 'string' && REF.test(c.ref);
    return k[0] === 'confirmacion' && typeof c.confirmacion === 'string';
  }

  async function pedirOrden(o) { try { return await ayudante.orden(o); } catch { return null; } }

  async function cerrar(pidTexto, cuerpo, dispositivo) {
    if (typeof pidTexto !== 'string' || !PID.test(pidTexto)) return { status: 404, cuerpo: { error: 'proceso-desconocido', mensaje: 'Proceso desconocido.' } };
    if (!cuerpoValido(cuerpo)) return { status: 400, cuerpo: { error: 'cuerpo-invalido', mensaje: 'Solo se admite {ref} o {confirmacion}.' } };
    const pid = Number(pidTexto);
    const protegido = { status: 403, cuerpo: { error: 'protegido', mensaje: 'Ese proceso no se puede cerrar desde el teléfono.' } };
    if (pid === 0 || pid === 4 || pid === pidPropio) { anotar(dispositivo, String(pid), 'protegido'); return protegido; }
    if (!dentroDelLimite(dispositivo)) { anotar(dispositivo, String(pid), 'limite'); return { status: 429, cuerpo: { error: 'demasiados', mensaje: 'Demasiados toques.' } }; }
    const clave = `${dispositivo}\n${pid}`;

    if (cuerpo.confirmacion === undefined) {
      const r = await pedirOrden(`info ${pid}`);
      if (!r || r.ok !== true) return { status: 200, cuerpo: { resultado: 'fallo', detalle: motivoDe(r) } };
      if (r.existe !== true || r.pid !== pid || typeof r.inicio !== 'string' || !INICIO.test(r.inicio)) {
        anotar(dispositivo, String(pid), 'desconocido');
        return { status: 404, cuerpo: { error: 'proceso-desconocido', mensaje: 'Ese proceso ya no existe.' } };
      }
      const nombre = nombreLimpio(r.nombre ?? '');
      // R10-3: el pid tiene que seguir siendo el proceso que el Señor vio en la lista
      if (!igual(refProceso(claveRef, pid, r.inicio), cuerpo.ref)) {
        anotar(dispositivo, `${pid} ${nombre}`, 'cambio');
        return { status: 409, cuerpo: { error: 'cambio', mensaje: 'Ese proceso cambió; actualizá la lista.' } };
      }
      if (esProtegido(r, { pidPropio })) { anotar(dispositivo, `${pid} ${nombre}`, 'protegido'); return protegido; }
      const token = aleatorio(); const vence = ahora() + CONFIRMACION_MS;
      tokens.set(clave, { token, vence, inicio: r.inicio, nombre });   // un pedido nuevo invalida el anterior
      anotar(dispositivo, `${pid} ${nombre}`, 'confirmacion-pedida');
      return { status: 200, cuerpo: { resultado: 'requiere-confirmacion', confirmacion: token, vence, nombre } };
    }

    const t = tokens.get(clave);
    if (!t || ahora() > t.vence || !igual(t.token, cuerpo.confirmacion)) {
      anotar(dispositivo, String(pid), 'confirmacion-invalida');
      return { status: 409, cuerpo: { error: 'confirmacion-invalida', mensaje: 'Confirmación inválida o vencida.' } };
    }
    tokens.delete(clave);
    const r = await pedirOrden(`cerrar ${pid} ${t.inicio}`);
    const ok = r?.ok === true;
    anotar(dispositivo, `${pid} ${t.nombre}`, ok ? 'hecho' : 'fallo');
    return { status: 200, cuerpo: ok ? { resultado: 'hecho' } : { resultado: 'fallo', detalle: motivoDe(r) } };
  }

  return {
    async tick() {
      if (!activo()) return;
      dato = normalizarProcesos(await pedirOrden('procesos'), { pidPropio, ahora: ahora(), clave: claveRef });
    },
    dato: () => dato,
    /** «Ver todos»: solo a pedido del teléfono (lista abierta), nunca en el tick; guardado 2 s (R10-8). */
    todos() {
      const t = ahora();
      if (!todosGuardado || t - todosGuardado.ts >= 2000) {
        todosGuardado = { ts: t, promesa: pedirOrden('todos').then((r) => normalizarTodos(r, { pidPropio, ahora: t, clave: claveRef })) };
      }
      return todosGuardado.promesa;
    },
    cerrar
  };
}
