// Logos a color de los atajos (panel-v1 §5). Solo lectura de bytes: no ejecuta nada ni usa PowerShell.
// Cualquier dato malformado da «sin logo» (null); nunca tira error hacia afuera.
import { openSync, readSync, closeSync, fstatSync, readFileSync, statSync, existsSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';
import { dirname, isAbsolute, join } from 'node:path';

const FIRMA_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const TOPE_LOGO = 256 * 1024;
const TOPE_RECURSOS = 32 * 1024 * 1024;
const TOPE_ICO = 4 * 1024 * 1024;
const LADO_MAX = 512;
const LADO_BUSCADO = 96;
const RT_ICON = 3, RT_GROUP_ICON = 14;

/** Ancho de un PNG válido (firma + IHDR, cuadrado, ≤ 512 px) o null. */
function ladoPng(b) {
  if (!Buffer.isBuffer(b) || b.length < 33 || !b.subarray(0, 8).equals(FIRMA_PNG) || b.toString('latin1', 12, 16) !== 'IHDR') return null;
  const w = b.readUInt32BE(16), h = b.readUInt32BE(20);
  return w >= 1 && w <= LADO_MAX && w === h ? w : null;
}

function chunk(tipo, datos) {
  const t = Buffer.from(tipo, 'latin1');
  const largo = Buffer.alloc(4); largo.writeUInt32BE(datos.length);
  const c = Buffer.alloc(4); c.writeUInt32BE(crc32(Buffer.concat([t, datos])) >>> 0);
  return Buffer.concat([largo, t, datos, c]);
}

/** Mapa de bits de icono de 32 bits (BITMAPINFOHEADER, XOR + máscara AND) → PNG RGBA. Otro formato → null. */
export function pngDeDib(dib) {
  try {
    if (!Buffer.isBuffer(dib) || dib.length < 40) return null;
    const cab = dib.readUInt32LE(0), w = dib.readInt32LE(4), altoTotal = dib.readInt32LE(8);
    const bpp = dib.readUInt16LE(14), compresion = dib.readUInt32LE(16);
    if (cab < 40 || cab > 256 || bpp !== 32 || compresion !== 0 || w < 1 || w > 256) return null;
    const h = Math.abs(altoTotal) === 2 * w ? w : Math.abs(altoTotal);
    if (h !== w) return null;
    const deAbajo = altoTotal > 0;
    if (cab + w * h * 4 > dib.length) return null;
    const filaMascara = Math.ceil(w / 32) * 4;
    const inicioMascara = cab + w * h * 4;
    const hayMascara = inicioMascara + filaMascara * h <= dib.length;
    let algunAlfa = false;
    for (let i = 0; i < w * h; i++) if (dib[cab + i * 4 + 3] !== 0) { algunAlfa = true; break; }
    const crudo = Buffer.alloc((w * 4 + 1) * h);
    for (let y = 0; y < h; y++) {
      const fy = deAbajo ? h - 1 - y : y;
      const o = y * (w * 4 + 1);   // byte de filtro 0
      for (let x = 0; x < w; x++) {
        const s = cab + (fy * w + x) * 4, d = o + 1 + x * 4;
        crudo[d] = dib[s + 2]; crudo[d + 1] = dib[s + 1]; crudo[d + 2] = dib[s];
        if (algunAlfa) crudo[d + 3] = dib[s + 3];
        else if (hayMascara) crudo[d + 3] = (dib[inicioMascara + fy * filaMascara + (x >> 3)] >> (7 - (x & 7))) & 1 ? 0 : 255;
        else crudo[d + 3] = 255;
      }
    }
    const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
    return Buffer.concat([FIRMA_PNG, chunk('IHDR', ihdr), chunk('IDAT', deflateSync(crudo, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
  } catch { return null; }
}

/** De una lista de imágenes de icono, el mejor PNG: la más chica de ≥ 96 px; si no hay, la más grande. */
function elegir(imagenes) {
  const usables = [];
  for (const datos of imagenes) {
    if (!Buffer.isBuffer(datos) || datos.length < 40) continue;
    const lp = ladoPng(datos);
    if (lp) { usables.push({ lado: lp, png: () => datos }); continue; }
    if (datos.readUInt32LE(0) >= 40 && datos.readUInt16LE(14) === 32) {
      const w = datos.readInt32LE(4);
      if (w >= 1 && w <= 256) usables.push({ lado: w, png: () => pngDeDib(datos) });
    }
  }
  const orden = [...usables.filter((u) => u.lado >= LADO_BUSCADO).sort((a, b) => a.lado - b.lado),
    ...usables.filter((u) => u.lado < LADO_BUSCADO).sort((a, b) => b.lado - a.lado)];
  for (const u of orden) {
    const p = u.png();
    if (p && p.length <= TOPE_LOGO && ladoPng(p)) return p;
  }
  return null;
}

/** Archivo .ico → PNG o null. */
export function pngDeIco(b) {
  try {
    if (!Buffer.isBuffer(b) || b.length < 6 || b.readUInt16LE(0) !== 0 || b.readUInt16LE(2) !== 1) return null;
    const n = b.readUInt16LE(4);
    if (n < 1 || 6 + 16 * n > b.length) return null;
    const imagenes = [];
    for (let i = 0; i < n; i++) {
      const e = 6 + 16 * i, largo = b.readUInt32LE(e + 8), pos = b.readUInt32LE(e + 12);
      if (largo > 0 && largo <= TOPE_ICO && pos + largo <= b.length) imagenes.push(b.subarray(pos, pos + largo));
    }
    return elegir(imagenes);
  } catch { return null; }
}

/**
 * Ejecutable PE → PNG del primer grupo de iconos, o null.
 * @param {(pos: number, largo: number) => Buffer} leer  lee del archivo (puede devolver menos bytes)
 */
export function pngDePe(leer) {
  try {
    const dos = leer(0, 64);
    if (dos.length < 64 || dos.toString('latin1', 0, 2) !== 'MZ') return null;
    const e = dos.readUInt32LE(0x3c);
    if (e > 64 * 1024 * 1024) return null;
    const coff = leer(e, 24);
    if (coff.length < 24 || coff.toString('latin1', 0, 4) !== 'PE\0\0') return null;
    const nSecciones = coff.readUInt16LE(6), largoOpcional = coff.readUInt16LE(20);
    if (nSecciones < 1 || nSecciones > 96 || largoOpcional < 96) return null;
    const opc = leer(e + 24, largoOpcional);
    if (opc.length < largoOpcional) return null;
    const magia = opc.readUInt16LE(0);
    const baseDirs = magia === 0x10b ? 96 : magia === 0x20b ? 112 : -1;
    if (baseDirs < 0 || baseDirs + 24 > largoOpcional) return null;
    if (opc.readUInt32LE(baseDirs - 4) < 3) return null;   // NumberOfRvaAndSizes: hace falta el directorio 2 (recursos)
    const rvaRecursos = opc.readUInt32LE(baseDirs + 16);
    if (!rvaRecursos) return null;
    const tabla = leer(e + 24 + largoOpcional, 40 * nSecciones);
    if (tabla.length < 40 * nSecciones) return null;
    let sec = null;
    for (let i = 0; i < nSecciones; i++) {
      const o = 40 * i;
      const va = tabla.readUInt32LE(o + 12), tam = Math.max(tabla.readUInt32LE(o + 8), tabla.readUInt32LE(o + 16));
      if (rvaRecursos >= va && rvaRecursos < va + tam) sec = { va, crudo: tabla.readUInt32LE(o + 20), largo: tabla.readUInt32LE(o + 16) };
    }
    if (!sec || sec.largo < 16 || sec.largo > TOPE_RECURSOS) return null;
    const rs = leer(sec.crudo, sec.largo);
    const raiz = rvaRecursos - sec.va;
    if (rs.length < sec.largo || raiz + 16 > rs.length) return null;

    // Directorio de recursos: devuelve [{ id, sub, off }] de las entradas por número.
    const entradas = (off) => {
      if (off < 0 || off + 16 > rs.length) return [];
      const nombradas = rs.readUInt16LE(off + 12), conId = rs.readUInt16LE(off + 14);
      const total = nombradas + conId;
      if (total > 4096 || off + 16 + 8 * total > rs.length) return [];
      const r = [];
      for (let i = 0; i < total; i++) {
        const p = off + 16 + 8 * i, nombre = rs.readUInt32LE(p), dato = rs.readUInt32LE(p + 4);
        r.push({ id: nombre & 0x80000000 ? null : nombre, sub: (dato & 0x80000000) !== 0, off: raiz + (dato & 0x7fffffff) });
      }
      return r;
    };
    // Primer dato (idioma) bajo un nombre → bytes del recurso.
    const datos = (entrada) => {
      if (!entrada || !entrada.sub) return null;
      const idioma = entradas(entrada.off)[0];
      if (!idioma || idioma.sub || idioma.off + 8 > rs.length) return null;
      const rva = rs.readUInt32LE(idioma.off), largo = rs.readUInt32LE(idioma.off + 4);
      const o = rva - sec.va;
      if (o < 0 || largo < 1 || o + largo > rs.length) return null;
      return rs.subarray(o, o + largo);
    };
    const tipos = entradas(raiz);
    const grupos = tipos.find((t) => t.id === RT_GROUP_ICON && t.sub);
    const iconos = tipos.find((t) => t.id === RT_ICON && t.sub);
    if (!grupos || !iconos) return null;
    const grupo = datos(entradas(grupos.off)[0]);
    if (!grupo || grupo.length < 6 || grupo.readUInt16LE(2) !== 1) return null;
    const n = grupo.readUInt16LE(4);
    if (n < 1 || 6 + 14 * n > grupo.length) return null;
    const porId = new Map(entradas(iconos.off).filter((x) => x.id !== null).map((x) => [x.id, x]));
    const imagenes = [];
    for (let i = 0; i < n; i++) {
      const d = datos(porId.get(grupo.readUInt16LE(6 + 14 * i + 12)));
      if (d) imagenes.push(d);
    }
    return elegir(imagenes);
  } catch { return null; }
}

/** Ruta de .exe, .ico o .png → PNG o null. */
export function pngDeArchivo(ruta) {
  try {
    const ext = String(ruta).toLowerCase().match(/\.(exe|ico|png)$/)?.[1];
    if (!ext) return null;
    if (ext === 'png') {
      if (statSync(ruta).size > TOPE_LOGO) return null;
      const b = readFileSync(ruta);
      return ladoPng(b) ? b : null;
    }
    if (ext === 'ico') return statSync(ruta).size > TOPE_ICO ? null : pngDeIco(readFileSync(ruta));
    const fd = openSync(ruta, 'r');
    try {
      const tam = fstatSync(fd).size;
      const leer = (pos, largo) => {
        if (pos < 0 || pos >= tam || largo < 1) return Buffer.alloc(0);
        const b = Buffer.alloc(Math.min(largo, tam - pos, TOPE_RECURSOS));
        const n = readSync(fd, b, 0, b.length, pos);
        return b.subarray(0, n);
      };
      return pngDePe(leer);
    } finally { closeSync(fd); }
  } catch { return null; }
}

/** De dónde sale el logo de una acción (panel-v1 §5), o null si no tiene. */
export function fuenteDelLogo(a, { env = process.env, existe = existsSync } = {}) {
  if (!a || a.tipo !== 'programa') return null;
  if (a.logo) return a.logo;
  const apps = env.LOCALAPPDATA ? join(env.LOCALAPPDATA, 'Microsoft', 'WindowsApps').toLowerCase() : null;
  if (apps && dirname(a.programa).toLowerCase() === apps) {
    // Un alias (wt.exe) lanza otro programa: su logo es el del programa lanzado. Nunca rutas UNC (no se leen por red).
    const lanzado = [...(a.argumentos ?? [])].reverse()
      .find((x) => /\.exe$/i.test(x) && isAbsolute(x) && !x.startsWith('\\\\') && !x.startsWith('//') && existe(x));
    if (lanzado) return lanzado;
  }
  return a.programa;
}

/** Logos del catálogo como data URI, con caché por ruta + fecha + tamaño. */
export function crearLogos({ catalogo, extraer = pngDeArchivo, estadoDe = statSync, env = process.env, existe = existsSync }) {
  const cache = new Map();   // ruta → { marca, uri }
  function todos() {
    const r = {};
    for (const a of catalogo()) {
      const ruta = fuenteDelLogo(a, { env, existe });
      if (!ruta) continue;
      let marca;
      try { const st = estadoDe(ruta); marca = `${st.mtimeMs}:${st.size}`; } catch { continue; }
      let c = cache.get(ruta);
      if (!c || c.marca !== marca) {
        let png = null;
        try { png = extraer(ruta); } catch { png = null; }
        c = { marca, uri: png ? 'data:image/png;base64,' + png.toString('base64') : null };
        cache.set(ruta, c);
      }
      if (c.uri) r[a.id] = c.uri;
    }
    return r;
  }
  return { todos };
}
