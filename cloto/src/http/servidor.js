// Servidor HTTP de Cloto: chequeos de Host/Origin, autenticación firmada (protocolo v1) y rutas v1.
import { createServer } from 'node:http';
import { hostValido, origenValido } from './seguridad.js';
import { autenticarHooks, crearVerificador } from '../auth/credenciales.js';
import { firmaRespuesta } from '../auth/protocolo.js';

const TOPE_CUERPO = 64 * 1024;           // API del teléfono
const TOPE_CUERPO_HOOKS = 1024 * 1024;   // hooks: un Write grande no debe dar 413 (eso le quita el aviso al Señor)
const ID_PERMISO = /^\/api\/v1\/permisos\/([A-Za-z0-9_-]{1,64})\/decision$/;
const RUTA_DETALLE = /^\/api\/v1\/sesiones\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/detalle$/;   // W2
const RUTA_ACCION = /^\/api\/v1\/acciones\/([^/]{0,200})$/;   // el id lo valida el ejecutor contra el catálogo (404 si no es)
const RUTA_DESARROLLO = /^\/api\/v1\/desarrollos\/([^/]{1,200})\/([^/]{1,40})$/;   // id y acción los valida el ejecutor (404)
const RUTA_CERRAR = /^\/api\/v1\/procesos\/([^/]{1,20})\/cerrar$/;   // W4: el pid lo valida el módulo (404 si no es)
const CON_EFECTO = (ruta, metodo) => metodo === 'POST' && (RUTA_ACCION.test(ruta) || ID_PERMISO.test(ruta) || RUTA_DESARROLLO.test(ruta) || RUTA_CERRAR.test(ruta) || ruta === '/api/v1/panel');
export const EVENTOS_HOOK = new Set([
  'session-start', 'session-end', 'notification', 'stop', 'subagent-start', 'subagent-stop',
  'permission-request', 'pre-tool-use', 'post-tool-use', 'post-tool-use-failure'
]);

/** Envía JSON. `cuerpo` ya serializado (string) se manda tal cual: la firma cubre exactamente esos bytes. */
function enviar(res, status, cuerpo, firma) {
  res.statusCode = status;
  res.setHeader('cache-control', 'no-store');
  res.setHeader('x-content-type-options', 'nosniff');
  if (firma) res.setHeader('x-moiras-firma', firma);
  if (cuerpo === undefined) return res.end();
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.end(typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo));
}
const error = (res, status, codigo, mensaje, firma) => enviar(res, status, JSON.stringify({ error: codigo, mensaje }), firma);
const NO_AUTORIZADO = ['no-autorizado', 'Credencial ausente o inválida.'];

function leerCuerpo(req, tope = TOPE_CUERPO) {
  return new Promise((resolve, reject) => {
    let total = 0; const partes = [];
    req.on('data', (c) => {
      total += c.length;
      if (total > tope) { reject(Object.assign(new Error('grande'), { status: 413 })); req.resume(); return; }
      partes.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(partes)));
    req.on('error', reject);
  });
}

/** Lee y parsea el cuerpo JSON; responde 413/400 y devuelve undefined si no se puede. */
async function leerJson(req, res, tope) {
  try { return JSON.parse((await leerCuerpo(req, tope)).toString('utf8')); }
  catch (e) {
    if (e.status === 413) error(res, 413, 'demasiado-grande', 'Cuerpo demasiado grande.');
    else error(res, 400, 'json-invalido', 'JSON inválido.');
    return undefined;
  }
}

/**
 * @param {object} o
 * @param {() => object[]} o.dispositivos  dispositivos emparejados (con credencial)
 * @param {string} o.tokenHooks             token de los hooks de Claude Code
 * @param {{anotar: Function}} o.registro
 * @param {() => object} o.estado
 * @param {(evento: string, cuerpo: object) => object|null|Promise<object|null>} [o.alHook]
 * @param {{alHook: Function, pendientes: Function, decidir: Function}} [o.atropos]  permisos (FR-005): decide los PermissionRequest y expone la decisión del teléfono
 * @param {{lista: Function, ejecutar: Function}} [o.acciones]  botonera (FR-007): solo ids del catálogo
 * @param {{todos: () => Record<string, string>}} [o.logos]  logos a color de los atajos (panel-v1 §5)
 * @param {{lista: Function, ejecutar: Function}} [o.desarrollos]  desarrollos en curso (FR-008, desarrollos-v1)
 * @param {string} o.version
 * @param {() => number} [o.ahora]
 * @param {number} [o.arranque]  T-22: en rutas con efecto se rechazan pedidos firmados antes de este instante
 */
