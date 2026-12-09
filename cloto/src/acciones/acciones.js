// Ejecutor de acciones (FR-007, BR-001, T-06; acciones-v1 §2-3, §6).
// Del teléfono solo llega el id. Lo que se ejecuta sale entero del catálogo y de la tabla fija de teclas.
import { randomBytes, timingSafeEqual, createHash } from 'node:crypto';
import { ID_ACCION, TECLAS } from './catalogo.js';

const CONFIRMACION_MS = 5000;
const LIMITE_POR_SEGUNDO = 10;
const PUBLICOS = ['id', 'etiqueta', 'icono', 'tipo', 'riesgo', 'grupo'];

// Códigos fijos que contesta el ayudante (teclado-audio.ps1) → motivo que ve el Señor
const MOTIVOS = { 'sin-microfono': 'no hay micrófono en la PC', 'fallo-pc': 'no se pudo en la PC', 'orden-desconocida': 'orden desconocida' };
const motivoDe = (r) => (r?.error ? (Object.hasOwn(MOTIVOS, r.error) ? MOTIVOS[r.error] : r.error) : 'la PC no respondió');
const igual = (a, b) => timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest());

/** Lo que se confirma en la PC de una acción (integridad-v1 §3); null si sale de una tabla fija del código. */
export function partesAccion(a) {
  if (a.tipo === 'programa') return ['accion', a.id, 'programa', a.programa, [...(a.argumentos ?? [])], a.logo ?? null];
  if (a.tipo === 'url') return ['accion', a.id, 'url', a.url];
  return null;
}
// Sin confirmación configurada nada que ejecute programas pasa (falla cerrada)
const SIN_CONFIRMACION = { huellaDe: () => null, confirmados: { tiene: () => false, agregar() {} }, abrirVentana: () => ({ termino: Promise.resolve('cancelar') }) };

/**
 * @param {object} o
 * @param {() => object[]} o.catalogo                       acciones validadas (catalogo.js)
 * @param {(exe: string, args: string[]) => Promise<{ok: boolean, motivo?: string}>} o.lanzar
 * @param {{orden: (o: string) => Promise<object|null>, micSilenciado: () => boolean|null}} o.ayudante
 * @param {{anotar: Function}} o.registro
 * @param {string} o.explorer                               ruta absoluta de explorer.exe (abre las url)
 * @param {{huellaDe: (a: object) => string, confirmados: {tiene: Function, agregar: Function}, abrirVentana: Function}} o.confirmacion
 *        M-1: programa y url se ejecutan solo con su huella confirmada en la PC (integridad-v1 §4)
 */
