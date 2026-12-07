// Cálculos puros de métricas. usoCpu/usoMemoria/usoDisco portados de PanelAres (commit a174184, src/metricas.js).

const r1 = (n) => Math.round(n * 10) / 10;

/** % de CPU ocupada entre dos lecturas de os.cpus(). null si cambió la cantidad de núcleos. */
export function usoCpu(antes, ahora) {
  if (antes.length !== ahora.length) return null;
  let total = 0;
  let ocioso = 0;
  ahora.forEach((c, i) => {
    for (const k of Object.keys(c.times)) total += c.times[k] - antes[i].times[k];
    ocioso += c.times.idle - antes[i].times.idle;
  });
  return total > 0 ? r1(((total - ocioso) / total) * 100) : 0;
}

export function usoMemoria(total, libre) {
  const usada = total - libre;
  return { total, usada, porcentaje: total > 0 ? r1((usada / total) * 100) : 0 };
}

export function usoDisco(unidad, { bsize, blocks, bavail }) {
  const total = bsize * blocks;
  const libre = bsize * bavail;
  return { unidad, total, libre, porcentaje: total > 0 ? r1(((total - libre) / total) * 100) : 0 };
}

const numero = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);

/** Línea del muestreador: {"gpu":<% motores 3D>,"rx":<B/s>,"tx":<B/s>} → { gpu %, red MB/s }. */
export function leerLineaMuestreo(linea) {
  let d;
  try { d = JSON.parse(linea); } catch { return null; }
  if (!d || typeof d !== 'object') return null;
  const gpu = numero(d.gpu);
  const rx = numero(d.rx); const tx = numero(d.tx);
  return {
    gpu: gpu === null ? null : Math.min(100, r1(gpu)),
    red: rx === null || tx === null ? null : r1((rx + tx) / 1_000_000)
  };
}
