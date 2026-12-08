// T-02, T-04, T-08: credencial por dispositivo (clave de firma, protocolo v1) y token de hooks.
import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';
import { firmaPedido, igualesHex } from './protocolo.js';

const VENTANA_TS_MS = 30_000;
const MEMORIA_NONCE_MS = 60_000;
const FORMATO = /^Moiras disp=([A-Za-z0-9-]{1,64}), ts=(\d{1,16}), nonce=([0-9a-f]{32}), firma=([0-9a-f]{64})$/;

/** 256 bits aleatorios en base64url (43 caracteres). */
export function nuevaCredencial() {
  return randomBytes(32).toString('base64url');
}

function bearer(cabecera) {
  if (typeof cabecera !== 'string') return null;
  const m = /^Bearer ([A-Za-z0-9_-]{1,512})$/.exec(cabecera);
  return m ? m[1] : null;
}

// Se comparan huellas de igual largo: tiempo constante sin filtrar el largo del secreto.
function iguales(a, b) {
  const x = createHash('sha256').update(a).digest();
  const y = createHash('sha256').update(b).digest();
  return timingSafeEqual(x, y);
}

/**
 * Verificador de pedidos firmados. Guarda la caché de nonces (60 s por dispositivo).
 * verificar() → { estado: 'ok' | 'revocado' | 'invalido', dispositivo?, nonce? }
 *  - 'ok': pedido auténtico de un dispositivo vigente.
 *  - 'revocado': pedido auténtico (firma, ts y nonce válidos) de un dispositivo revocado.
 *  - 'invalido': todo lo demás; no se distingue el motivo hacia afuera.
 */
export function crearVerificador({ ahora = Date.now } = {}) {
  const vistos = new Map();   // disp → Map(nonce → ts en que se vio)

  function podar(mapa, t) {
    for (const [n, visto] of mapa) if (t - visto > MEMORIA_NONCE_MS) mapa.delete(n);
  }

  return {
    verificar({ cabecera, metodo, ruta, cuerpo = '', dispositivos }) {
      const invalido = { estado: 'invalido' };
      const m = typeof cabecera === 'string' ? FORMATO.exec(cabecera) : null;
      if (!m) return invalido;
      const [, disp, tsTexto, nonce, firma] = m;
      const d = dispositivos.find((x) => x.id === disp);
      if (!d || typeof d.credencial !== 'string' || d.credencial === '') return invalido;

      // La firma se calcula siempre que el dispositivo existe, para no distinguir el motivo por tiempo.
      const esperada = firmaPedido(d.credencial, { metodo, ruta, ts: tsTexto, nonce, cuerpo });
      const firmaOk = igualesHex(esperada, firma);
      const t = ahora();
      const tsOk = Number.isSafeInteger(Number(tsTexto)) && Math.abs(Number(tsTexto) - t) <= VENTANA_TS_MS;
      if (!firmaOk || !tsOk) return invalido;

      let mapa = vistos.get(disp);
      if (!mapa) { mapa = new Map(); vistos.set(disp, mapa); }
      podar(mapa, t);
      if (mapa.has(nonce)) return invalido;
      mapa.set(nonce, t);   // solo se recuerdan pedidos auténticos: un atacante no llena la caché

      const ts = Number(tsTexto);   // T-22: el servidor rechaza en rutas con efecto los ts anteriores a su arranque
      return d.revocado ? { estado: 'revocado', dispositivo: d, nonce, ts } : { estado: 'ok', dispositivo: d, nonce, ts };
    }
  };
}

/** El token de hooks solo vale en /hooks/v1/*. Sin token configurado, nada entra. */
export function autenticarHooks(cabecera, tokenHooks) {
  if (typeof tokenHooks !== 'string' || tokenHooks === '') return false;
  const t = bearer(cabecera);
  return !!t && iguales(t, tokenHooks);
}
