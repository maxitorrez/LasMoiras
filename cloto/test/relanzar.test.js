// Relanzador (decisión del Señor 2026-12-21): si Láquesis muere (p. ej. Android la mata al
// actualizar el WebView del sistema), Cloto la vuelve a abrir por adb.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { argumentosVive, argumentosLanzar, crearRelanzador, accionesAdb, PAQUETE } from '../src/adb/relanzar.js';

test('accionesAdb.vive: pidof 0 con pid → viva; 1 → muerta; otro código → error (no decidir)', async () => {
  const con = (r) => accionesAdb(async () => r);
  assert.equal(await con({ codigo: 0, salida: '12345\n' }).vive('ZT322SDJS9'), true);
  assert.equal(await con({ codigo: 1, salida: '' }).vive('ZT322SDJS9'), false);
  await assert.rejects(con({ codigo: -1, salida: '' }).vive('ZT322SDJS9'));
});

test('accionesAdb.lanzar: am start con «Error:» en la salida cuenta como falla aunque salga 0', async () => {
  const con = (r) => accionesAdb(async () => r);
  assert.equal(await con({ codigo: 0, salida: 'Starting: Intent { cmp=ar.torres.moiras/.MainActivity }' }).lanzar('ZT322SDJS9'), 0);
  assert.notEqual(await con({ codigo: 0, salida: 'Error: Activity class {ar.torres.moiras/...} does not exist.' }).lanzar('ZT322SDJS9'), 0);
});

test('argumentos: pidof del paquete y am start de la actividad, por serie y sin shell de la PC', () => {
  assert.equal(PAQUETE, 'ar.torres.moiras');
  assert.deepEqual(argumentosVive('ZT322SDJS9'), ['-s', 'ZT322SDJS9', 'shell', 'pidof', 'ar.torres.moiras']);
  assert.deepEqual(argumentosLanzar('ZT322SDJS9'),
    ['-s', 'ZT322SDJS9', 'shell', 'am', 'start', '-n', 'ar.torres.moiras/.MainActivity']);
});

test('serie inválida → se rechaza', () => {
  assert.throws(() => argumentosVive('ZT32; reboot'), /serie/);
  assert.throws(() => argumentosLanzar(''), /serie/);
});

function armar({ vivas, codigoLanzar = 0, series = ['ZT322SDJS9'] }) {
  const lanzados = []; const avisos = []; let t = 1_000_000;
  const r = crearRelanzador({
    series: async () => series,
    vive: async (s) => vivas.has(s),
    lanzar: async (s) => { lanzados.push(s); return codigoLanzar; },
    avisar: (m) => avisos.push(m),
    ahora: () => t,
    esperaMs: 60_000
  });
  return { r, lanzados, avisos, avanzar: (ms) => { t += ms; } };
}

test('app viva → no se lanza nada', async () => {
  const { r, lanzados, avisos } = armar({ vivas: new Set(['ZT322SDJS9']) });
  await r.vuelta();
  assert.deepEqual(lanzados, []);
  assert.deepEqual(avisos, []);
});

test('app muerta → se relanza y se avisa', async () => {
  const { r, lanzados, avisos } = armar({ vivas: new Set() });
  await r.vuelta();
  assert.deepEqual(lanzados, ['ZT322SDJS9']);
  assert.deepEqual(avisos, ['Láquesis relanzada: ZT322SDJS9']);
});

test('no relanza en bucle: espera esperaMs entre intentos por teléfono', async () => {
  const { r, lanzados, avanzar } = armar({ vivas: new Set() });
  await r.vuelta();
  avanzar(30_000);
  await r.vuelta();
  assert.equal(lanzados.length, 1, 'dentro de la espera no reintenta');
  avanzar(30_000);
  await r.vuelta();
  assert.equal(lanzados.length, 2, 'vencida la espera reintenta');
});

test('lanzar falla (app no instalada) → aviso de falla una sola vez por racha', async () => {
  const { r, avisos, avanzar } = armar({ vivas: new Set(), codigoLanzar: 1 });
  await r.vuelta();
  avanzar(60_000);
  await r.vuelta();
  assert.deepEqual(avisos, ['no se pudo relanzar Láquesis: ZT322SDJS9']);
});

test('sin teléfonos o adb caído → no revienta', async () => {
  const r = crearRelanzador({
    series: async () => { throw new Error('adb no está'); },
    vive: async () => false, lanzar: async () => 0
  });
  await r.vuelta();
});

test('vive lanza error (teléfono desconectado a mitad) → no relanza ni revienta', async () => {
  const lanzados = [];
  const r = crearRelanzador({
    series: async () => ['ZT322SDJS9'],
    vive: async () => { throw new Error('device offline'); },
    lanzar: async (s) => { lanzados.push(s); return 0; }
  });
  await r.vuelta();
  assert.deepEqual(lanzados, []);
});
