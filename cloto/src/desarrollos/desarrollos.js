// Desarrollos en curso (FR-008; desarrollos-v1). El teléfono nombra un proyecto por id y una de tres acciones;
// carpeta, programas y comando de servidor los resuelve la PC. Nunca se lee un comando del repositorio (T-07).
import { readdirSync, realpathSync, lstatSync, openSync, readSync, closeSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { ID_DESARROLLO } from './servidores.js';

export { ID_DESARROLLO };
const PROHIBIDO_G = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu;
const EXCLUIDOS = /en pausa|archivado|finalizado/i;
const ACCIONES = ['claude', 'vscode', 'servidor'];
const TOPE_LECTURA = 64 * 1024;
const LIMITE_POR_SEGUNDO = 10;

const fechaLocal = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Del texto de un RESUMEN.md: { actualizado, estado }, o null si no es un desarrollo en curso (BR-006). */
export function leerResumen(texto, mtime) {
  const f = /Actualizado:\s*(\d{4}-\d{2}-\d{2})/.exec(texto);
  const e = /\*{0,2}Estado:\*{0,2}[ \t]*([^\n]*)/.exec(texto);
  const estado = (e ? e[1].split(' · ')[0] : '')
    .replace(PROHIBIDO_G, '').replace(/[*`]/g, '').replace(/\s+/g, ' ').trim().slice(0, 80);
  if (EXCLUIDOS.test(estado)) return null;
  return { actualizado: f ? f[1] : fechaLocal(mtime), estado };
}

function leerInicio(ruta) {
  const fd = openSync(ruta, 'r');
  try {
    const b = Buffer.alloc(TOPE_LECTURA);
    return b.subarray(0, readSync(fd, b, 0, b.length, 0)).toString('utf8');
  } finally { closeSync(fd); }
}

/** Carpetas de primer nivel de `raiz` con RESUMEN activo; sin enlaces ni uniones (ruta real dentro de la raíz). */
export function listarDesarrollos(raiz) {
  let real, entradas;
  try { real = realpathSync(raiz); entradas = readdirSync(real, { withFileTypes: true }); } catch { return []; }
  const lista = [];
  for (const en of entradas) {
    if (!en.isDirectory() || en.isSymbolicLink() || !ID_DESARROLLO.test(en.name)) continue;
    try {
      const carpeta = realpathSync(join(real, en.name));
      if (dirname(carpeta).toLowerCase() !== real.toLowerCase() || lstatSync(join(real, en.name)).isSymbolicLink()) continue;
      const resumen = join(carpeta, 'resumen', 'RESUMEN.md');
      const st = lstatSync(resumen);
      if (!st.isFile()) continue;
      const r = leerResumen(leerInicio(resumen), st.mtime);
      if (r) lista.push({ id: en.name, estado: r.estado, actualizado: r.actualizado, carpeta });
    } catch { /* sin RESUMEN o ilegible: no es un desarrollo */ }
  }
  return lista.sort((a, b) => (a.actualizado === b.actualizado ? a.id.localeCompare(b.id) : (a.actualizado < b.actualizado ? 1 : -1)));
}

const espera = (ms) => new Promise((r) => { const t = setTimeout(r, ms); t.unref?.(); });

export function crearDesarrollos({
  raiz, servidores, confirmados, programas, lanzar, lanzarServidor, puertoAbierto, abrirVentana, tunel, registro,
  huellaDe = () => null,   // M-1: (id, carpeta, s) → HMAC con la clave de integridad; sin ella, nada confirmado
  ahora = Date.now, plazoArranqueMs = 30_000, sondeoMs = 500, cacheMs = 5_000
}) {
  const huellaServidor = (id, carpeta, s) => huellaDe(id, carpeta, s);
  const esConfirmada = (h) => typeof h === 'string' && confirmados.tiene(h);
  let cache = null;
  const estados = new Map();     // id → { estado: 'arrancando' | 'fallo', huella, puerto, detalle?, turno }
  const ventanas = new Set();    // ids con ventana de confirmación abierta
  const conTunel = new Set();
  const toques = new Map();      // dispositivo → instantes del último segundo
  let turnos = 0;

  const anotar = (dispositivo, detalle, resultado) => registro.anotar({ tipo: 'desarrollo', dispositivo, detalle, resultado });
  const listar = () => {
    if (!cache || ahora() >= cache.hasta) cache = { hasta: ahora() + cacheMs, lista: listarDesarrollos(raiz) };
    return cache.lista;
  };
  const asegurarTunel = (p) => { if (!conTunel.has(p)) { conTunel.add(p); tunel.asegurar(p); } };
  const quitarTunel = (p) => { if (conTunel.has(p)) { conTunel.delete(p); tunel.quitar?.(p); } };   // B-1
  const dentroDelLimite = (disp) => {
    const t = ahora(); const v = (toques.get(disp) ?? []).filter((x) => t - x < 1000);
    if (v.length >= LIMITE_POR_SEGUNDO) { toques.set(disp, v); return false; }
    v.push(t); toques.set(disp, v); return true;
  };

  async function estadoServidor(d, s) {
    const h = huellaServidor(d.id, d.carpeta, s);
    if (!esConfirmada(h)) return { estado: 'sin-confirmar', puerto: s.puerto };
    const st = estados.get(d.id);
    if (st && st.huella === h && st.estado === 'arrancando') return { estado: 'arrancando', puerto: s.puerto };
    if (st && st.huella === h && st.estado === 'fallo') { quitarTunel(s.puerto); return { estado: 'fallo', puerto: s.puerto, detalle: st.detalle }; }
    if (await puertoAbierto(s.puerto)) { asegurarTunel(s.puerto); return { estado: 'listo', puerto: s.puerto }; }
    quitarTunel(s.puerto);
    return { estado: 'apagado', puerto: s.puerto };
  }

  async function lista() {
    const srv = servidores();
    return Promise.all(listar().map(async (d) => ({
      id: d.id, estado: d.estado, actualizado: d.actualizado,
      servidor: Object.hasOwn(srv, d.id) ? await estadoServidor(d, srv[d.id]) : null
    })));
  }

  /** Sigue un arranque hasta que el puerto responde (listo) o vence el plazo (fallo). */
  async function vigilar(id, turno, puerto, inicio) {
    for (;;) {
      await espera(sondeoMs);
      const st = estados.get(id);
      if (!st || st.turno !== turno || st.estado !== 'arrancando') return;
      if (await puertoAbierto(puerto)) { estados.delete(id); asegurarTunel(puerto); return; }
      if (ahora() - inicio > plazoArranqueMs) { estados.set(id, { ...st, estado: 'fallo', detalle: 'El servidor no arrancó' }); return; }
    }
  }

  async function servidor(d, s, dispositivo) {
    const h = huellaServidor(d.id, d.carpeta, s);
    if (!esConfirmada(h)) {
      if (!ventanas.has(d.id) && typeof h === 'string') {
        ventanas.add(d.id);
        Promise.resolve()
          .then(() => abrirVentana({ id: d.id, carpeta: d.carpeta, programa: s.programa, argumentos: [...s.argumentos], puerto: s.puerto }).termino)
          .then((r) => { if (r === 'permitir') confirmados.agregar(h); anotar(dispositivo, `${d.id} servidor`, r === 'permitir' ? 'confirmado-en-pc' : 'no-confirmado'); })
          .catch(() => {})
          .finally(() => ventanas.delete(d.id));
      }
      anotar(dispositivo, `${d.id} servidor`, 'confirmar-en-pc');
      return { resultado: 'confirmar-en-pc' };
    }
    const st = estados.get(d.id);
    if (st && st.huella === h && st.estado === 'arrancando') return { resultado: 'arrancando', puerto: s.puerto };
    if (await puertoAbierto(s.puerto)) {   // BR-008: ya corre, no se lanza otro
      estados.delete(d.id); asegurarTunel(s.puerto);
      anotar(dispositivo, `${d.id} servidor`, 'listo');
      return { resultado: 'listo', puerto: s.puerto };
    }
    const r = await lanzarServidor(s.programa, [...s.argumentos], { cwd: d.carpeta, id: d.id });
    if (!r?.ok) {
      anotar(dispositivo, `${d.id} servidor`, 'fallo');
      return { resultado: 'fallo', detalle: r?.motivo ?? 'El servidor no arrancó' };
    }
    const turno = ++turnos; const inicio = ahora();
    estados.set(d.id, { estado: 'arrancando', huella: h, puerto: s.puerto, turno });
    r.alSalir?.(() => {
      const x = estados.get(d.id);
      if (x && x.turno === turno && x.estado === 'arrancando') estados.set(d.id, { ...x, estado: 'fallo', detalle: 'El servidor no arrancó' });
    });
    vigilar(d.id, turno, s.puerto, inicio);
    anotar(dispositivo, `${d.id} servidor`, 'arrancando');
    return { resultado: 'arrancando', puerto: s.puerto };
  }

  async function ejecutar(id, accion, cuerpo, dispositivo) {
    const noEsta = { status: 404, cuerpo: { error: 'no-encontrado', mensaje: 'Ese desarrollo o esa acción no existe.' } };
    if (typeof id !== 'string' || !ID_DESARROLLO.test(id)) { anotar(dispositivo, '(id malformado)', 'desconocido'); return noEsta; }
    if (!ACCIONES.includes(accion)) { anotar(dispositivo, `${id} (acción desconocida)`, 'desconocido'); return noEsta; }
    const d = listar().find((x) => x.id === id);
    if (!d) { anotar(dispositivo, `${id} ${accion}`, 'desconocido'); return noEsta; }
    const s = servidores()[id];
    if (accion === 'servidor' && !s) { anotar(dispositivo, `${id} servidor`, 'sin-servidor'); return noEsta; }
    if (cuerpo === null || typeof cuerpo !== 'object' || Array.isArray(cuerpo) || Object.keys(cuerpo).length) {
      return { status: 400, cuerpo: { error: 'cuerpo-invalido', mensaje: 'Solo se admite {}.' } };
    }
    if (!dentroDelLimite(dispositivo)) { anotar(dispositivo, `${id} ${accion}`, 'limite'); return { status: 429, cuerpo: { error: 'demasiados', mensaje: 'Demasiados toques.' } }; }

    if (accion === 'servidor') return { status: 200, cuerpo: await servidor(d, s, dispositivo) };
    const [exe, args, falta] = accion === 'claude'
      ? [programas.wt && programas.claude ? programas.wt : null, ['-d', d.carpeta, programas.claude], 'Claude Code no encontrado']
      : [programas.vscode, [d.carpeta], 'VS Code no encontrado'];
    if (!exe) { anotar(dispositivo, `${id} ${accion}`, 'fallo'); return { status: 200, cuerpo: { resultado: 'fallo', detalle: falta } }; }
    const r = await lanzar(exe, args);
    anotar(dispositivo, `${id} ${accion}`, r?.ok ? 'hecho' : 'fallo');
    return { status: 200, cuerpo: r?.ok ? { resultado: 'hecho' } : { resultado: 'fallo', detalle: r?.motivo ?? 'no se pudo abrir' } };
  }

  return { lista, ejecutar };
}