export function crearServidor({ dispositivos, tokenHooks, registro, estado, alHook = () => null, version, emparejador = null, atropos = null, acciones = null, panel = null, logos = null, desarrollos = null, widgets = null, alContacto = () => {}, ahora = Date.now, arranque = ahora() }) {
  const verificador = crearVerificador({ ahora });
  const srv = createServer(async (req, res) => {
    try {
      const puerto = srv.address()?.port;
      if (!hostValido(req.headers.host, puerto)) return error(res, 421, 'host-invalido', 'Host no permitido.');
      if (!origenValido(req.headers.origin)) return error(res, 403, 'origen-invalido', 'Origen no permitido.');
      if (req.method === 'OPTIONS') return error(res, 405, 'metodo-no-permitido', 'Método no permitido.');

      let ruta;
      try { ruta = new URL(req.url, 'http://127.0.0.1').pathname; }
      catch { return error(res, 400, 'url-invalida', 'URL inválida.'); }

      // FR-001: pedir y confirmar un emparejamiento no requieren credencial; el código solo está en la pantalla de la PC.
      if (emparejador && ruta === '/api/v1/emparejamientos' && req.method === 'POST') {
        const cuerpo = await leerJson(req, res);
        if (cuerpo === undefined) return;
        try {
          const p = await emparejador.pedir(cuerpo?.nombre);
          registro.anotar({ tipo: 'emparejamiento', detalle: 'pedido ' + String(cuerpo.nombre).slice(0, 40), resultado: 'pendiente' });
          return enviar(res, 201, p);
        } catch (e) {
          if (e.codigo === 'demasiados') return error(res, 429, 'demasiados', 'Ya hay un emparejamiento en curso o demasiados pedidos.');
          if (e.codigo === 'nombre-invalido') return error(res, 400, 'nombre-invalido', 'Nombre inválido.');
          throw e;
        }
      }
      const mConf = /^\/api\/v1\/emparejamientos\/([0-9a-f]{32})\/confirmar$/.exec(ruta);
      if (emparejador && mConf && req.method === 'POST') {
        const cuerpo = await leerJson(req, res);
        if (cuerpo === undefined) return;
        if (typeof cuerpo?.prueba !== 'string') return error(res, 400, 'prueba-invalida', 'Falta la prueba.');
        const r = emparejador.confirmar(mConf[1], cuerpo.prueba);
        if (!r) return error(res, 404, 'no-encontrado', 'Emparejamiento desconocido.');
        // B-3 (T-04): los rechazos van como «auth rechazado», que el registro agrega por minuto (un bucle no tapa la auditoría)
        registro.anotar(r.status === 200
          ? { tipo: 'emparejamiento', detalle: 'confirmar 200', resultado: 'aprobado' }
          : { tipo: 'auth', detalle: 'confirmar ' + r.status, resultado: 'rechazado' });
        return enviar(res, r.status, r.cuerpo, r.firma);
      }

      if (ruta.startsWith('/hooks/v1/')) {
        if (!autenticarHooks(req.headers.authorization, tokenHooks)) {
          registro.anotar({ tipo: 'auth', detalle: 'hooks ' + ruta, resultado: 'rechazado' });
          return error(res, 401, ...NO_AUTORIZADO);
        }
        const evento = ruta.slice('/hooks/v1/'.length);
        if (!EVENTOS_HOOK.has(evento)) return error(res, 404, 'no-encontrado', 'Evento desconocido.');
        if (req.method !== 'POST') return error(res, 405, 'metodo-no-permitido', 'Método no permitido.');
        const cuerpo = await leerJson(req, res, TOPE_CUERPO_HOOKS);
        if (cuerpo === undefined) return;
        let respuesta = await alHook(evento, cuerpo);
        if (atropos) {
          // El pedido de permiso queda abierto hasta que se decide, vence o la terminal responde; si el hook corta, se cierra.
          const ctx = { alCerrar: (fn) => res.on('close', () => { if (!res.writableEnded) fn(); }) };
          respuesta = (await atropos.alHook(evento, cuerpo, ctx)) ?? respuesta;
        }
        return respuesta == null ? enviar(res, 200) : enviar(res, 200, respuesta);
      }

      if (ruta.startsWith('/api/v1/')) {
        let cuerpoCrudo;
        try { cuerpoCrudo = await leerCuerpo(req); }
        catch (e) { return e.status === 413 ? error(res, 413, 'demasiado-grande', 'Cuerpo demasiado grande.') : error(res, 400, 'cuerpo-invalido', 'Cuerpo inválido.'); }

        const ver = req.headers.authorization === undefined && ruta === '/api/v1/salud' ? { estado: 'invalido' }
          : verificador.verificar({ cabecera: req.headers.authorization, metodo: req.method, ruta: req.url, cuerpo: cuerpoCrudo, dispositivos: dispositivos() });
        // La respuesta se firma con la credencial del dispositivo y el nonce del pedido (autenticación mutua).
        const firmar = (status, texto) => (ver.dispositivo ? firmaRespuesta(ver.dispositivo.credencial, ver.nonce, status, texto) : undefined);
        const responder = (status, cuerpo) => { const t = JSON.stringify(cuerpo); return enviar(res, status, t, firmar(status, t)); };

        if (ruta === '/api/v1/salud' && req.method === 'GET') return responder(200, { ok: true, version });

        if (ver.estado === 'invalido') {
          registro.anotar({ tipo: 'auth', detalle: req.method + ' ' + ruta, resultado: 'rechazado' });
          return error(res, 401, ...NO_AUTORIZADO);
        }
        if (ver.estado === 'revocado') {
          // Único 401 firmado: el teléfono solo borra su credencial ante este (revocación real).
          registro.anotar({ tipo: 'auth', dispositivo: ver.dispositivo.id, detalle: req.method + ' ' + ruta, resultado: 'rechazado' });
          const t = JSON.stringify({ error: NO_AUTORIZADO[0], mensaje: NO_AUTORIZADO[1] });
          return enviar(res, 401, t, firmar(401, t));
        }
        if (CON_EFECTO(ruta, req.method) && !(ver.ts >= arranque)) {
          // T-22: un pedido capturado antes de reiniciar Cloto no se puede repetir después (la caché de nonces se perdió)
          registro.anotar({ tipo: 'auth', detalle: req.method + ' ' + ruta + ' anterior al arranque', resultado: 'rechazado' });
          return error(res, 401, ...NO_AUTORIZADO);
        }
        try { alContacto(ver.dispositivo.id); } catch { /* el contacto nunca corta un pedido */ }   // widgets-v1 §1: fuentes solo con teléfono activo
        if (widgets && ruta === '/api/v1/estado/historial' && req.method === 'GET') return responder(200, { muestras: widgets.historial() });   // W3
        if (widgets && ruta === '/api/v1/clima' && req.method === 'GET') return responder(200, widgets.clima());   // W5
        if (widgets?.cuotas && ruta === '/api/v1/claude/cuotas' && req.method === 'GET') return responder(200, widgets.cuotas());   // W1
        if (widgets?.multimedia && ruta === '/api/v1/multimedia' && req.method === 'GET') return responder(200, widgets.multimedia());   // W6
        if (widgets?.sitios && ruta === '/api/v1/sitios' && req.method === 'GET') return responder(200, widgets.sitios());   // W7
        if (widgets?.github && ruta === '/api/v1/github' && req.method === 'GET') return responder(200, widgets.github());   // W8
        if (widgets?.pendientes && ruta === '/api/v1/pendientes' && req.method === 'GET') return responder(200, widgets.pendientes());   // W10
        if (widgets?.procesos && ruta === '/api/v1/procesos' && req.method === 'GET') return responder(200, widgets.procesos());   // W4
        if (widgets?.procesosTodos && ruta === '/api/v1/procesos/todos' && req.method === 'GET') return responder(200, await widgets.procesosTodos());   // W4 «Ver todos»
        const mCerrar = widgets?.cerrarProceso && req.method === 'POST' ? RUTA_CERRAR.exec(ruta) : null;   // W4 (T-25): doble toque en el módulo
        if (mCerrar) {
          let cuerpo = {};
          if (cuerpoCrudo.length > 0) {
            try { cuerpo = JSON.parse(cuerpoCrudo.toString('utf8')); }
            catch { return responder(400, { error: 'json-invalido', mensaje: 'JSON inválido.' }); }
          }
          const r = await widgets.cerrarProceso(mCerrar[1], cuerpo, ver.dispositivo.id);
          return responder(r.status, r.cuerpo);
        }
        const det = widgets?.detalle && req.method === 'GET' ? RUTA_DETALLE.exec(ruta) : null;   // W2 (T-24): solo ids con forma de UUID
        if (det) {
          const d = widgets.detalle(det[1]);
          return d ? responder(200, d) : responder(404, { error: 'no-encontrado', mensaje: 'Esa sesión no tiene detalle.' });
        }
        if (ruta === '/api/v1/estado' && req.method === 'GET') {
          // `ahora`: el teléfono corrige su desfase de reloj para la cuenta regresiva de los permisos.
          const e = atropos ? { ...estado(), permisos: atropos.pendientes(), ahora: ahora() } : estado();
          const conAcciones = acciones ? { ...e, acciones: acciones.lista() } : e;
          return responder(200, panel ? { ...conAcciones, panel: panel.visibles() } : conAcciones);
        }
        if (logos && ruta === '/api/v1/logos' && req.method === 'GET') {
          // panel-v1 §5: solo PNG del catálogo por id; el teléfono nunca manda una ruta
          return responder(200, { logos: logos.todos() });
        }
        if (panel && ruta === '/api/v1/panel' && req.method === 'POST') {
          // FR-010: solo ids de atajos registrados en la PC (panel-v1 §3); un cuerpo ilegible es un panel inválido
          let cuerpo = null;
          try { cuerpo = JSON.parse(cuerpoCrudo.toString('utf8')); } catch { cuerpo = null; }
          const r = panel.guardar(cuerpo);
          return responder(r.status, r.cuerpo);
        }
        const mAccion = RUTA_ACCION.exec(ruta);
        if (acciones && mAccion && req.method === 'POST') {
          let cuerpo = {};
          if (cuerpoCrudo.length > 0) {
            try { cuerpo = JSON.parse(cuerpoCrudo.toString('utf8')); }
            catch { return responder(400, { error: 'json-invalido', mensaje: 'JSON inválido.' }); }
          }
          const r = await acciones.ejecutar(mAccion[1], cuerpo, ver.dispositivo.id);
          return responder(r.status, r.cuerpo);
        }
        if (desarrollos && ruta === '/api/v1/desarrollos' && req.method === 'GET') {
          return responder(200, { desarrollos: await desarrollos.lista() });
        }
        const mDes = RUTA_DESARROLLO.exec(ruta);
        if (desarrollos && mDes && req.method === 'POST') {
          // FR-008: solo id y acción; carpetas, programas y comandos los resuelve la PC (desarrollos-v1 §2)
          let cuerpo = null;
          if (cuerpoCrudo.length > 0) {
            try { cuerpo = JSON.parse(cuerpoCrudo.toString('utf8')); }
            catch { return responder(400, { error: 'json-invalido', mensaje: 'JSON inválido.' }); }
          }
          const r = await desarrollos.ejecutar(mDes[1], mDes[2], cuerpo, ver.dispositivo.id);
          return responder(r.status, r.cuerpo);
        }
        const mPermiso = ID_PERMISO.exec(ruta);
        if (atropos && mPermiso && req.method === 'POST') {
          let cuerpo;
          try { cuerpo = JSON.parse(cuerpoCrudo.toString('utf8')); }
          catch { return responder(400, { error: 'json-invalido', mensaje: 'JSON inválido.' }); }
          const r = atropos.decidir(mPermiso[1], cuerpo, ver.dispositivo.id);
          return responder(r.status, r.cuerpo);
        }
        return responder(404, { error: 'no-encontrado', mensaje: 'Ruta desconocida.' });
      }

      return error(res, 404, 'no-encontrado', 'Ruta desconocida.');
    } catch (e) {
      registro.anotar({ tipo: 'error', detalle: e.message, resultado: 'fallo' });
      if (!res.headersSent) error(res, 500, 'interno', 'Error interno.');
    }
  });
  return srv;
}
