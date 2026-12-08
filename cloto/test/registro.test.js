// T-11, T-12: registro solo-agregar, enmascarado (SEC-24/25/26), agregación de rechazos y rotación (B-3, B-4)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { enmascarar, crearRegistro } from '../src/registro/registro.js';

const K = 'q7Zx3pW9mN2vB8kL4hJ6tR1yU5oI0eA3sD7fG2cX9bQ';

test('SEC-25 enmascarar: Bearer, token=, password=, claves largas', () => {
  assert.equal(enmascarar('curl -H "Authorization: Bearer abcDEF123456"'), 'curl -H "Authorization: Bearer ***"');
  assert.equal(enmascarar('https://x.example/?token=s3cr3t&a=1'), 'https://x.example/?token=***&a=1');
  assert.equal(enmascarar('PASSWORD=hunter2 npm start'), 'PASSWORD=*** npm start');
  assert.equal(enmascarar('export API_KEY=sk_live_0123456789abcdefABCDEF'), 'export API_KEY=***');
  assert.equal(enmascarar('clave ghp_0123456789abcdefghijABCDEFGHIJ0123 suelta'), 'clave *** suelta');
});

test('B-4 enmascarar: pares "clave_sensible": "valor" en JSON', () => {
  assert.equal(enmascarar('{"password": "hunter2", "ok": "si"}'), '{"password": "***", "ok": "si"}');
  assert.equal(enmascarar('{"access_token":"abc def","x":1}'), '{"access_token":"***","x":1}');
  assert.equal(enmascarar('{"client_secret" : "s3"}'), '{"client_secret" : "***"}');
  assert.equal(enmascarar('{"api-key":"zzz"}'), '{"api-key":"***"}');
  assert.equal(enmascarar('{"clave":"a\\"b-resto"}'), '{"clave":"***"}');
  assert.equal(enmascarar('{"nombre":"moto e22","passwd":"x"}'), '{"nombre":"moto e22","passwd":"***"}');
});

test('B-4 enmascarar: -u usuario:clave y --user', () => {
  assert.equal(enmascarar('curl -u admin:s3cret https://x.example'), 'curl -u *** https://x.example');
  assert.equal(enmascarar('curl --user admin:s3cret https://x.example'), 'curl --user *** https://x.example');
  assert.equal(enmascarar('curl --user=admin:s3cret https://x.example'), 'curl --user=*** https://x.example');
  assert.equal(enmascarar('curl -u "admin:s3 cret" https://x.example'), 'curl -u *** https://x.example');
  assert.equal(enmascarar("curl -u 'admin:s3cret' https://x.example"), 'curl -u *** https://x.example');
});

test('B-4 enmascarar: Authorization: Basic …', () => {
  assert.equal(enmascarar('-H "Authorization: Basic dXNlcjpwYXNzd29yZA=="'), '-H "Authorization: Basic ***"');
  assert.equal(enmascarar('authorization: basic dXNlcjpwYXNz'), 'authorization: basic ***');
});

test('B-4 enmascarar: encabezados *-key: y *-token:', () => {
  assert.equal(enmascarar('-H "X-Api-Key: abc123"'), '-H "X-Api-Key: ***"');
  assert.equal(enmascarar('x-auth-token: abc123 resto'), 'x-auth-token: *** resto');
  assert.equal(enmascarar('Private-Key:abc'), 'Private-Key:***');
});

test('B-4 enmascarar: cadenas largas con 3 de 4 clases (la credencial de prueba del protocolo)', () => {
  assert.equal(enmascarar(`la clave es ${K} y listo`), 'la clave es *** y listo');
  assert.equal(enmascarar('aB3dE6gH9jK2mN5pQ8sT1vW4yZ7bC0eF'), '***');
  assert.equal(enmascarar('x/+abcDEF0123456789abcdefghijklmnopQ=='), '***', 'base64 con símbolos');
});

test('B-4 enmascarar: 40+ hex (SHA-1/SHA-256 completos), aunque sea de una sola clase', () => {
  assert.equal(enmascarar('da39a3ee5e6b4b0d3255bfef95601890afd80709'), '***');
  assert.equal(enmascarar('firma=6dfa8b9ed6a55cba2e88b8b80adf8c06c68b49fc4aeed52f151f4348ba509c3c.'), 'firma=***.');
});

test('SEC-25 enmascarar: no toca comandos comunes ni rutas ni hashes cortos', () => {
  const intactos = [
    'npm test', 'git push origin main', 'git push -u origin main', 'sort -u lista.txt', 'node --test test/',
    'P:\\Desarrollos\\LasMoiras\\cloto', 'C:\\Users\\maxit\\AppData\\Local\\LasMoiras\\dispositivos.json',
    'P:\\Desarrollos\\LasMoiras\\cloto\\src\\registro\\registro.js',
    'P:/Desarrollos/LasMoiras/cloto/src/registro/registro.js',
    'git show a1b2c3d', 'git show 9a86e52f1c2d', 'git log 0123456789ab..9a86e52', 'commit 9a86e52',
    'Content-Type: application/json', 'Cache-Control: no-store', 'monkey: banana',
    'supercalifragilisticoespialidosoextraordinarioooo', '2026-12-07T19:00:00.000Z', 'nonce 0123456789abcdef0123456789abcdef'
  ];
  for (const s of intactos) assert.equal(enmascarar(s), s, s);
});

test('T-09 enmascarar: una ruta con variable y palabras (caso real del fixture 02) no se oculta; un base64 con barras sí', () => {
  const real = 'echo "review: $(cat "$W/skill-observations/last-review-date.txt")"; cat "$W/skill-observations/review-started.txt"';
  assert.equal(enmascarar(real), real, 'el Señor tiene que poder leer el comando que aprueba');
  assert.equal(enmascarar('x aB3/dE5fG7hJ9kL1mN3pQ5rS7tU9vW1xY3zA5bC7d y'), 'x *** y');
});

