// T-02, T-04, T-08: credencial por dispositivo y token de hooks.
import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';

/** 256 bits aleatorios en base64url (43 caracteres). */
export function nuevaCredencial() {
  return randomBytes(32).toString('base64url');
}

/** En la PC solo se guarda esta huella, nunca la credencial. */
export function hashCredencial(credencial) {
  return createHash('sha256').update(String(credencial), 'utf8').digest('hex');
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

/** Devuelve el dispositivo dueño de la credencial, o null (ausente, mala, revocada). */
export function autenticarDispositivo(cabecera, dispositivos) {
  const cred = bearer(cabecera);
  if (!cred) return null;
  const huella = hashCredencial(cred);
  let encontrado = null;
  for (const d of dispositivos) {
    if (iguales(huella, d.tokenHash) && !d.revocado) encontrado = d;
  }
  return encontrado;
}

/** El token de hooks solo vale en /hooks/v1/*. Sin token configurado, nada entra. */
export function autenticarHooks(cabecera, tokenHooks) {
  if (typeof tokenHooks !== 'string' || tokenHooks === '') return false;
  const t = bearer(cabecera);
  return !!t && iguales(t, tokenHooks);
}
