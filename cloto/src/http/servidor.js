// Servidor HTTP de Cloto: chequeos de Host/Origin, autenticación y rutas v1.
import { createServer } from 'node:http';
import { hostValido, origenValido } from './seguridad.js';
import { autenticarDispositivo, autenticarHooks } from '../auth/credenciales.js';

const TOPE_CUERPO = 64 * 1024;
export const EVENTOS_HOOK = new Set([
  'session-start', 'session-end', 'notification', 'stop', 'subagent-start', 'subagent-stop',
  'permission-request', 'post-tool-use', 'post-tool-use-failure'
]);

function enviar(res, status, cuerpo) {
  res.statusCode = status;
  res.setHeader('cache-control', 'no-store');
  res.setHeader('x-content-type-options', 'nosniff');
  if (cuerpo === undefined) return res.end();
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(cuerpo));
}
const error = (res, status, codigo, mensaje) => enviar(res, status, { error: codigo, mensaje });
const NO_AUTORIZADO = ['no-autorizado', 'Credencial ausente o inválida.'];

function leerCuerpo(req) {
  return new Promise((resolve, reject) => {
    let total = 0; const partes = [];
    req.on('data', (c) => {
      total += c.length;
      if (total > TOPE_CUERPO) { reject(Object.assign(new Error('grande'), { status: 413 })); req.resume(); return; }
      partes.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(partes).toString('utf8')));
    req.on('error', reject);
  });
}

/**
 * @param {object} o
 * @param {() => object[]} o.dispositivos  dispositivos emparejados (con tokenHash)
 * @param {string} o.tokenHooks             token de los hooks de Claude Code
 * @param {{anotar: Function}} o.registro
 * @param {() => object} o.estado
 * @param {(evento: string, cuerpo: object) => object|null|Promise<object|null>} [o.alHook]
 * @param {string} o.version
 */
export function crearServidor({ dispositivos, tokenHooks, registro, estado, alHook = () => null, version }) {
  const srv = createServer(async (req, res) => {
    try {
      const puerto = srv.address()?.port;
      if (!hostValido(req.headers.host, puerto)) return error(res, 421, 'host-invalido', 'Host no permitido.');
      if (!origenValido(req.headers.origin)) return error(res, 403, 'origen-invalido', 'Origen no permitido.');
      if (req.method === 'OPTIONS') return error(res, 405, 'metodo-no-permitido', 'Método no permitido.');

      const url = new URL(req.url, 'http://127.0.0.1');
      const ruta = url.pathname;

      if (ruta === '/api/v1/salud' && req.method === 'GET') return enviar(res, 200, { ok: true, version });

      if (ruta.startsWith('/hooks/v1/')) {
        if (!autenticarHooks(req.headers.authorization, tokenHooks)) {
          registro.anotar({ tipo: 'auth', detalle: 'hooks ' + ruta, resultado: 'rechazado' });
          return error(res, 401, ...NO_AUTORIZADO);
        }
        const evento = ruta.slice('/hooks/v1/'.length);
        if (!EVENTOS_HOOK.has(evento)) return error(res, 404, 'no-encontrado', 'Evento desconocido.');
        if (req.method !== 'POST') return error(res, 405, 'metodo-no-permitido', 'Método no permitido.');
        let cuerpo;
        try { cuerpo = JSON.parse(await leerCuerpo(req)); }
        catch (e) { return e.status === 413 ? error(res, 413, 'demasiado-grande', 'Cuerpo demasiado grande.') : error(res, 400, 'json-invalido', 'JSON inválido.'); }
        const respuesta = await alHook(evento, cuerpo);
        return respuesta == null ? enviar(res, 200) : enviar(res, 200, respuesta);
      }

      if (ruta.startsWith('/api/v1/')) {
        const disp = autenticarDispositivo(req.headers.authorization, dispositivos());
        if (!disp) {
          registro.anotar({ tipo: 'auth', detalle: req.method + ' ' + ruta, resultado: 'rechazado' });
          return error(res, 401, ...NO_AUTORIZADO);
        }
        if (ruta === '/api/v1/estado' && req.method === 'GET') return enviar(res, 200, estado());
        return error(res, 404, 'no-encontrado', 'Ruta desconocida.');
      }

      return error(res, 404, 'no-encontrado', 'Ruta desconocida.');
    } catch (e) {
      registro.anotar({ tipo: 'error', detalle: e.message, resultado: 'fallo' });
      if (!res.headersSent) error(res, 500, 'interno', 'Error interno.');
    }
  });
  return srv;
}
