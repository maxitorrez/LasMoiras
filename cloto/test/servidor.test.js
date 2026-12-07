// Integración: servidor real en un puerto efímero (T-01, T-02, T-08, T-13)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { crearServidor } from '../src/http/servidor.js';
import { hashCredencial } from '../src/auth/credenciales.js';

const CRED = 'c'.repeat(43);
const HOOK = 'k'.repeat(43);

async function levantar(t, extra = {}) {
  const anotados = [];
  const srv = crearServidor({
    dispositivos: () => [{ id: 'd1', nombre: 'moto e22', tokenHash: hashCredencial(CRED), revocado: false }],
    tokenHooks: HOOK,
    registro: { anotar: (e) => anotados.push(e) },
    estado: () => ({ pc: { cpu: 1 } }),
    version: '0.1.0',
    ...extra
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  t.after(() => new Promise((r) => { srv.closeAllConnections(); srv.close(r); }));
  const puerto = srv.address().port;
  srv.puertoEsperado = puerto;
  return { puerto, anotados };
}

// Petición cruda: permite fijar Host y Origin a gusto
function pedir(puerto, { metodo = 'GET', ruta = '/', cabeceras = {}, cuerpo } = {}) {
  return new Promise((resolve, reject) => {
    const h = { host: `127.0.0.1:${puerto}`, ...cabeceras };
    const req = request({ host: '127.0.0.1', port: puerto, method: metodo, path: ruta, headers: h }, (res) => {
      let datos = ''; res.setEncoding('utf8');
      res.on('data', (c) => { datos += c; });
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, cuerpo: datos }));
    });
    req.on('error', reject);
    if (cuerpo !== undefined) req.write(cuerpo);
    req.end();
  });
}
const auth = { authorization: `Bearer ${CRED}` };

test('salud responde sin credencial y sin datos', async (t) => {
  const { puerto } = await levantar(t);
  const r = await pedir(puerto, { ruta: '/api/v1/salud' });
  assert.equal(r.status, 200);
  assert.deepEqual(JSON.parse(r.cuerpo), { ok: true, version: '0.1.0' });
});

test('SEC-01 Host ajeno → 421 aun con credencial', async (t) => {
  const { puerto } = await levantar(t);
  const r = await pedir(puerto, { ruta: '/api/v1/estado', cabeceras: { ...auth, host: 'evil.example' } });
  assert.equal(r.status, 421);
});

test('SEC-02 Origin web → 403 y sin cabeceras CORS', async (t) => {
  const { puerto } = await levantar(t);
  const r = await pedir(puerto, { ruta: '/api/v1/estado', cabeceras: { ...auth, origin: 'http://evil.example' } });
  assert.equal(r.status, 403);
  assert.ok(!Object.keys(r.headers).some((k) => k.startsWith('access-control-')));
});

test('SEC-03 OPTIONS (preflight) → 405 sin CORS', async (t) => {
  const { puerto } = await levantar(t);
  const r = await pedir(puerto, { metodo: 'OPTIONS', ruta: '/api/v1/estado', cabeceras: { origin: 'https://appassets.androidplatform.net', 'access-control-request-method': 'POST' } });
  assert.equal(r.status, 405);
  assert.ok(!Object.keys(r.headers).some((k) => k.startsWith('access-control-')));
});

test('AC-003/SEC-05 sin credencial, mala o de hooks → 401 idéntico', async (t) => {
  const { puerto } = await levantar(t);
  const respuestas = await Promise.all([
    pedir(puerto, { ruta: '/api/v1/estado' }),
    pedir(puerto, { ruta: '/api/v1/estado', cabeceras: { authorization: `Bearer ${'z'.repeat(43)}` } }),
    pedir(puerto, { ruta: '/api/v1/estado', cabeceras: { authorization: `Bearer ${HOOK}` } }),
    pedir(puerto, { ruta: '/api/v1/no-existe' })
  ]);
  for (const r of respuestas) {
    assert.equal(r.status, 401);
    assert.deepEqual(JSON.parse(r.cuerpo), { error: 'no-autorizado', mensaje: 'Credencial ausente o inválida.' });
  }
});

test('con credencial válida, estado responde', async (t) => {
  const { puerto } = await levantar(t);
  const r = await pedir(puerto, { ruta: '/api/v1/estado', cabeceras: auth });
  assert.equal(r.status, 200);
  assert.deepEqual(JSON.parse(r.cuerpo), { pc: { cpu: 1 } });
});

test('con credencial válida, ruta desconocida → 404', async (t) => {
  const { puerto } = await levantar(t);
  const r = await pedir(puerto, { ruta: '/api/v1/no-existe', cabeceras: auth });
  assert.equal(r.status, 404);
});

test('SEC-17/18 hooks: solo con token de hooks; la credencial del dispositivo no entra', async (t) => {
  const recibidos = [];
  const { puerto } = await levantar(t, { alHook: (evento, cuerpo) => { recibidos.push([evento, cuerpo]); return null; } });
  const cuerpo = JSON.stringify({ session_id: 's1', hook_event_name: 'Stop', cwd: 'P:\\x' });
  const conDisp = await pedir(puerto, { metodo: 'POST', ruta: '/hooks/v1/stop', cabeceras: { ...auth, 'content-type': 'application/json' }, cuerpo });
  assert.equal(conDisp.status, 401);
  const ok = await pedir(puerto, { metodo: 'POST', ruta: '/hooks/v1/stop', cabeceras: { authorization: `Bearer ${HOOK}`, 'content-type': 'application/json' }, cuerpo });
  assert.equal(ok.status, 200);
  assert.equal(ok.cuerpo, '');
  assert.deepEqual(recibidos, [['stop', { session_id: 's1', hook_event_name: 'Stop', cwd: 'P:\\x' }]]);
});

