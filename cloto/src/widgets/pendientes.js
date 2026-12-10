// W10 (FR-020, widgets-v1 §5c): casillas sin marcar de la sección «Pendientes» de cada RESUMEN en curso.
// Solo lectura: el archivo se abre, se leen a lo sumo 256 KiB y se cierra.
import { openSync, readSync, closeSync } from 'node:fs';
import { join } from 'node:path';

const POR_PROYECTO = 10;
const TOTAL = 60;
const LARGO = 140;
const TOPE_LECTURA = 256 * 1024;
export const INTERVALO_MS = 30_000;   // AC-037: con el tick de 5 s y el sondeo de 10 s del teléfono queda < 1 min

const TITULO = /^#{2,3}\s+(?:\d+\.\s*)?Pendientes\b/i;
const OTRO_TITULO = /^#{1,3}\s/;
const CASILLA = /^\s*[-*]\s+\[ \]\s+(.*)$/;

function limpio(t) {
  const s = t.replace(/[\p{Cc}\p{Cf}]/gu, '').replace(/\*\*|__|`/g, '').replace(/\s+/g, ' ').trim();
  return s.length > LARGO ? s.slice(0, LARGO - 1) + '…' : s;
}

/** Del texto de un RESUMEN: hasta 10 pendientes sin marcar de su sección «Pendientes». */
export function extraerPendientes(texto) {
  const lista = []; let dentro = false;
  for (const linea of String(texto).split(/\r?\n/)) {
    if (TITULO.test(linea)) { dentro = true; continue; }
    if (dentro && OTRO_TITULO.test(linea)) break;
    if (!dentro) continue;
    const m = CASILLA.exec(linea);
    if (!m) continue;
    const t = limpio(m[1]);
    if (t) lista.push(t);
    if (lista.length >= POR_PROYECTO) break;
  }
  return lista;
}

function leerInicio(ruta) {
  const fd = openSync(ruta, 'r');
  try {
    const b = Buffer.alloc(TOPE_LECTURA);
    return b.subarray(0, readSync(fd, b, 0, b.length, 0)).toString('utf8');
  } finally { closeSync(fd); }
}

/** @param {{listar: () => {id: string, carpeta: string}[], leer?: (ruta: string) => string, activo: () => boolean}} o */
export function crearPendientes({ listar, leer = leerInicio, activo, ahora = Date.now, intervaloMs = INTERVALO_MS }) {
  let dato = { sinDatos: true }; let ultimo = -Infinity;
  return {
    async tick() {
      if (!activo() || ahora() - ultimo < intervaloMs) return;
      ultimo = ahora();
      const proyectos = []; let total = 0;
      for (const d of listar()) {
        if (total >= TOTAL) break;
        let texto;
        try { texto = leer(join(d.carpeta, 'resumen', 'RESUMEN.md')); } catch { continue; }
        const p = extraerPendientes(texto).slice(0, TOTAL - total);
        if (!p.length) continue;
        total += p.length;
        proyectos.push({ id: d.id, pendientes: p });
      }
      dato = { proyectos, ts: ultimo };
    },
    dato: () => dato
  };
}
