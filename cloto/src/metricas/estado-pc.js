// FR-002: estado de la PC. Las fuentes se inyectan para poder probarlo.
import os from 'node:os';
import { statfs as statfsReal } from 'node:fs/promises';
import { usoCpu, usoMemoria, usoDisco } from './metricas.js';

export const UNIDADES = ['C:\\', 'P:\\', 'E:\\'];

export function crearEstadoPC({
  cpus = os.cpus,
  memoria = () => ({ total: os.totalmem(), libre: os.freemem() }),
  unidades = UNIDADES,
  statfs = statfsReal,
  muestreo = () => null
} = {}) {
  let anterior = cpus();
  let pc = { cpu: null, ram: null, gpu: null, red: null, discos: [] };

  return {
    async actualizar() {
      const actual = cpus();
      const cpu = usoCpu(anterior, actual);
      anterior = actual;
      const m = memoria();
      const discos = await Promise.allSettled(unidades.map(async (u) => usoDisco(u, await statfs(u))));
      const g = muestreo();
      pc = {
        cpu,
        ram: usoMemoria(m.total, m.libre).porcentaje,
        gpu: g ? g.gpu : null,
        red: g ? g.red : null,
        discos: discos.filter((d) => d.status === 'fulfilled').map((d) => ({ unidad: d.value.unidad[0], porcentaje: d.value.porcentaje }))
      };
    },
    pc: () => pc
  };
}