test('hooks: evento desconocido → 404; JSON inválido → 400', async (t) => {
  const { puerto } = await levantar(t, { alHook: () => null });
  const h = { authorization: `Bearer ${HOOK}`, 'content-type': 'application/json' };
  assert.equal((await pedir(puerto, { metodo: 'POST', ruta: '/hooks/v1/inventado', cabeceras: h, cuerpo: '{}' })).status, 404);
  assert.equal((await pedir(puerto, { metodo: 'POST', ruta: '/hooks/v1/stop', cabeceras: h, cuerpo: '{no' })).status, 400);
});

test('hooks: la respuesta del manejador se devuelve como JSON (decisión de permiso)', async (t) => {
  const decision = { hookSpecificOutput: { hookEventName: 'PermissionRequest', decision: { behavior: 'deny' } } };
  const { puerto } = await levantar(t, { alHook: async () => decision });
  const r = await pedir(puerto, { metodo: 'POST', ruta: '/hooks/v1/permission-request', cabeceras: { authorization: `Bearer ${HOOK}`, 'content-type': 'application/json' }, cuerpo: '{"session_id":"s1"}' });
  assert.equal(r.status, 200);
  assert.deepEqual(JSON.parse(r.cuerpo), decision);
});

test('SEC-27 cuerpo de más de 64 KiB → 413', async (t) => {
  const { puerto } = await levantar(t, { alHook: () => null });
  const r = await pedir(puerto, { metodo: 'POST', ruta: '/hooks/v1/stop', cabeceras: { authorization: `Bearer ${HOOK}`, 'content-type': 'application/json' }, cuerpo: '{"x":"' + 'a'.repeat(70 * 1024) + '"}' });
  assert.equal(r.status, 413);
});

test('FR-001 POST /emparejamientos sin credencial → 201; GET por id → estado', async (t) => {
  const emparejador = {
    pedir: async (nombre) => { if (nombre !== 'moto e22') throw Object.assign(new Error(), { codigo: 'nombre-invalido' }); return { id: 'e'.repeat(32), codigo: '482913', vence: 1 }; },
    consultar: (id) => (id === 'e'.repeat(32) ? { estado: 'pendiente' } : null)
  };
  const { puerto } = await levantar(t, { emparejador });
  const h = { 'content-type': 'application/json' };
  const r = await pedir(puerto, { metodo: 'POST', ruta: '/api/v1/emparejamientos', cabeceras: h, cuerpo: '{"nombre":"moto e22"}' });
  assert.equal(r.status, 201);
  assert.deepEqual(JSON.parse(r.cuerpo), { id: 'e'.repeat(32), codigo: '482913', vence: 1 });
  assert.equal((await pedir(puerto, { metodo: 'POST', ruta: '/api/v1/emparejamientos', cabeceras: h, cuerpo: '{"nombre":"x"}' })).status, 400);
  const g = await pedir(puerto, { ruta: '/api/v1/emparejamientos/' + 'e'.repeat(32) });
  assert.deepEqual(JSON.parse(g.cuerpo), { estado: 'pendiente' });
  assert.equal((await pedir(puerto, { ruta: '/api/v1/emparejamientos/' + 'f'.repeat(32) })).status, 404);
  assert.equal((await pedir(puerto, { ruta: '/api/v1/emparejamientos/../estado' })).status, 401);
});

test('FR-001 demasiados emparejamientos → 429', async (t) => {
  const emparejador = { pedir: async () => { throw Object.assign(new Error(), { codigo: 'demasiados' }); }, consultar: () => null };
  const { puerto } = await levantar(t, { emparejador });
  const r = await pedir(puerto, { metodo: 'POST', ruta: '/api/v1/emparejamientos', cabeceras: { 'content-type': 'application/json' }, cuerpo: '{"nombre":"a"}' });
  assert.equal(r.status, 429);
});

test('SEC-06 no existe ninguna ruta HTTP para aprobar un emparejamiento', async (t) => {
  const emparejador = { pedir: async () => ({}), consultar: () => ({ estado: 'pendiente' }) };
  const { puerto } = await levantar(t, { emparejador });
  const id = 'e'.repeat(32);
  for (const [metodo, ruta, cab] of [
    ['POST', `/api/v1/emparejamientos/${id}`, {}], ['PUT', `/api/v1/emparejamientos/${id}`, {}],
    ['POST', `/api/v1/emparejamientos/${id}/aprobar`, {}], ['POST', `/api/v1/emparejamientos/${id}/aprobar`, auth],
    ['PATCH', `/api/v1/emparejamientos/${id}`, auth]
  ]) {
    const r = await pedir(puerto, { metodo, ruta, cabeceras: { ...cab, 'content-type': 'application/json' }, cuerpo: '{"estado":"aprobado"}' });
    assert.ok([401, 404, 405].includes(r.status), `${metodo} ${ruta} → ${r.status}`);
  }
});

test('T-11 los rechazos de autenticación quedan en el registro, sin la credencial', async (t) => {
  const { puerto, anotados } = await levantar(t);
  await pedir(puerto, { ruta: '/api/v1/estado', cabeceras: { authorization: `Bearer ${'z'.repeat(43)}` } });
  assert.equal(anotados.length, 1);
  assert.equal(anotados[0].tipo, 'auth');
  assert.equal(anotados[0].resultado, 'rechazado');
  assert.ok(!JSON.stringify(anotados[0]).includes('z'.repeat(43)));
});
