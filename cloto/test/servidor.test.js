// Integración: servidor real en un puerto efímero (T-01, T-02, T-08, T-13) con el protocolo v1.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { crearServidor } from '../src/http/servidor.js';
import { crearEmparejador } from '../src/emparejamiento/emparejamiento.js';
import { cabeceraAutorizacion, nuevoNonce, firmaRespuesta, claveCodigo, pruebaConfirmacion, firmaConfirmacion } from '../src/auth/protocolo.js';

const K = 'q7Zx3pW9mN2vB8kL4hJ6tR1yU5oI0eA3sD7fG2cX9bQ';
const K_REVOCADO = 'r'.repeat(43);
const HOOK = 'k'.repeat(43);
const NO_AUTORIZADO = { error: 'no-autorizado', mensaje: 'Credencial ausente o inválida.' };

async function levantar(t, extra = {}) {
  const anotados = [];
  const lista = [
    { id: 'd1', nombre: 'moto e22', credencial: K, revocado: false },
    { id: 'd2', nombre: 'viejo', credencial: K_REVOCADO, revocado: true },
    { id: 'd3', nombre: 'protocolo anterior', tokenHash: 'a'.repeat(64), revocado: false }
  ];
  const srv = crearServidor({
    dispositivos: () => lista,
    tokenHooks: HOOK,
    registro: { anotar: (e) => anotados.push(e) },
    estado: () => ({ pc: { cpu: 1 } }),
    version: '0.1.0',
    ...extra
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  t.after(() => new Promise((r) => { srv.closeAllConnections(); srv.close(r); }));
  return { puerto: srv.address().port, anotados, lista };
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

/** Pedido firmado como lo hace el teléfono. `ajustes` permite romper partes a propósito. */
function firmado(puerto, { metodo = 'GET', ruta = '/api/v1/estado', cuerpo, disp = 'd1', cred = K, ts = Date.now(), nonce = nuevoNonce(), firmarMetodo, firmarRuta, firmarCuerpo, cabecera } = {}) {
  const auth = cabecera ?? cabeceraAutorizacion(disp, cred, { metodo: firmarMetodo ?? metodo, ruta: firmarRuta ?? ruta, ts, nonce, cuerpo: firmarCuerpo ?? cuerpo ?? '' });
  return pedir(puerto, { metodo, ruta, cabeceras: { authorization: auth, 'content-type': 'application/json' }, cuerpo }).then((r) => ({ ...r, nonce }));
}
const json = { 'content-type': 'application/json' };

test('salud responde sin credencial y sin datos', async (t) => {
  const { puerto } = await levantar(t);
  const r = await pedir(puerto, { ruta: '/api/v1/salud' });
  assert.equal(r.status, 200);
  assert.deepEqual(JSON.parse(r.cuerpo), { ok: true, version: '0.1.0' });
  assert.equal(r.headers['x-moiras-firma'], undefined);
});

test('salud con pedido firmado válido responde también firmada (autenticación mutua)', async (t) => {
  const { puerto } = await levantar(t);
  const r = await firmado(puerto, { ruta: '/api/v1/salud' });
  assert.equal(r.status, 200);
  assert.equal(r.headers['x-moiras-firma'], firmaRespuesta(K, r.nonce, 200, r.cuerpo));
});

test('SEC-01 Host ajeno → 421 aun con pedido firmado', async (t) => {
  const { puerto } = await levantar(t);
  const auth = cabeceraAutorizacion('d1', K, { metodo: 'GET', ruta: '/api/v1/estado', ts: Date.now(), nonce: nuevoNonce() });
  const r = await pedir(puerto, { ruta: '/api/v1/estado', cabeceras: { authorization: auth, host: 'evil.example' } });
  assert.equal(r.status, 421);
});

test('SEC-02 / I-1 cualquier Origin presente → 403 y sin CORS, también el de la interfaz empaquetada', async (t) => {
  const { puerto } = await levantar(t);
  for (const origin of ['http://evil.example', 'https://appassets.androidplatform.net', 'null', '']) {
    const auth = cabeceraAutorizacion('d1', K, { metodo: 'GET', ruta: '/api/v1/estado', ts: Date.now(), nonce: nuevoNonce() });
    const r = await pedir(puerto, { ruta: '/api/v1/estado', cabeceras: { authorization: auth, origin } });
    assert.equal(r.status, 403, `Origin "${origin}"`);
    assert.ok(!Object.keys(r.headers).some((k) => k.startsWith('access-control-')));
  }
});

test('SEC-03 OPTIONS (preflight) → 405 sin CORS', async (t) => {
  const { puerto } = await levantar(t);
  const r = await pedir(puerto, { metodo: 'OPTIONS', ruta: '/api/v1/estado', cabeceras: { 'access-control-request-method': 'POST' } });
  assert.equal(r.status, 405);
  assert.ok(!Object.keys(r.headers).some((k) => k.startsWith('access-control-')));
});

test('I-3 una URL que no se puede interpretar → 400, no 500', async (t) => {
  const { puerto, anotados } = await levantar(t);
  for (const ruta of ['//', '//%', '///x:y@']) {
    const r = await pedir(puerto, { ruta });
    assert.equal(r.status, 400, ruta);
    assert.equal(JSON.parse(r.cuerpo).error, 'url-invalida');
  }
  assert.ok(!anotados.some((a) => a.tipo === 'error'), 'no es un error interno');
});

test('AC-003/SEC-05 todo pedido no auténtico → 401 idéntico y sin X-Moiras-Firma', async (t) => {
  const { puerto } = await levantar(t);
  const ahora = Date.now();
  const buena = cabeceraAutorizacion('d1', K, { metodo: 'GET', ruta: '/api/v1/estado', ts: ahora, nonce: nuevoNonce() });
  const nonceRepetido = nuevoNonce();
  assert.equal((await firmado(puerto, { nonce: nonceRepetido })).status, 200, 'control: el primero pasa');
  const casos = {
    'sin Authorization': () => pedir(puerto, { ruta: '/api/v1/estado' }),
    'Bearer con la credencial': () => pedir(puerto, { ruta: '/api/v1/estado', cabeceras: { authorization: `Bearer ${K}` } }),
    'Bearer de hooks': () => pedir(puerto, { ruta: '/api/v1/estado', cabeceras: { authorization: `Bearer ${HOOK}` } }),
    'firma de otro método': () => firmado(puerto, { metodo: 'POST', ruta: '/api/v1/estado', firmarMetodo: 'GET', cuerpo: '' }),
    'firma de otra ruta': () => firmado(puerto, { firmarRuta: '/api/v1/salud' }),
    'firma de otro cuerpo': () => firmado(puerto, { metodo: 'POST', ruta: '/api/v1/estado', cuerpo: '{"a":1}', firmarCuerpo: '{"a":2}' }),
    'ts viejo (−31 s)': () => firmado(puerto, { ts: ahora - 31_000 }),
    'ts futuro (+31 s)': () => firmado(puerto, { ts: ahora + 31_000 }),
    'nonce repetido': () => firmado(puerto, { nonce: nonceRepetido }),
    'dispositivo desconocido': () => firmado(puerto, { disp: 'fantasma' }),
    'dispositivo con solo tokenHash': () => firmado(puerto, { disp: 'd3', cred: 'a'.repeat(43) }),
    'credencial equivocada': () => firmado(puerto, { cred: 'x'.repeat(43) }),
    'espacios de más': () => firmado(puerto, { cabecera: buena.replace(', ', ',  ') }),
    'orden distinto': () => firmado(puerto, { cabecera: buena.replace(/^Moiras (disp=[^,]+), (ts=\d+),/, 'Moiras $2, $1,') }),
    'firma en mayúsculas': () => firmado(puerto, { cabecera: buena.replace(/firma=([0-9a-f]+)$/, (_, f) => 'firma=' + f.toUpperCase()) }),
    'esquema en minúsculas': () => firmado(puerto, { cabecera: buena.replace('Moiras', 'moiras') }),
    'ruta desconocida sin firma': () => pedir(puerto, { ruta: '/api/v1/no-existe' })
  };
  for (const [nombre, hacer] of Object.entries(casos)) {
    const r = await hacer();
    assert.equal(r.status, 401, nombre);
    assert.deepEqual(JSON.parse(r.cuerpo), NO_AUTORIZADO, nombre);
    assert.equal(r.headers['x-moiras-firma'], undefined, nombre);
  }
});

test('SEC-05 dispositivo revocado con pedido auténtico → el mismo 401, pero FIRMADO (revocación real)', async (t) => {
  const { puerto } = await levantar(t);
  const r = await firmado(puerto, { disp: 'd2', cred: K_REVOCADO });
  assert.equal(r.status, 401);
  assert.deepEqual(JSON.parse(r.cuerpo), NO_AUTORIZADO);
  assert.equal(r.headers['x-moiras-firma'], firmaRespuesta(K_REVOCADO, r.nonce, 401, r.cuerpo));
});

test('SEC-05 un impostor no consigue un 401 firmado: pedido de un dispositivo vigente con la firma rota → sin firma', async (t) => {
  const { puerto } = await levantar(t);
  const r = await firmado(puerto, { firmarRuta: '/otra' });
  assert.equal(r.status, 401);
  assert.equal(r.headers['x-moiras-firma'], undefined);
});

test('con pedido firmado válido, estado responde y la respuesta va firmada', async (t) => {
  const { puerto } = await levantar(t);
  const r = await firmado(puerto);
  assert.equal(r.status, 200);
  assert.deepEqual(JSON.parse(r.cuerpo), { pc: { cpu: 1 } });
  assert.equal(r.headers['x-moiras-firma'], firmaRespuesta(K, r.nonce, 200, r.cuerpo));
});

test('el mismo pedido firmado repetido (replay) → 401', async (t) => {
  const { puerto } = await levantar(t);
  const params = { nonce: nuevoNonce(), ts: Date.now() };
  assert.equal((await firmado(puerto, params)).status, 200);
  assert.equal((await firmado(puerto, params)).status, 401);
});

test('ruta desconocida con pedido válido → 404 firmado; el cuerpo entra en la firma', async (t) => {
  const { puerto } = await levantar(t);
  const r = await firmado(puerto, { metodo: 'POST', ruta: '/api/v1/no-existe', cuerpo: '{"x":1}' });
  assert.equal(r.status, 404);
  assert.equal(r.headers['x-moiras-firma'], firmaRespuesta(K, r.nonce, 404, r.cuerpo));
});

test('SEC-17/18 hooks: solo con token de hooks; un pedido firmado de dispositivo no entra', async (t) => {
  const recibidos = [];
  const { puerto } = await levantar(t, { alHook: (evento, cuerpo) => { recibidos.push([evento, cuerpo]); return null; } });
  const cuerpo = JSON.stringify({ session_id: 's1', hook_event_name: 'Stop', cwd: 'P:\\x' });
  const conDisp = await firmado(puerto, { metodo: 'POST', ruta: '/hooks/v1/stop', cuerpo });
  assert.equal(conDisp.status, 401);
  const ok = await pedir(puerto, { metodo: 'POST', ruta: '/hooks/v1/stop', cabeceras: { authorization: `Bearer ${HOOK}`, ...json }, cuerpo });
  assert.equal(ok.status, 200);
  assert.equal(ok.cuerpo, '');
  assert.deepEqual(recibidos, [['stop', { session_id: 's1', hook_event_name: 'Stop', cwd: 'P:\\x' }]]);
});

test('el token de hooks no sirve en /api/v1 y ninguna ruta acepta el Bearer de un dispositivo', async (t) => {
  const { puerto } = await levantar(t, { alHook: () => null, emparejador: { pedir: async () => ({}), confirmar: () => null } });
  for (const ruta of ['/api/v1/estado', '/api/v1/no-existe', '/hooks/v1/stop']) {
    const r = await pedir(puerto, { metodo: ruta.startsWith('/hooks') ? 'POST' : 'GET', ruta, cabeceras: { authorization: `Bearer ${K}`, ...json }, cuerpo: ruta.startsWith('/hooks') ? '{}' : undefined });
    assert.equal(r.status, 401, ruta);
  }
  assert.equal((await pedir(puerto, { ruta: '/api/v1/estado', cabeceras: { authorization: `Bearer ${HOOK}` } })).status, 401);
});

test('hooks: evento desconocido → 404; JSON inválido → 400', async (t) => {
  const { puerto } = await levantar(t, { alHook: () => null });
  const h = { authorization: `Bearer ${HOOK}`, ...json };
  assert.equal((await pedir(puerto, { metodo: 'POST', ruta: '/hooks/v1/inventado', cabeceras: h, cuerpo: '{}' })).status, 404);
  assert.equal((await pedir(puerto, { metodo: 'POST', ruta: '/hooks/v1/stop', cabeceras: h, cuerpo: '{no' })).status, 400);
});

test('hooks: la respuesta del manejador se devuelve como JSON (decisión de permiso)', async (t) => {
  const decision = { hookSpecificOutput: { hookEventName: 'PermissionRequest', decision: { behavior: 'deny' } } };
  const { puerto } = await levantar(t, { alHook: async () => decision });
  const r = await pedir(puerto, { metodo: 'POST', ruta: '/hooks/v1/permission-request', cabeceras: { authorization: `Bearer ${HOOK}`, ...json }, cuerpo: '{"session_id":"s1"}' });
  assert.equal(r.status, 200);
  assert.deepEqual(JSON.parse(r.cuerpo), decision);
});

test('SEC-27 cuerpo de más de 64 KiB → 413 en rutas firmadas; en hooks el tope es 1 MiB (atropos-v1 §2.5)', async (t) => {
  const { puerto } = await levantar(t, { alHook: () => null });
  const grande = '{"x":"' + 'a'.repeat(70 * 1024) + '"}';
  const r = await pedir(puerto, { metodo: 'POST', ruta: '/hooks/v1/stop', cabeceras: { authorization: `Bearer ${HOOK}`, ...json }, cuerpo: grande });
  assert.equal(r.status, 200, '70 KiB en un hook se acepta: un Write grande no debe perder el aviso');
  const enorme = '{"x":"' + 'a'.repeat(1024 * 1024 + 10) + '"}';
  assert.equal((await pedir(puerto, { metodo: 'POST', ruta: '/hooks/v1/stop', cabeceras: { authorization: `Bearer ${HOOK}`, ...json }, cuerpo: enorme })).status, 413);
  const f = await firmado(puerto, { metodo: 'POST', ruta: '/api/v1/no-existe', cuerpo: grande });
  assert.equal(f.status, 413);
});

test('FR-001 POST /emparejamientos sin credencial → 201 {id, vence} sin código', async (t) => {
  const emparejador = {
    pedir: async (nombre) => { if (nombre !== 'moto e22') throw Object.assign(new Error(), { codigo: 'nombre-invalido' }); return { id: 'e'.repeat(32), vence: 1 }; },
    confirmar: () => null
  };
  const { puerto } = await levantar(t, { emparejador });
  const r = await pedir(puerto, { metodo: 'POST', ruta: '/api/v1/emparejamientos', cabeceras: json, cuerpo: '{"nombre":"moto e22"}' });
  assert.equal(r.status, 201);
  assert.deepEqual(JSON.parse(r.cuerpo), { id: 'e'.repeat(32), vence: 1 });
  assert.equal((await pedir(puerto, { metodo: 'POST', ruta: '/api/v1/emparejamientos', cabeceras: json, cuerpo: '{"nombre":"x"}' })).status, 400);
  assert.equal((await pedir(puerto, { metodo: 'POST', ruta: '/api/v1/emparejamientos', cabeceras: json, cuerpo: '{no' })).status, 400);
});

test('B-3 (T-04) los /confirmar rechazados se anotan como rechazo de auth (el registro los agrega por minuto); el aprobado queda aparte', async (t) => {
  let n = 0;
  const emparejador = { pedir: async () => ({}), confirmar: () => (++n <= 20 ? { status: 409, cuerpo: '{"estado":"cancelado"}' } : { status: 200, cuerpo: '{}', firma: 'f' }) };
  const { puerto, anotados } = await levantar(t, { emparejador });
  const ruta = `/api/v1/emparejamientos/${'c'.repeat(32)}/confirmar`;
  for (let i = 0; i < 21; i++) await pedir(puerto, { metodo: 'POST', ruta, cabeceras: json, cuerpo: '{"prueba":"x"}' });
  const rechazos = anotados.filter((e) => /confirmar/.test(e.detalle) && e.resultado !== 'aprobado');
  assert.equal(rechazos.length, 20);
  assert.ok(rechazos.every((e) => e.tipo === 'auth' && e.resultado === 'rechazado'), JSON.stringify(rechazos[0]));
  assert.deepEqual(anotados.filter((e) => e.resultado === 'aprobado').map((e) => e.tipo), ['emparejamiento']);
});

test('FR-001 demasiados emparejamientos → 429', async (t) => {
  const emparejador = { pedir: async () => { throw Object.assign(new Error(), { codigo: 'demasiados' }); }, confirmar: () => null };
  const { puerto } = await levantar(t, { emparejador });
  const r = await pedir(puerto, { metodo: 'POST', ruta: '/api/v1/emparejamientos', cabeceras: json, cuerpo: '{"nombre":"a"}' });
  assert.equal(r.status, 429);
});

test('SEC-06 GET /emparejamientos/<id> ya no existe (cae en la autenticación → 401)', async (t) => {
  const emparejador = { pedir: async () => ({}), confirmar: () => ({ status: 200, cuerpo: '{}' }) };
  const { puerto } = await levantar(t, { emparejador });
  const r = await pedir(puerto, { ruta: '/api/v1/emparejamientos/' + 'e'.repeat(32) });
  assert.equal(r.status, 401);
  assert.equal((await pedir(puerto, { ruta: '/api/v1/emparejamientos/../estado' })).status, 401);
});

test('FR-001 confirmar: responde con el estado/cuerpo del emparejador y X-Moiras-Firma solo si la hay', async (t) => {
  const id = 'e'.repeat(32);
  const llamadas = [];
  const emparejador = {
    pedir: async () => ({}),
    confirmar: (i, prueba) => {
      llamadas.push([i, prueba]);
      if (i !== id) return null;
      return prueba === 'a'.repeat(64) ? { status: 200, cuerpo: '{"estado":"aprobado"}', firma: 'f'.repeat(64) } : { status: 403, cuerpo: '{"estado":"codigo-incorrecto","intentos":2}' };
    }
  };
  const { puerto } = await levantar(t, { emparejador });
  const ruta = `/api/v1/emparejamientos/${id}/confirmar`;
  const ok = await pedir(puerto, { metodo: 'POST', ruta, cabeceras: json, cuerpo: JSON.stringify({ prueba: 'a'.repeat(64) }) });
  assert.equal(ok.status, 200);
  assert.equal(ok.cuerpo, '{"estado":"aprobado"}');
  assert.equal(ok.headers['x-moiras-firma'], 'f'.repeat(64));
  const mal = await pedir(puerto, { metodo: 'POST', ruta, cabeceras: json, cuerpo: JSON.stringify({ prueba: 'b'.repeat(64) }) });
  assert.equal(mal.status, 403);
  assert.equal(mal.headers['x-moiras-firma'], undefined);
  assert.equal((await pedir(puerto, { metodo: 'POST', ruta: `/api/v1/emparejamientos/${'d'.repeat(32)}/confirmar`, cabeceras: json, cuerpo: '{"prueba":"x"}' })).status, 404);
  assert.equal((await pedir(puerto, { metodo: 'POST', ruta, cabeceras: json, cuerpo: '{no' })).status, 400);
  assert.equal((await pedir(puerto, { metodo: 'POST', ruta, cabeceras: json, cuerpo: '{"otro":1}' })).status, 400);
  assert.equal((await pedir(puerto, { metodo: 'POST', ruta, cabeceras: json, cuerpo: '{"prueba":5}' })).status, 400);
  assert.equal((await pedir(puerto, { metodo: 'GET', ruta })).status, 401, 'solo POST');
  assert.equal(llamadas.length, 3, 'las solicitudes mal formadas no llegan al emparejador (no gastan intentos)');
});

test('SEC-06 no existe ninguna ruta HTTP para aprobar un emparejamiento', async (t) => {
  const emparejador = { pedir: async () => ({}), confirmar: () => null };
  const { puerto } = await levantar(t, { emparejador });
  const id = 'e'.repeat(32);
  for (const [metodo, ruta] of [
    ['POST', `/api/v1/emparejamientos/${id}`], ['PUT', `/api/v1/emparejamientos/${id}`],
    ['POST', `/api/v1/emparejamientos/${id}/aprobar`], ['PATCH', `/api/v1/emparejamientos/${id}`],
    ['PUT', `/api/v1/emparejamientos/${id}/confirmar`], ['PATCH', `/api/v1/emparejamientos/${id}/confirmar`]
  ]) {
    const r = await pedir(puerto, { metodo, ruta, cabeceras: json, cuerpo: '{"estado":"aprobado"}' });
    assert.ok([401, 404, 405].includes(r.status), `${metodo} ${ruta} → ${r.status}`);
  }
});

test('FR-001 extremo a extremo: pedir → confirmar con el código de la ventana → credencial → estado firmado', async (t) => {
  const lista = [];
  const ventanas = [];
  const emparejador = crearEmparejador({
    dispositivosAdb: async () => ['ZE223DXZ46'],
    abrirVentana: (datos) => { ventanas.push(datos); return { termino: new Promise(() => {}), cerrar: () => { ventanas.cerrada = true; } }; },
    guardarDispositivo: (d) => lista.push(d)
  });
  const { puerto } = await levantar(t, { emparejador, dispositivos: () => lista });
  const p = JSON.parse((await pedir(puerto, { metodo: 'POST', ruta: '/api/v1/emparejamientos', cabeceras: json, cuerpo: '{"nombre":"moto e22"}' })).cuerpo);
  assert.deepEqual(Object.keys(p).sort(), ['id', 'vence']);
  const kc = claveCodigo(ventanas[0].codigo, p.id);
  const ruta = `/api/v1/emparejamientos/${p.id}/confirmar`;
  const otro = ventanas[0].codigo === '000000' ? '111111' : '000000';
  const mala = await pedir(puerto, { metodo: 'POST', ruta, cabeceras: json, cuerpo: JSON.stringify({ prueba: pruebaConfirmacion(claveCodigo(otro, p.id), p.id) }) });
  assert.equal(mala.status, 403);
  const r = await pedir(puerto, { metodo: 'POST', ruta, cabeceras: json, cuerpo: JSON.stringify({ prueba: pruebaConfirmacion(kc, p.id) }) });
  assert.equal(r.status, 200);
  assert.equal(r.headers['x-moiras-firma'], firmaConfirmacion(kc, p.id, 200, r.cuerpo));
  const { dispositivo, credencial } = JSON.parse(r.cuerpo);
  assert.equal(ventanas.cerrada, true);
  const est = await firmado(puerto, { disp: dispositivo, cred: credencial });
  assert.equal(est.status, 200);
  assert.equal(est.headers['x-moiras-firma'], firmaRespuesta(credencial, est.nonce, 200, est.cuerpo));
});

test('T-11 los rechazos de autenticación quedan en el registro, sin la credencial ni la firma', async (t) => {
  const { puerto, anotados } = await levantar(t);
  const r = await firmado(puerto, { cred: 'x'.repeat(43) });
  assert.equal(r.status, 401);
  assert.equal(anotados.length, 1);
  assert.equal(anotados[0].tipo, 'auth');
  assert.equal(anotados[0].resultado, 'rechazado');
  assert.ok(!JSON.stringify(anotados[0]).includes('x'.repeat(43)));
  assert.ok(!JSON.stringify(anotados[0]).match(/[0-9a-f]{64}/));
});
