// Túnel USB: Cloto mantiene `adb reverse tcp:5330 tcp:5330` para cada teléfono conectado.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { argumentosReverse, argumentosQuitar, crearVigiaReverse } from '../src/adb/reverso.js';

test('argumentos: por serie, sin shell', () => {
  assert.deepEqual(argumentosReverse('ZE223DXZ46', 5330), ['-s', 'ZE223DXZ46', 'reverse', 'tcp:5330', 'tcp:5330']);
});

test('serie con caracteres raros → se rechaza', () => {
  assert.throws(() => argumentosReverse('ZE22; rm -rf', 5330), /serie/);
  assert.throws(() => argumentosReverse('', 5330), /serie/);
});

test('vigía: cada vuelta asegura el túnel de los teléfonos conectados y avisa los cambios una sola vez', async () => {
  const llamadas = []; const avisos = [];
  let series = ['ZE223DXZ46'];
  const vigia = crearVigiaReverse({
    puerto: 5330,
    series: async () => series,
    ejecutar: async (args) => { llamadas.push(args); return 0; },
    avisar: (m) => avisos.push(m)
  });
  await vigia.vuelta();
  await vigia.vuelta();
  assert.equal(llamadas.length, 2, 'se reafirma en cada vuelta (adb lo pierde al reconectar)');
  assert.deepEqual(avisos, ['túnel listo: ZE223DXZ46']);
  series = [];
  await vigia.vuelta();
  assert.deepEqual(avisos, ['túnel listo: ZE223DXZ46', 'teléfono desconectado: ZE223DXZ46']);
});

test('argumentos para quitar el túnel: por serie, --remove, sin shell', () => {
  assert.deepEqual(argumentosQuitar('ZE223DXZ46', 5330), ['-s', 'ZE223DXZ46', 'reverse', '--remove', 'tcp:5330']);
  assert.throws(() => argumentosQuitar('ZE22; rm -rf', 5330), /serie/);
});

test('cerrar: quita el túnel de cada teléfono conectado, una sola vez, y el vigía deja de abrir', async () => {
  const llamadas = []; const quitados = []; const avisos = [];
  const vigia = crearVigiaReverse({
    puerto: 5330, series: async () => ['ZE223DXZ46', 'OTRO1'],
    ejecutar: async (args) => { llamadas.push(args); return 0; },
    quitar: (args) => { quitados.push(args); return 0; },
    avisar: (m) => avisos.push(m)
  });
  await vigia.vuelta();
  vigia.cerrar();
  vigia.cerrar();
  assert.deepEqual(quitados, [
    ['-s', 'ZE223DXZ46', 'reverse', '--remove', 'tcp:5330'],
    ['-s', 'OTRO1', 'reverse', '--remove', 'tcp:5330']
  ]);
  const antes = llamadas.length;
  await vigia.vuelta();
  assert.equal(llamadas.length, antes, 'cerrado: no vuelve a abrir túneles');
});

test('cerrar: sin teléfonos conectados no llama a adb; un fallo al quitar no revienta', async () => {
  const quitados = [];
  const sin = crearVigiaReverse({ puerto: 5330, series: async () => [], ejecutar: async () => 0, quitar: (a) => quitados.push(a) });
  await sin.vuelta(); sin.cerrar();
  assert.deepEqual(quitados, []);
  const roto = crearVigiaReverse({ puerto: 5330, series: async () => ['ZE223DXZ46'], ejecutar: async () => 0, quitar: () => { throw new Error('adb no está'); } });
  await roto.vuelta();
  assert.doesNotThrow(() => roto.cerrar());
});

test('vigía: si adb falla no revienta y lo avisa', async () => {
  const avisos = [];
  const vigia = crearVigiaReverse({
    puerto: 5330, series: async () => ['ZE223DXZ46'],
    ejecutar: async () => 1, avisar: (m) => avisos.push(m)
  });
  await vigia.vuelta();
  assert.deepEqual(avisos, ['no se pudo abrir el túnel: ZE223DXZ46']);
});
