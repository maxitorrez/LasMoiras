// Desarrollos por HTTP (desarrollos-v1 §2): lista firmada, acción por id y T-22.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { crearServidor } from '../src/http/servidor.js';
import { cabeceraAutorizacion, nuevoNonce, firmaRespuesta } from '../src/auth/protocolo.js';

const K = 'q7Zx3pW9mN2vB8kL4hJ6tR1yU5oI0eA3sD7fG2cX9bQ';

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

async function levantar(t, { arranque } = {}) {
  const llamadas = [];
  const desarrollos = {
    lista: async () => [{ id: 'Alfa', estado: 'E1', actualizado: '2026-12-01', servidor: null }],
    ejecutar: async (id, accion, cuerpo, disp) => { llamadas.push({ id, accion, cuerpo, disp }); return { status: 200, cuerpo: { resultado: 'hecho' } }; }
  };
  const srv = crearServidor({
    dispositivos: () => [{ id: 'd1', nombre: 'moto', credencial: K, revocado: false }],
    tokenHooks: 'k'.repeat(43), registro: { anotar() {} }, estado: () => ({ pc: {}, sesiones: [] }),
    desarrollos, version: 't', ...(arranque !== undefined ? { arranque } : {})
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  t.after(() => new Promise((r) => { srv.closeAllConnections(); srv.close(r); }));
  return { puerto: srv.address().port, llamadas };
}

async function firmado(puerto, { metodo = 'GET', ruta, cuerpo = '', ts = Date.now(), nonce = nuevoNonce() }) {
  const r = await pedir(puerto, { metodo, ruta, cuerpo: cuerpo === '' ? undefined : cuerpo, cabeceras: { authorization: cabeceraAutorizacion('d1', K, { metodo, ruta, ts, nonce, cuerpo }), 'content-type': 'application/json' } });
  return { ...r, nonce, json: r.cuerpo ? JSON.parse(r.cuerpo) : null };
}

test('GET /api/v1/desarrollos firmado → la lista; sin firma → 401', async (t) => {
  const { puerto } = await levantar(t);
  const r = await firmado(puerto, { ruta: '/api/v1/desarrollos' });
  assert.equal(r.status, 200);
  assert.deepEqual(r.json, { desarrollos: [{ id: 'Alfa', estado: 'E1', actualizado: '2026-12-01', servidor: null }] });
  assert.equal(r.headers['x-moiras-firma'], firmaRespuesta(K, r.nonce, 200, r.cuerpo));
  assert.equal((await pedir(puerto, { ruta: '/api/v1/desarrollos' })).status, 401);
});

test('POST /api/v1/desarrollos/{id}/{accion}: pasa id, acción, cuerpo y dispositivo al ejecutor', async (t) => {
  const { puerto, llamadas } = await levantar(t);
  const r = await firmado(puerto, { metodo: 'POST', ruta: '/api/v1/desarrollos/Alfa/claude', cuerpo: '{}' });
  assert.equal(r.status, 200);
  assert.deepEqual(r.json, { resultado: 'hecho' });
  assert.deepEqual(llamadas, [{ id: 'Alfa', accion: 'claude', cuerpo: {}, disp: 'd1' }]);
});

test('JSON roto → 400 sin llamar al ejecutor; rutas de otra forma → 404', async (t) => {
  const { puerto, llamadas } = await levantar(t);
  assert.equal((await firmado(puerto, { metodo: 'POST', ruta: '/api/v1/desarrollos/Alfa/claude', cuerpo: '{roto' })).status, 400);
  for (const [metodo, ruta] of [['POST', '/api/v1/desarrollos'], ['GET', '/api/v1/desarrollos/Alfa/claude'], ['POST', '/api/v1/desarrollos/Alfa/claude/x'], ['POST', '/api/v1/desarrollos/Alfa']]) {
    assert.equal((await firmado(puerto, { metodo, ruta, cuerpo: metodo === 'POST' ? '{}' : '' })).status, 404, `${metodo} ${ruta}`);
  }
  assert.equal(llamadas.length, 0);
});

test('T-22: una acción firmada antes del arranque de Cloto → 401; la lista sigue', async (t) => {
  const arranque = Date.now();
  const { puerto, llamadas } = await levantar(t, { arranque });
  assert.equal((await firmado(puerto, { metodo: 'POST', ruta: '/api/v1/desarrollos/Alfa/vscode', cuerpo: '{}', ts: arranque - 2000 })).status, 401);
  assert.equal((await firmado(puerto, { ruta: '/api/v1/desarrollos' })).status, 200);
  assert.equal(llamadas.length, 0);
});
