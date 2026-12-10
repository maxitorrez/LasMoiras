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

test('W2: GET /api/v1/sesiones/{id}/detalle firmado → modelo y tokens; id desconocido o malformado → 404', async (t) => {
  const pedidos = [];
  const { puerto } = await levantar(t, { widgets: {
    historial: () => [], clima: () => ({}),
    detalle: (id) => { pedidos.push(id); return id === '6d7dacbc-5dc8-44d3-aa75-ffbdaaf9fd3e' ? { modelo: 'claude-opus-5-5', contexto: 1000, salida: 20, ts: 9 } : null; }
  } });
  const r = await firmado(puerto, { ruta: '/api/v1/sesiones/6d7dacbc-5dc8-44d3-aa75-ffbdaaf9fd3e/detalle' });
  assert.equal(r.status, 200); assert.ok(r.firmaOk);
  assert.deepEqual(r.json, { modelo: 'claude-opus-5-5', contexto: 1000, salida: 20, ts: 9 });
  assert.equal((await firmado(puerto, { ruta: '/api/v1/sesiones/00000000-0000-0000-0000-000000000000/detalle' })).status, 404);
  assert.equal((await firmado(puerto, { ruta: '/api/v1/sesiones/..%2F..%2Fx/detalle' })).status, 404);
  assert.equal((await firmado(puerto, { metodo: 'POST', ruta: '/api/v1/sesiones/6d7dacbc-5dc8-44d3-aa75-ffbdaaf9fd3e/detalle', cuerpo: '{}' })).status, 404);
  assert.deepEqual(pedidos, ['6d7dacbc-5dc8-44d3-aa75-ffbdaaf9fd3e', '00000000-0000-0000-0000-000000000000'], 'un id malformado ni siquiera se busca');
});

test('W1: GET /api/v1/claude/cuotas firmado → cuotas; POST o sufijo 404', async (t) => {
  const { puerto } = await levantar(t, { widgets: { historial: () => [], clima: () => ({}), cuotas: () => ({ cinco: { usado: 42, reinicia: 9 }, ts: 1 }) } });
  const r = await firmado(puerto, { ruta: '/api/v1/claude/cuotas' });
  assert.equal(r.status, 200); assert.ok(r.firmaOk);
  assert.deepEqual(r.json, { cinco: { usado: 42, reinicia: 9 }, ts: 1 });
  assert.equal((await firmado(puerto, { metodo: 'POST', ruta: '/api/v1/claude/cuotas', cuerpo: '{}' })).status, 404);
  assert.equal((await firmado(puerto, { ruta: '/api/v1/claude/cuotas/x' })).status, 404);
});

test('W6: GET /api/v1/multimedia firmado → dato; POST o sufijo 404', async (t) => {
  const { puerto } = await levantar(t, { widgets: { historial: () => [], clima: () => ({}), multimedia: () => ({ titulo: 'Tema', estado: 'pausa' }) } });
  const r = await firmado(puerto, { ruta: '/api/v1/multimedia' });
  assert.equal(r.status, 200); assert.ok(r.firmaOk);
  assert.deepEqual(r.json, { titulo: 'Tema', estado: 'pausa' });
  assert.equal((await firmado(puerto, { metodo: 'POST', ruta: '/api/v1/multimedia', cuerpo: '{}' })).status, 404);
  assert.equal((await firmado(puerto, { ruta: '/api/v1/multimedia/x' })).status, 404);
});

test('«Costo en la PC»: cada pedido firmado válido marca contacto del dispositivo; uno sin firma no', async (t) => {
  const { puerto, contactos } = await levantar(t);
  await pedir(puerto, { ruta: '/api/v1/estado' });
  assert.deepEqual(contactos, []);
  await firmado(puerto, { ruta: '/api/v1/estado' });
  assert.deepEqual(contactos, ['d1']);
});