export function crearAcciones({ catalogo, lanzar, ayudante, registro, ahora = Date.now, explorer, confirmacion = SIN_CONFIRMACION, aleatorio = () => randomBytes(16).toString('base64url') }) {
  const tokens = new Map();   // `${dispositivo}\n${id}` → { token, vence }
  const toques = new Map();   // dispositivo → [ts]
  const ventanas = new Set(); // ids con ventana de confirmación abierta en la PC

  const anotar = (dispositivo, detalle, resultado) => registro.anotar({ tipo: 'accion', dispositivo, detalle, resultado });
  const buscar = (id) => (typeof id === 'string' && ID_ACCION.test(id) ? catalogo().find((a) => a.id === id) : undefined);
  const necesita = (a) => partesAccion(a) !== null;
  const confirmada = (a) => { const h = confirmacion.huellaDe(a); return typeof h === 'string' && confirmacion.confirmados.tiene(h); };

  function pedirEnPc(a, dispositivo) {
    if (ventanas.has(a.id)) return;
    const h = confirmacion.huellaDe(a);
    ventanas.add(a.id);
    Promise.resolve()
      .then(() => confirmacion.abrirVentana({ etiqueta: a.etiqueta, tipo: a.tipo, programa: a.programa ?? null, argumentos: [...(a.argumentos ?? [])], url: a.url ?? null, logo: a.logo ?? null }).termino)
      .then((r) => {
        const ok = r === 'permitir' && typeof h === 'string';
        if (ok) confirmacion.confirmados.agregar(h);
        anotar(dispositivo, `${a.id} ${a.tipo}`, ok ? 'confirmado-en-pc' : 'no-confirmado');
      })
      .catch(() => {})
      .finally(() => ventanas.delete(a.id));
  }

  function lista() {
    return catalogo().map((a) => {
      const x = Object.fromEntries(PUBLICOS.map((k) => [k, a[k]]));
      if (necesita(a) && !confirmada(a)) x.confirmada = false;
      if (a.tipo === 'audio' && a.audio === 'mic.alternar') {
        const s = ayudante.micSilenciado();
        if (typeof s === 'boolean') x.activo = s;
      }
      return x;
    });
  }

  function cuerpoValido(c) {
    if (c === null || typeof c !== 'object' || Array.isArray(c)) return false;
    const claves = Object.keys(c);
    if (claves.some((k) => k !== 'confirmacion')) return false;
    return c.confirmacion === undefined || typeof c.confirmacion === 'string';
  }

  function dentroDelLimite(dispositivo) {
    const t = ahora();
    const l = (toques.get(dispositivo) ?? []).filter((x) => t - x < 1000);
    if (l.length >= LIMITE_POR_SEGUNDO) { toques.set(dispositivo, l); return false; }
    l.push(t); toques.set(dispositivo, l);
    return true;
  }

  async function correr(a) {
    if (a.tipo === 'tecla') {
      const r = await ayudante.orden(`tecla ${TECLAS[a.tecla]}`);
      return r?.ok ? { ok: true, detalle: 'hecho' } : { ok: false, detalle: motivoDe(r) };
    }
    if (a.tipo === 'audio') {
      const r = await ayudante.orden('mic alternar');
      if (!r?.ok || typeof r.silenciado !== 'boolean') return { ok: false, detalle: motivoDe(r) };
      return { ok: true, detalle: r.silenciado ? 'silenciado' : 'activo' };
    }
    const [exe, args] = a.tipo === 'url' ? [explorer, [a.url]] : [a.programa, [...a.argumentos]];
    const r = await lanzar(exe, args);
    return r?.ok ? { ok: true, detalle: 'hecho' } : { ok: false, detalle: r?.motivo ?? 'no se pudo abrir' };
  }

  async function ejecutar(id, cuerpo, dispositivo) {
    const a = buscar(id);
    if (!a) {
      // El id malformado no se copia al registro: solo si tiene la forma de un id
      anotar(dispositivo, typeof id === 'string' && ID_ACCION.test(id) ? id : '(id malformado)', 'desconocida');
      return { status: 404, cuerpo: { error: 'accion-desconocida', mensaje: 'Acción desconocida.' } };
    }
    if (!cuerpoValido(cuerpo)) return { status: 400, cuerpo: { error: 'cuerpo-invalido', mensaje: 'Solo se admite {} o {confirmacion}.' } };
    if (!dentroDelLimite(dispositivo)) {
      anotar(dispositivo, `${a.id} ${a.tipo}`, 'limite');
      return { status: 429, cuerpo: { error: 'demasiados', mensaje: 'Demasiados toques.' } };
    }

    // M-1: lo que ejecuta programas se confirma en la PC antes que nada (también antes del doble toque)
    if (necesita(a) && !confirmada(a)) {
      pedirEnPc(a, dispositivo);
      anotar(dispositivo, `${a.id} ${a.tipo}`, 'confirmar-en-pc');
      return { status: 200, cuerpo: { resultado: 'confirmar-en-pc' } };
    }

    if (a.riesgo === 'alto') {
      const clave = `${dispositivo}\n${a.id}`;
      if (cuerpo.confirmacion === undefined) {
        const token = aleatorio(); const vence = ahora() + CONFIRMACION_MS;
        tokens.set(clave, { token, vence });   // un pedido nuevo invalida el anterior
        anotar(dispositivo, `${a.id} ${a.tipo}`, 'confirmacion-pedida');
        return { status: 200, cuerpo: { resultado: 'requiere-confirmacion', confirmacion: token, vence } };
      }
      const t = tokens.get(clave);
      const valido = t && ahora() <= t.vence && igual(t.token, cuerpo.confirmacion);
      if (!valido) {
        anotar(dispositivo, `${a.id} ${a.tipo}`, 'confirmacion-invalida');
        return { status: 409, cuerpo: { error: 'confirmacion-invalida', mensaje: 'Confirmación inválida o vencida.' } };
      }
      tokens.delete(clave);
    }

    const r = await correr(a);
    anotar(dispositivo, `${a.id} ${a.tipo}`, r.ok ? 'hecho' : 'fallo');
    return { status: 200, cuerpo: { resultado: r.ok ? 'hecho' : 'fallo', detalle: r.detalle } };
  }

  return { lista, ejecutar };
}
