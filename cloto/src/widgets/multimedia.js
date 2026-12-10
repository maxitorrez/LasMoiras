// W6 (FR-016, widgets-v1): lo que suena en la PC. El ayudante PowerShell ya abierto lee la sesión multimedia de
// Windows (GlobalSystemMediaTransportControlsSessionManager) con la orden fija «media»; acá se valida y se recorta.
export const TOPE_TAPA = 256 * 1024;
const MAX_TEXTO = 120;
const ESTADOS = { Playing: 'reproduciendo', Paused: 'pausa', Stopped: 'detenido', Closed: 'detenido', Opened: 'detenido', Changing: 'reproduciendo' };

const limpio = (s, max = MAX_TEXTO) => {
  const t = s.replace(/[\p{Cc}\p{Cf}]/gu, '').replace(/\s+/g, ' ').trim();
  return t.length > max ? t.slice(0, max - 1) + '…' : t;
};
const segundos = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v < 1e7 ? v : null);

/** AUMID («Empresa.App_hash!App») o «app.exe» → nombre legible. */
function nombreApp(a) {
  if (typeof a !== 'string') return '';
  let n = a.includes('!') ? a.slice(a.lastIndexOf('!') + 1) : a;
  n = n.replace(/\.exe$/i, '');
  return limpio(n, 40);
}

function tapa(b64) {
  if (typeof b64 !== 'string' || b64.length === 0 || b64.length > Math.ceil(TOPE_TAPA / 3) * 4 + 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(b64)) return null;
  const b = Buffer.from(b64, 'base64');
  if (b.length === 0 || b.length > TOPE_TAPA) return null;
  if (b.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) return { tipo: 'image/png', datos: b64 };
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { tipo: 'image/jpeg', datos: b64 };
  return null;
}

/** Respuesta del ayudante → dato para el teléfono, o { sinDatos: true }. */
export function normalizarMedia(r, ahora = Date.now()) {
  if (!r || typeof r !== 'object' || r.ok !== true || r.sesion !== true || typeof r.titulo !== 'string') return { sinDatos: true };
  return {
    app: nombreApp(r.app),
    titulo: limpio(r.titulo),
    artista: typeof r.artista === 'string' ? limpio(r.artista) : '',
    estado: ESTADOS[r.estado] ?? 'detenido',
    pos: segundos(r.pos), fin: segundos(r.fin),
    tapa: tapa(r.tapa),
    ts: ahora
  };
}

/** Fuente W6: cada tick pregunta al ayudante solo si hubo contacto del teléfono (widgets-v1 §1). */
export function crearMultimedia({ ayudante, activo = () => true, ahora = Date.now }) {
  let dato = { sinDatos: true };
  return {
    async tick() {
      if (!activo()) return;
      let r = null;
      try { r = await ayudante.orden('media'); } catch { r = null; }
      dato = normalizarMedia(r, ahora());
    },
    dato: () => dato
  };
}
