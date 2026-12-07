// FR-002: arma el estado de la PC (fuentes inyectadas)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearEstadoPC } from '../src/metricas/estado-pc.js';

const t = (user, sys, idle) => ({ times: { user, nice: 0, sys, idle, irq: 0 } });

test('estado: cpu entre lecturas, memoria, discos, gpu y red del último muestreo', async () => {
  const lecturas = [[t(0, 0, 0)], [t(30, 10, 60)]];
  const e = crearEstadoPC({
    cpus: () => lecturas.shift(),
    memoria: () => ({ total: 16_000, libre: 4_000 }),
    unidades: ['C:\\', 'Z:\\'],
    statfs: async (u) => { if (u === 'Z:\\') throw new Error('no existe'); return { bsize: 4096, blocks: 1000, bavail: 250 }; },
    muestreo: () => ({ gpu: 12, red: 2.1 })
  });
  await e.actualizar();
  const pc = e.pc();
  assert.equal(pc.cpu, 40);                                    // (30+10)/100
  assert.equal(pc.ram, 75);
  assert.equal(pc.gpu, 12);
  assert.equal(pc.red, 2.1);
  assert.deepEqual(pc.discos, [{ unidad: 'C', porcentaje: 75 }]); // la unidad que falla no aparece
});

test('estado antes del primer muestreo: gpu y red null (la interfaz muestra «–»)', async () => {
  const e = crearEstadoPC({ cpus: () => [t(1, 1, 1)], memoria: () => ({ total: 1, libre: 1 }), unidades: [], statfs: async () => ({}), muestreo: () => null });
  await e.actualizar();
  assert.equal(e.pc().gpu, null);
  assert.equal(e.pc().red, null);
});
