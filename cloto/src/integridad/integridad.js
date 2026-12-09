// Integridad de lo que se ejecuta (integridad-v1, M-1): clave propia cifrada con DPAPI y huellas HMAC
// de cada acción o servidor que el Señor confirmó en la PC.
import { randomBytes, createHmac } from 'node:crypto';
import { readFileSync, writeFileSync, statSync, mkdirSync, renameSync } from 'node:fs';
import { dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { protegerArchivoWindows } from '../almacen/dispositivos.js';

const HEX64 = /^[0-9a-f]{64}$/;

// DPAPI (usuario actual) por PowerShell. El dato viaja por stdin en base64; el texto del comando es fijo.
const PS_DPAPI = (op) => 'Add-Type -AssemblyName System.Security; ' +
  '$b = [Convert]::FromBase64String([Console]::In.ReadToEnd().Trim()); ' +
  `$r = [System.Security.Cryptography.ProtectedData]::${op}($b, $null, [System.Security.Cryptography.DataProtectionScope]::CurrentUser); ` +
  '[Console]::Out.Write([Convert]::ToBase64String($r))';

function dpapi(op, dato) {
  const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', PS_DPAPI(op)],
    { input: Buffer.from(dato).toString('base64'), encoding: 'utf8', shell: false, windowsHide: true, timeout: 20000 });
  const salida = (r.stdout || '').trim();
  if (r.error || r.status !== 0 || !/^[A-Za-z0-9+/=]+$/.test(salida)) throw new Error('DPAPI ' + op + ' falló');
  return Buffer.from(salida, 'base64');
}
export const cifrarDpapi = (dato) => dpapi('Protect', dato);
export const descifrarDpapi = (dato) => dpapi('Unprotect', dato);

/** Clave de 32 bytes: se lee del disco (cifrada) o se crea. Si no se puede descifrar, se reemplaza y se avisa. */
export function crearClave({ ruta, cifrar = cifrarDpapi, descifrar = descifrarDpapi, proteger = protegerArchivoWindows, avisar = () => {} }) {
  try {
    const k = descifrar(readFileSync(ruta));
    if (Buffer.isBuffer(k) && k.length === 32) return k;
    throw new Error('largo');
  } catch (e) {
    if (e.code !== 'ENOENT') avisar('la clave de integridad no se pudo leer: se crea una nueva y hay que volver a confirmar en la PC');
  }
  const k = randomBytes(32);
  mkdirSync(dirname(ruta), { recursive: true });
  const tmp = ruta + '.tmp';
  writeFileSync(tmp, cifrar(k));
  renameSync(tmp, ruta);
  proteger(ruta);
  return k;
}

/** HMAC-SHA256(clave, JSON de las partes) en hex. */
export const huella = (clave, partes) => createHmac('sha256', clave).update(JSON.stringify(partes), 'utf8').digest('hex');

/** Huellas confirmadas en la PC ({version: 2, huellas}); se relee si el archivo cambia. Las v1 (sin clave) se descartan. */
export function crearHuellas({ ruta, proteger = protegerArchivoWindows }) {
  let huellas = new Set(); let marca = null;
  function cargar() {
    let m = null;
    try { const st = statSync(ruta); m = `${st.mtimeMs}:${st.size}`; } catch { m = 'sin-archivo'; }
    if (m === marca) return huellas;
    marca = m; huellas = new Set();
    try {
      const d = JSON.parse(readFileSync(ruta, 'utf8'));
      if (d?.version === 2 && Array.isArray(d.huellas)) for (const h of d.huellas) if (typeof h === 'string' && HEX64.test(h)) huellas.add(h);
    } catch { /* sin archivo o roto: ninguna confirmada */ }
    return huellas;
  }
  return {
    tiene: (h) => cargar().has(h),
    agregar(h) {
      if (typeof h !== 'string' || !HEX64.test(h)) throw new Error('huella inválida');
      const s = cargar(); s.add(h);
      mkdirSync(dirname(ruta), { recursive: true });
      const tmp = ruta + '.tmp';
      writeFileSync(tmp, JSON.stringify({ version: 2, huellas: [...s] }, null, 2), 'utf8');
      renameSync(tmp, ruta);
      proteger(ruta);
      const st = statSync(ruta); marca = `${st.mtimeMs}:${st.size}`;
    }
  };
}
