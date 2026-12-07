// Portado de PanelAres (commit a174184, test/metricas.test.js) — ADR-002. Más los nuevos de GPU y red.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { usoCpu, usoMemoria, usoDisco, leerLineaMuestreo } from '../src/metricas/metricas.js';

const t = (user, sys, idle) => ({ times: { user, nice: 0, sys, idle, irq: 0 } });

test('M-01 usoCpu: porcentaje ocupado entre dos lecturas', () => {
  // núcleo 1: 100 de 200 ocupado; núcleo 2: 50 de 200 ocupado → 150/400 = 37.5 %
  const antes = [t(100, 0, 100), t(0, 0, 0)];
  const ahora = [t(150, 50, 200), t(25, 25, 150)];
  assert.equal(usoCpu(antes, ahora), 37.5);
});

test('M-02 usoCpu: sin tiempo transcurrido devuelve 0, no NaN', () => {
  const a = [t(10, 10, 10)];
  assert.equal(usoCpu(a, a), 0);
});

test('M-03 usoCpu: distinta cantidad de núcleos devuelve null', () => {
  assert.equal(usoCpu([t(1, 1, 1)], [t(1, 1, 1), t(1, 1, 1)]), null);
});

test('M-04 usoMemoria: bytes y porcentaje usado redondeado a 1 decimal', () => {
  assert.deepEqual(usoMemoria(16_000, 4_000), { total: 16_000, usada: 12_000, porcentaje: 75 });
  assert.deepEqual(usoMemoria(3, 2), { total: 3, usada: 1, porcentaje: 33.3 });
});

test('M-05 usoMemoria: total 0 no divide por cero', () => {
  assert.deepEqual(usoMemoria(0, 0), { total: 0, usada: 0, porcentaje: 0 });
});

test('M-06 usoDisco: calcula desde statfs (bsize × blocks / bavail)', () => {
  const r = usoDisco('C:\\', { bsize: 4096, blocks: 1000, bavail: 250 });
  assert.deepEqual(r, { unidad: 'C:\\', total: 4_096_000, libre: 1_024_000, porcentaje: 75 });
});

// Línea JSON del muestreador de PowerShell: {"gpu":<suma motores 3D>,"rx":<B/s>,"tx":<B/s>}
test('M-07 muestreo: GPU con tope 100, red en MB/s con 1 decimal', () => {
  // red = (1_500_000 + 600_000) / 1_000_000 = 2.1 MB/s
  assert.deepEqual(leerLineaMuestreo('{"gpu":37,"rx":1500000,"tx":600000}'), { gpu: 37, red: 2.1 });
  assert.deepEqual(leerLineaMuestreo('{"gpu":140,"rx":0,"tx":0}'), { gpu: 100, red: 0 });
});

test('M-08 muestreo: valores ausentes o negativos → null; línea basura → null', () => {
  assert.deepEqual(leerLineaMuestreo('{"rx":1000000,"tx":0}'), { gpu: null, red: 1 });
  assert.deepEqual(leerLineaMuestreo('{"gpu":-3,"rx":"x","tx":0}'), { gpu: null, red: null });
  assert.equal(leerLineaMuestreo('Get-CimInstance : error'), null);
  assert.equal(leerLineaMuestreo(''), null);
});
