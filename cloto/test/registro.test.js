// T-11, T-12: registro solo-agregar y enmascarado (SEC-24/25/26)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { enmascarar, crearRegistro } from '../src/registro/registro.js';

test('SEC-25 enmascarar: Bearer, token=, password=, claves largas', () => {
  assert.equal(enmascarar('curl -H "Authorization: Bearer abcDEF123456"'), 'curl -H "Authorization: Bearer ***"');
  assert.equal(enmascarar('https://x.example/?token=s3cr3t&a=1'), 'https://x.example/?token=***&a=1');
  assert.equal(enmascarar('PASSWORD=hunter2 npm start'), 'PASSWORD=*** npm start');
  assert.equal(enmascarar('export API_KEY=sk_live_0123456789abcdefABCDEF'), 'export API_KEY=***');
  assert.equal(enmascarar('clave ghp_0123456789abcdefghijABCDEFGHIJ0123 suelta'), 'clave *** suelta');
});

test('SEC-25 enmascarar: no toca comandos comunes', () => {
  for (const s of ['npm test', 'git push origin main', 'node --test test/', 'P:\\Desarrollos\\LasMoiras\\cloto']) {
    assert.equal(enmascarar(s), s);
  }
});

test('enmascarar: no-texto devuelve cadena vacía', () => {
  assert.equal(enmascarar(undefined), '');
  assert.equal(enmascarar(null), '');
});

test('SEC-24 crearRegistro: agrega una línea JSON por evento, enmascarada, sin borrar las anteriores', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'moiras-reg-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const ruta = join(dir, 'registro.jsonl');
  const reg = crearRegistro(ruta, () => '2026-12-07T19:00:00.000Z');
  reg.anotar({ tipo: 'accion', dispositivo: 'd1', detalle: 'media.play', resultado: 'hecho' });
  reg.anotar({ tipo: 'permiso', dispositivo: 'd1', detalle: 'curl -H "Authorization: Bearer xyz987"', resultado: 'denegado' });
  const lineas = readFileSync(ruta, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.equal(lineas.length, 2);
  assert.deepEqual(lineas[0], { hora: '2026-12-07T19:00:00.000Z', tipo: 'accion', dispositivo: 'd1', detalle: 'media.play', resultado: 'hecho' });
  assert.equal(lineas[1].detalle, 'curl -H "Authorization: Bearer ***"');
});
