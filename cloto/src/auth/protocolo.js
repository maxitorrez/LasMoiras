// Protocolo v1 (docs/architecture/protocolo-v1.md): primitivas compartidas por el servidor, el
// emparejador, las pruebas y los scripts. H = SHA-256 hex; MAC = HMAC-SHA256 hex.
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

/** Huella SHA-256 (hex minúscula) de una cadena UTF-8 o de bytes. */
export const H = (x) => createHash('sha256').update(typeof x === 'string' ? Buffer.from(x, 'utf8') : x).digest('hex');

/** HMAC-SHA256 (hex minúscula). `clave` es una cadena (sus bytes UTF-8) o un Buffer. */
export const MAC = (clave, x) => createHmac('sha256', clave).update(x, 'utf8').digest('hex');

/** Una clave dada en hex (kc) se usa como los bytes que representa. */
const claveHex = (hex) => Buffer.from(hex, 'hex');

/** Comparación en tiempo constante de dos cadenas hex de igual largo (false si no lo son). */
export function igualesHex(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  const x = Buffer.from(a, 'utf8'); const y = Buffer.from(b, 'utf8');
  return timingSafeEqual(x, y);
}

export const nuevoNonce = () => randomBytes(16).toString('hex');

/** firma = MAC(credencial, METODO \n RUTA \n ts \n nonce \n H(cuerpo)) */
export function firmaPedido(credencial, { metodo, ruta, ts, nonce, cuerpo = '' }) {
  return MAC(credencial, `${metodo}\n${ruta}\n${ts}\n${nonce}\n${H(cuerpo)}`);
}

export function cabeceraAutorizacion(disp, credencial, { metodo, ruta, ts, nonce, cuerpo = '' }) {
  return `Moiras disp=${disp}, ts=${ts}, nonce=${nonce}, firma=${firmaPedido(credencial, { metodo, ruta, ts, nonce, cuerpo })}`;
}

/** X-Moiras-Firma = MAC(credencial, "resp\n" + nonce + "\n" + STATUS + "\n" + H(cuerpoRespuesta)) */
export const firmaRespuesta = (credencial, nonce, status, cuerpo = '') => MAC(credencial, `resp\n${nonce}\n${status}\n${H(cuerpo)}`);

/** kc = MAC(codigo, "moiras-emparejar\n" + id) */
export const claveCodigo = (codigo, id) => MAC(codigo, `moiras-emparejar\n${id}`);

/** prueba = MAC(hex(kc), "confirmar\n" + id) */
export const pruebaConfirmacion = (kc, id) => MAC(claveHex(kc), `confirmar\n${id}`);

/** firma de la respuesta de confirmación = MAC(hex(kc), "resp-emparejar\n" + id + "\n" + STATUS + "\n" + H(cuerpo)) */
export const firmaConfirmacion = (kc, id, status, cuerpo) => MAC(claveHex(kc), `resp-emparejar\n${id}\n${status}\n${H(cuerpo)}`);
