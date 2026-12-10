// Paso 10a por la red (widgets-v1 §1-2): GET firmados de historial (W3) y clima (W5); contacto del teléfono.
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

async function levantar(t, op = {}) {
  const { widgets } = op; const sinWidgets = 'widgets' in op && widgets === null;
  const contactos = [];
  const srv = crearServidor({
    dispositivos: () => [{ id: 'd1', nombre: 'moto', credencial: K, revocado: false }],
    tokenHooks: 'k'.repeat(43), registro: { anotar() {} }, estado: () => ({ pc: {}, sesiones: [] }), version: 't',
    alContacto: (id) => contactos.push(id),
    widgets: sinWidgets ? null : widgets ?? {
      historial: () => [{ ts: 1, cpu: 10, ram: 50, gpu: null, red: 0.1 }, { ts: 2, cpu: 12, ram: 51, gpu: 3, red: 0.2 }],
      clima: () => ({ ciudad: 'Buenos Aires', temperatura: 27.4, ts: 5 })
    }
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  t.after(() => new Promise((r) => { srv.closeAllConnections(); srv.close(r); }));
  return { puerto: srv.address().port, contactos };
}

async function firmado(puerto, { metodo = 'GET', ruta, cuerpo = '' }) {
  const nonce = nuevoNonce();
  const r = await pedir(puerto, { metodo, ruta, cuerpo: cuerpo === '' ? undefined : cuerpo, cabeceras: { authorization: cabeceraAutorizacion('d1', K, { metodo, ruta, ts: Date.now(), nonce, cuerpo }) } });
  return { ...r, firmaOk: r.headers['x-moiras-firma'] === firmaRespuesta(K, nonce, r.status, r.cuerpo), json: r.cuerpo ? JSON.parse(r.cuerpo) : null };
}

test('W3: GET /api/v1/estado/historial firmado → muestras en orden', async (t) => {
  const { puerto } = await levantar(t);
  const r = await firmado(puerto, { ruta: '/api/v1/estado/historial' });
  assert.equal(r.status, 200);
  assert.ok(r.firmaOk);
  assert.deepEqual(r.json.muestras.map((m) => m.ts), [1, 2]);
});

test('W5: GET /api/v1/clima firmado → el dato del clima con su ts', async (t) => {
  const { puerto } = await levantar(t);
  const r = await firmado(puerto, { ruta: '/api/v1/clima' });
  assert.equal(r.status, 200);
  assert.ok(r.firmaOk);
  assert.deepEqual(r.json, { ciudad: 'Buenos Aires', temperatura: 27.4, ts: 5 });
});

test('widgets: sin firma 401; POST 404; consulta o sufijo 404', async (t) => {
  const { puerto } = await levantar(t);
  assert.equal((await pedir(puerto, { ruta: '/api/v1/clima' })).status, 401);
  assert.equal((await firmado(puerto, { metodo: 'POST', ruta: '/api/v1/clima', cuerpo: '{}' })).status, 404);
  assert.equal((await firmado(puerto, { metodo: 'POST', ruta: '/api/v1/estado/historial', cuerpo: '{}' })).status, 404);
  assert.equal((await firmado(puerto, { ruta: '/api/v1/clima/x' })).status, 404);
});

test('sin widgets configurados las rutas no existen (404)', async (t) => {
  const { puerto } = await levantar(t, { widgets: null });
  assert.equal((await firmado(puerto, { ruta: '/api/v1/clima' })).status, 404);
});

test('«Costo en la PC»: cada pedido firmado válido marca contacto del dispositivo; uno sin firma no', async (t) => {
  const { puerto, contactos } = await levantar(t);
  await pedir(puerto, { ruta: '/api/v1/estado' });
  assert.deepEqual(contactos, []);
  await firmado(puerto, { ruta: '/api/v1/estado' });
  assert.deepEqual(contactos, ['d1']);
});
