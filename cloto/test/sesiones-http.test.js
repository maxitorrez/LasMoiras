// Integración FR-003/FR-004: POST de hooks con token → GET /api/v1/estado firmado refleja la sesión.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { readdirSync, readFileSync } from 'node:fs';
import { crearServidor, EVENTOS_HOOK } from '../src/http/servidor.js';
import { crearSesiones } from '../src/sesiones/sesiones.js';
import { cabeceraAutorizacion, nuevoNonce, firmaRespuesta } from '../src/auth/protocolo.js';

const K = 'q7Zx3pW9mN2vB8kL4hJ6tR1yU5oI0eA3sD7fG2cX9bQ';
const HOOK = 'k'.repeat(43);
const DIR = new URL('./fixtures/hooks/', import.meta.url);

function pedir(puerto, { metodo = 'GET', ruta, cabeceras = {}, cuerpo }) {
  return new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port: puerto, method: metodo, path: ruta, headers: { host: `127.0.0.1:${puerto}`, ...cabeceras } }, (res) => {
      let d = ''; res.setEncoding('utf8'); res.on('data', (c) => { d += c; });
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, cuerpo: d }));
    });
    req.on('error', reject);
    if (cuerpo !== undefined) req.write(cuerpo);
    req.end();
  });
}

async function levantar(t) {
  const sesiones = crearSesiones();
  const srv = crearServidor({
    dispositivos: () => [{ id: 'd1', nombre: 'moto', credencial: K, revocado: false }],
    tokenHooks: HOOK,
    registro: { anotar() {} },
    estado: () => ({ pc: { cpu: 1 }, sesiones: sesiones.lista() }),
    alHook: (evento, cuerpo) => { sesiones.alHook(evento, cuerpo); return null; },
    version: 't'
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  t.after(() => new Promise((r) => { srv.closeAllConnections(); srv.close(r); }));
  return srv.address().port;
}

const hook = (puerto, evento, cuerpo) => pedir(puerto, { metodo: 'POST', ruta: '/hooks/v1/' + evento, cabeceras: { authorization: `Bearer ${HOOK}`, 'content-type': 'application/json' }, cuerpo: JSON.stringify(cuerpo) });
async function estado(puerto) {
  const nonce = nuevoNonce();
  const r = await pedir(puerto, { ruta: '/api/v1/estado', cabeceras: { authorization: cabeceraAutorizacion('d1', K, { metodo: 'GET', ruta: '/api/v1/estado', ts: Date.now(), nonce }) } });
  assert.equal(r.status, 200);
  assert.equal(r.headers['x-moiras-firma'], firmaRespuesta(K, nonce, 200, r.cuerpo), 'respuesta firmada');
  return JSON.parse(r.cuerpo);
}

test('pre-tool-use es un evento de hook válido', () => assert.ok(EVENTOS_HOOK.has('pre-tool-use')));

test('los 11 fixtures por HTTP con token: /estado firmado refleja la sesión cerrada y el subagente hecho', async (t) => {
  const puerto = await levantar(t);
  assert.deepEqual((await estado(puerto)).sesiones, []);
  const archivos = readdirSync(DIR).filter((f) => f.endsWith('.json')).sort();
  for (const f of archivos) {
    const { evento, cuerpo } = JSON.parse(readFileSync(new URL(f, DIR), 'utf8'));
    const r = await hook(puerto, evento, cuerpo);
    assert.equal(r.status, 200, f);
    assert.equal(r.cuerpo, '', 'sin decisión: Claude Code sigue su flujo');
    if (f.startsWith('03')) assert.equal((await estado(puerto)).sesiones[0].estado, 'espera');
  }
  const { sesiones, pc } = await estado(puerto);
  assert.equal(pc.cpu, 1);
  assert.equal(sesiones.length, 1);
  assert.equal(sesiones[0].proyecto, 'e6-hooks');
  assert.equal(sesiones[0].estado, 'cerrada');
  assert.equal(sesiones[0].subagentes[0].tipo, 'Explore');
  assert.equal(sesiones[0].subagentes[0].estado, 'hecho');
  assert.ok(sesiones[0].subagentes[0].resumen.length > 0);
});

test('hook sin token no altera las sesiones', async (t) => {
  const puerto = await levantar(t);
  const r = await pedir(puerto, { metodo: 'POST', ruta: '/hooks/v1/stop', cabeceras: { 'content-type': 'application/json' }, cuerpo: '{"session_id":"x","cwd":"C:\\\\p"}' });
  assert.equal(r.status, 401);
  assert.deepEqual((await estado(puerto)).sesiones, []);
});
