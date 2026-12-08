// Servidores de proyectos (desarrollos-v1 §3, BR-007, T-07): se registran en la PC, nunca en el repositorio,
// y valen solo cuando el Señor confirmó en la PC su huella exacta (carpeta, programa, argumentos y puerto).
import { readFileSync, writeFileSync, statSync, existsSync, mkdirSync, renameSync } from 'node:fs';
import { dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { programaValido, TEXTO_PROHIBIDO } from '../acciones/catalogo.js';
import { protegerArchivoWindows } from '../almacen/dispositivos.js';

export const ID_DESARROLLO = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const CAMPOS = ['programa', 'argumentos', 'puerto'];

function motivo(id, s, puertoCloto) {
  if (!ID_DESARROLLO.test(id) || id === '.' || id === '..') return 'id inválido';
  if (s === null || typeof s !== 'object' || Array.isArray(s)) return 'no es un objeto';
  const extra = Object.keys(s).find((k) => !CAMPOS.includes(k));
  if (extra) return `campo no permitido «${extra.slice(0, 20)}»`;
  if (!programaValido(s.programa)) return 'programa inválido';
  const a = s.argumentos ?? [];
  if (!Array.isArray(a) || a.length > 10 || !a.every((x) => typeof x === 'string' && x.length <= 200 && !x.includes('"') && !TEXTO_PROHIBIDO.test(x))) return 'argumentos inválidos';
  if (!Number.isInteger(s.puerto) || s.puerto < 1024 || s.puerto > 65535 || s.puerto === puertoCloto) return 'puerto inválido';
  return null;
}

/** Valida servidores.json. Una entrada inválida se descarta con aviso; una forma general inválida da servidores: null. */
export function validarServidores(datos, { puertoCloto = 5330 } = {}) {
  const ok = datos !== null && typeof datos === 'object' && !Array.isArray(datos) && datos.version === 1
    && datos.servidores !== null && typeof datos.servidores === 'object' && !Array.isArray(datos.servidores)
    && Object.keys(datos).every((k) => k === 'version' || k === 'servidores');
  if (!ok) return { servidores: null, avisos: ['servidores.json inválido: se espera {version: 1, servidores: {...}}'] };
  const servidores = {}; const avisos = [];
  for (const [id, s] of Object.entries(datos.servidores)) {
    const m = motivo(id, s, puertoCloto);
    if (m) { avisos.push(`servidor «${String(id).slice(0, 64)}»: ${m}`); continue; }
    servidores[id] = Object.freeze({ programa: s.programa, argumentos: Object.freeze([...(s.argumentos ?? [])]), puerto: s.puerto });
  }
  return { servidores, avisos };
}

/** Huella de lo que el Señor confirma: cualquier cambio obliga a confirmar de nuevo. */
export function huellaServidor(id, carpeta, s) {
  const texto = JSON.stringify([id, carpeta, s.programa, [...s.argumentos], s.puerto]);
  return createHash('sha256').update(texto, 'utf8').digest('hex');
}

/** servidores.json: no se crea solo (lo escribe el Señor o Ares con su visto bueno); se relee al cambiar. */
export function crearServidores({ ruta, puertoCloto = 5330, avisar = () => {} }) {
  let vigente = {}; let marca = null;
  function lista() {
    try {
      if (!existsSync(ruta)) { vigente = {}; marca = null; return vigente; }
      const st = statSync(ruta); const m = `${st.mtimeMs}:${st.size}`;
      if (m !== marca) {
        marca = m;
        let datos = null;
        try { datos = JSON.parse(readFileSync(ruta, 'utf8')); } catch { datos = null; }
        const r = validarServidores(datos, { puertoCloto });
        if (r.servidores === null) avisar('servidores.json inválido: se sigue con el último válido');
        else { vigente = r.servidores; for (const a of r.avisos) avisar(a); }
      }
    } catch (e) { avisar('no se pudo leer servidores.json: ' + e.message); }
    return vigente;
  }
  return { lista };
}

/** Huellas confirmadas en la ventana de la PC, en un archivo con ACL solo del usuario. */
export function crearConfirmados({ ruta, proteger = protegerArchivoWindows }) {
  let huellas;
  const cargar = () => {
    if (huellas) return huellas;
    try {
      const d = JSON.parse(readFileSync(ruta, 'utf8'));
      huellas = new Set(Array.isArray(d?.huellas) ? d.huellas.filter((h) => typeof h === 'string' && /^[0-9a-f]{64}$/.test(h)) : []);
    } catch { huellas = new Set(); }
    return huellas;
  };
  return {
    tiene: (h) => cargar().has(h),
    agregar(h) {
      cargar().add(h);
      mkdirSync(dirname(ruta), { recursive: true });
      const tmp = ruta + '.tmp';
      writeFileSync(tmp, JSON.stringify({ version: 1, huellas: [...huellas] }, null, 2), 'utf8');
      renameSync(tmp, ruta);
      proteger(ruta);
    }
  };
}