// W4 (FR-014, T-25): lista firmada y cerrar por pid; solo POST exacto; T-22 en el cierre
test('W4: GET /api/v1/procesos y POST /api/v1/procesos/{pid}/cerrar llegan al módulo; lo demás 404', async (t) => {
  const cierres = [];
  const { puerto } = await levantar(t, { widgets: {
    historial: () => [], clima: () => ({}),
    procesos: () => ({ cpu: [{ pid: 9, nombre: 'p', cpu: 1, ramMb: 2, cerrable: true }], ram: [], ts: 1 }),
    cerrarProceso: async (pid, cuerpo, disp) => { cierres.push([pid, cuerpo, disp]); return { status: 200, cuerpo: { resultado: 'requiere-confirmacion', confirmacion: 'x', vence: 2 } }; }
  } });
  const r = await firmado(puerto, { ruta: '/api/v1/procesos' });
  assert.equal(r.status, 200); assert.ok(r.firmaOk); assert.equal(r.json.cpu[0].pid, 9);
  const c = await firmado(puerto, { metodo: 'POST', ruta: '/api/v1/procesos/9/cerrar', cuerpo: '{}' });
  assert.equal(c.status, 200); assert.ok(c.firmaOk); assert.equal(c.json.resultado, 'requiere-confirmacion');
  assert.equal((await firmado(puerto, { metodo: 'POST', ruta: '/api/v1/procesos/9/cerrar', cuerpo: '{x' })).status, 400);
  assert.equal((await firmado(puerto, { metodo: 'POST', ruta: '/api/v1/procesos', cuerpo: '{}' })).status, 404);
  assert.equal((await firmado(puerto, { ruta: '/api/v1/procesos/9/cerrar' })).status, 404);
  assert.equal((await firmado(puerto, { metodo: 'POST', ruta: '/api/v1/procesos/9/matar', cuerpo: '{}' })).status, 404);
  assert.deepEqual(cierres, [['9', {}, 'd1']]);
});

test('10d: GET firmados de sitios (W7), github (W8) y pendientes (W10); POST o sufijo 404', async (t) => {
  const { puerto } = await levantar(t, { widgets: {
    historial: () => [], clima: () => ({}),
    sitios: () => ({ sitios: [{ nombre: 'S', tipo: 'local', puerto: 3000, estado: 'arriba' }], ts: 1 }),
    github: () => ({ repos: [], ts: 2 }),
    pendientes: () => ({ proyectos: [{ id: 'X', pendientes: ['uno'] }], ts: 3 })
  } });
  for (const [ruta, ts] of [['/api/v1/sitios', 1], ['/api/v1/github', 2], ['/api/v1/pendientes', 3]]) {
    const r = await firmado(puerto, { ruta });
    assert.equal(r.status, 200, ruta); assert.ok(r.firmaOk); assert.equal(r.json.ts, ts);
    assert.equal((await firmado(puerto, { metodo: 'POST', ruta, cuerpo: '{}' })).status, 404);
    assert.equal((await firmado(puerto, { ruta: ruta + '/x' })).status, 404);
  }
});

test('W4 «Ver todos»: GET /api/v1/procesos/todos firmado → grupos; POST 404', async (t) => {
  const { puerto } = await levantar(t, { widgets: { historial: () => [], clima: () => ({}), procesosTodos: async () => ({ grupos: [{ nombre: 'Notepad', ramMb: 65, cpu: 0, procesos: [] }], ts: 1 }) } });
  const r = await firmado(puerto, { ruta: '/api/v1/procesos/todos' });
  assert.equal(r.status, 200); assert.ok(r.firmaOk); assert.equal(r.json.grupos[0].nombre, 'Notepad');
  assert.equal((await firmado(puerto, { metodo: 'POST', ruta: '/api/v1/procesos/todos', cuerpo: '{}' })).status, 404);
});

test('W4 T-22: cerrar con ts anterior al arranque de Cloto → 401 y no llega al módulo', async (t) => {
  const arranque = Date.now(); let llamado = false;
  const srv = crearServidor({
    dispositivos: () => [{ id: 'd1', nombre: 'moto', credencial: K, revocado: false }], tokenHooks: 'k'.repeat(43), registro: { anotar() {} },
    estado: () => ({}), version: 't', arranque,
    widgets: { historial: () => [], clima: () => ({}), procesos: () => ({}), cerrarProceso: async () => { llamado = true; return { status: 200, cuerpo: {} }; } }
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  t.after(() => new Promise((r) => { srv.closeAllConnections(); srv.close(r); }));
  const puerto = srv.address().port; const ruta = '/api/v1/procesos/9/cerrar';
  const r = await pedir(puerto, { metodo: 'POST', ruta, cuerpo: '{}', cabeceras: { authorization: cabeceraAutorizacion('d1', K, { metodo: 'POST', ruta, ts: arranque - 2000, nonce: nuevoNonce(), cuerpo: '{}' }) } });
  assert.equal(r.status, 401); assert.equal(llamado, false);
});