test('enmascarar: no-texto devuelve cadena vacía', () => {
  assert.equal(enmascarar(undefined), '');
  assert.equal(enmascarar(null), '');
});

function carpeta(t) {
  const dir = mkdtempSync(join(tmpdir(), 'moiras-reg-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}
const leer = (ruta) => readFileSync(ruta, 'utf8').trim().split('\n').map((l) => JSON.parse(l));

test('SEC-24 crearRegistro: agrega una línea JSON por evento, enmascarada, sin borrar las anteriores', (t) => {
  const ruta = join(carpeta(t), 'registro.jsonl');
  const reg = crearRegistro(ruta, () => '2026-12-07T19:00:00.000Z');
  reg.anotar({ tipo: 'accion', dispositivo: 'd1', detalle: 'media.play', resultado: 'hecho' });
  reg.anotar({ tipo: 'permiso', dispositivo: 'd1', detalle: 'curl -H "Authorization: Bearer xyz987"', resultado: 'denegado' });
  const lineas = leer(ruta);
  assert.equal(lineas.length, 2);
  assert.deepEqual(lineas[0], { hora: '2026-12-07T19:00:00.000Z', tipo: 'accion', dispositivo: 'd1', detalle: 'media.play', resultado: 'hecho' });
  assert.equal(lineas[1].detalle, 'curl -H "Authorization: Bearer ***"');
});

test('B-3 los rechazos de autenticación se agregan: una sola línea por minuto con la cuenta', (t) => {
  const ruta = join(carpeta(t), 'registro.jsonl');
  let ahora = '2026-12-07T19:00:05.000Z';
  const reg = crearRegistro(ruta, () => ahora);
  for (let i = 0; i < 50; i++) reg.anotar({ tipo: 'auth', detalle: 'GET /api/v1/estado', resultado: 'rechazado' });
  ahora = '2026-12-07T19:00:59.000Z';
  reg.anotar({ tipo: 'auth', detalle: 'hooks /hooks/v1/stop', resultado: 'rechazado' });
  assert.equal(existsSync(ruta), false, 'dentro del minuto no se escribe nada');
  ahora = '2026-12-07T19:01:02.000Z';
  reg.anotar({ tipo: 'arranque', detalle: 'x', resultado: 'ok' });
  const lineas = leer(ruta);
  assert.equal(lineas.length, 2);
  assert.deepEqual(lineas[0], { hora: '2026-12-07T19:00:05.000Z', tipo: 'auth', dispositivo: null, detalle: '51 rechazos', resultado: 'rechazado' });
  assert.equal(lineas[1].tipo, 'arranque');
});

test('B-3 vaciar() escribe lo pendiente; sin pendientes no escribe nada; un 2.º minuto abre otra cuenta', (t) => {
  const ruta = join(carpeta(t), 'registro.jsonl');
  let ahora = '2026-12-07T19:00:05.000Z';
  const reg = crearRegistro(ruta, () => ahora);
  reg.vaciar();
  assert.equal(existsSync(ruta), false);
  reg.anotar({ tipo: 'auth', detalle: 'a', resultado: 'rechazado' });
  reg.vaciar(); reg.vaciar();
  ahora = '2026-12-07T19:05:00.000Z';
  reg.anotar({ tipo: 'auth', detalle: 'b', resultado: 'rechazado' });
  reg.anotar({ tipo: 'auth', detalle: 'b', resultado: 'rechazado' });
  reg.vaciar();
  assert.deepEqual(leer(ruta).map((l) => l.detalle), ['1 rechazos', '2 rechazos']);
});

test('B-3 los eventos de auth con otro resultado no se agregan', (t) => {
  const ruta = join(carpeta(t), 'registro.jsonl');
  const reg = crearRegistro(ruta, () => '2026-12-07T19:00:00.000Z');
  reg.anotar({ tipo: 'auth', detalle: 'revocada', resultado: 'revocado' });
  assert.equal(leer(ruta).length, 1);
});

test('B-3 rotación: al superar el tope pasa a registro.1.jsonl y se conserva una sola copia anterior', (t) => {
  const dir = carpeta(t);
  const ruta = join(dir, 'registro.jsonl');
  const reg = crearRegistro(ruta, () => '2026-12-07T19:00:00.000Z', { topeBytes: 300 });
  const evento = (i) => ({ tipo: 'accion', detalle: `evento ${i} ` + 'x '.repeat(30), resultado: 'ok' });
  for (let i = 0; i < 4; i++) reg.anotar(evento(i));
  const previa = join(dir, 'registro.1.jsonl');
  assert.ok(existsSync(previa), 'hay copia anterior');
  assert.ok(readFileSync(previa, 'utf8').includes('evento 0 '));
  assert.ok(readFileSync(ruta, 'utf8').includes('evento 3 '));
  for (let i = 4; i < 30; i++) reg.anotar(evento(i));
  assert.deepEqual(readdirSync(dir).sort(), ['registro.1.jsonl', 'registro.jsonl']);
  assert.ok(!readFileSync(previa, 'utf8').includes('evento 0 '), 'la copia vieja se reemplazó');
});

test('B-3 el tope por defecto es 5 MiB: pocas líneas no rotan', (t) => {
  const dir = carpeta(t);
  const reg = crearRegistro(join(dir, 'registro.jsonl'), () => '2026-12-07T19:00:00.000Z');
  for (let i = 0; i < 20; i++) reg.anotar({ tipo: 'accion', detalle: 'x', resultado: 'ok' });
  assert.deepEqual(readdirSync(dir), ['registro.jsonl']);
});
