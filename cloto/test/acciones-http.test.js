// Acciones por HTTP (acciones-v1 §3-4): ruta firmada, /estado con la botonera, SEC-11/12 por la red y T-22.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { crearServidor } from '../src/http/servidor.js';
import { crearAcciones } from '../src/acciones/acciones.js';
import { validarCatalogo, CATALOGO_INICIAL } from '../src/acciones/catalogo.js';
import { crearAtropos } from '../src/atropos/atropos.js';
import { crearPanel } from '../src/acciones/panel.js';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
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

const ATAJOS = ['vscode', 'claude', 'chrome'].map((id) => ({ id, etiqueta: id, icono: 'i-code', tipo: 'programa', programa: process.execPath, argumentos: [], grupo: 'panel' }));
const CATALOGO = validarCatalogo({ version: 1, acciones: [...CATALOGO_INICIAL.acciones, ...ATAJOS] }).acciones;

async function levantar(t, { arranque } = {}) {
  const ordenes = []; const lanzados = []; const registro = [];
  const dir = mkdtempSync(join(tmpdir(), 'moiras-panel-http-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const panel = crearPanel({ ruta: join(dir, 'panel.json'), catalogo: () => CATALOGO, proteger: () => true, registro: { anotar: (x) => registro.push(x) } });
  const acciones = crearAcciones({
    catalogo: () => CATALOGO,
    lanzar: async (exe, args) => { lanzados.push({ exe, args }); return { ok: true }; },
    ayudante: { orden: async (o) => { ordenes.push(o); return o === 'mic alternar' ? { ok: true, silenciado: true } : { ok: true }; }, micSilenciado: () => false },
    registro: { anotar: (x) => registro.push(x) },
    explorer: 'C:\\Windows\\explorer.exe',
    // Todo confirmado en la PC: estas pruebas miran la red (la confirmación M-1 se prueba en acciones.test.js)
    confirmacion: { huellaDe: (a) => a.id, confirmados: { tiene: () => true, agregar() {} }, abrirVentana: () => ({ termino: Promise.resolve('cancelar') }) }
  });
  const atropos = crearAtropos({ registro: { anotar() {} } });
  const srv = crearServidor({
    dispositivos: () => [{ id: 'd1', nombre: 'moto', credencial: K, revocado: false }],
    tokenHooks: 'k'.repeat(43), registro: { anotar: (x) => registro.push(x) }, estado: () => ({ pc: {}, sesiones: [] }),
    acciones, panel, atropos, logos: { todos: () => ({ vscode: 'data:image/png;base64,AAAA' }) }, version: 't', ...(arranque !== undefined ? { arranque } : {})
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  t.after(() => new Promise((r) => { atropos.cerrarTodo(); srv.closeAllConnections(); srv.close(r); }));
  return { puerto: srv.address().port, ordenes, lanzados, registro };
}

async function firmado(puerto, { metodo = 'GET', ruta, cuerpo = '', ts = Date.now(), nonce = nuevoNonce() }) {
  const r = await pedir(puerto, { metodo, ruta, cuerpo: cuerpo === '' ? undefined : cuerpo, cabeceras: { authorization: cabeceraAutorizacion('d1', K, { metodo, ruta, ts, nonce, cuerpo }), 'content-type': 'application/json' } });
  return { ...r, nonce, json: r.cuerpo ? JSON.parse(r.cuerpo) : null };
}
const accion = (puerto, id, cuerpo = '{}', extra = {}) => firmado(puerto, { metodo: 'POST', ruta: '/api/v1/acciones/' + id, cuerpo, ...extra });

test('/estado firmado incluye la botonera pública (sin url, programa ni argumentos)', async (t) => {
  const { puerto } = await levantar(t);
  const e = await firmado(puerto, { ruta: '/api/v1/estado' });
  assert.equal(e.status, 200);
  assert.deepEqual(e.json.acciones.map((a) => a.id), ['media.play', 'media.siguiente', 'vol.menos', 'vol.mas', 'mic', 'web', 'vscode', 'claude', 'chrome']);
  assert.equal(e.json.acciones[4].activo, false);
  assert.ok(!e.cuerpo.includes('google'));
});

test('TC-016 por la red: tocar «mic» → hecho «silenciado», respuesta firmada', async (t) => {
  const { puerto, ordenes } = await levantar(t);
  const r = await accion(puerto, 'mic');
  assert.equal(r.status, 200);
  assert.deepEqual(r.json, { resultado: 'hecho', detalle: 'silenciado' });
  assert.equal(r.headers['x-moiras-firma'], firmaRespuesta(K, r.nonce, 200, r.cuerpo));
  assert.deepEqual(ordenes, ['mic alternar']);
});

test('TC-017 / SEC-11 por la red: ids peligrosos → 404 firmado, nada ejecutado', async (t) => {
  const { puerto, ordenes, lanzados } = await levantar(t);
  for (const id of ['no-existe', '..%2Fweb', 'web%3Bcalc', 'web%26%26calc', 'web%7Ccalc', 'web%60x%60', 'web%24(x)', 'web%20x', 'w%C3%A9b', 'w'.repeat(41), 'web/extra']) {
    const r = await accion(puerto, id);
    assert.equal(r.status, 404, id);
    assert.equal(r.headers['x-moiras-firma'], firmaRespuesta(K, r.nonce, 404, r.cuerpo), id);
  }
  assert.equal(ordenes.length + lanzados.length, 0);
});

test('SEC-12 por la red: cuerpo con args/cmd → 400; JSON inválido → 400; sin ejecutar', async (t) => {
  const { puerto, lanzados } = await levantar(t);
  assert.equal((await accion(puerto, 'web', JSON.stringify({ args: ['file:///c:/'] }))).status, 400);
  assert.equal((await accion(puerto, 'web', JSON.stringify({ cmd: 'calc' }))).status, 400);
  assert.equal((await accion(puerto, 'web', '{roto')).status, 400);
  assert.equal(lanzados.length, 0);
  assert.equal((await accion(puerto, 'web', '')).status, 200);   // cuerpo vacío = {}
  assert.deepEqual(lanzados, [{ exe: 'C:\\Windows\\explorer.exe', args: ['https://www.google.com'] }]);
});

test('sin firma o con otro método: 401 / 404, nada ejecutado', async (t) => {
  const { puerto, ordenes } = await levantar(t);
  assert.equal((await pedir(puerto, { metodo: 'POST', ruta: '/api/v1/acciones/mic', cuerpo: '{}' })).status, 401);
  assert.equal((await firmado(puerto, { metodo: 'GET', ruta: '/api/v1/acciones/mic' })).status, 404);
  assert.equal(ordenes.length, 0);
});

test('T-22: un pedido con ts anterior al arranque de Cloto se rechaza en rutas con efecto; /estado sigue', async (t) => {
  const arranque = Date.now();
  const { puerto, ordenes } = await levantar(t, { arranque });
  const viejo = arranque - 2000;   // dentro de la ventana de 30 s, pero de antes del reinicio
  assert.equal((await accion(puerto, 'mic', '{}', { ts: viejo })).status, 401);
  assert.equal((await firmado(puerto, { metodo: 'POST', ruta: '/api/v1/permisos/' + 'a'.repeat(22) + '/decision', cuerpo: '{"decision":"denegar"}', ts: viejo })).status, 401);
  assert.equal((await firmado(puerto, { ruta: '/api/v1/estado', ts: viejo })).status, 200);
  assert.equal(ordenes.length, 0);
  assert.equal((await accion(puerto, 'mic', '{}', { ts: arranque + 10 })).status, 200);
});

// Panel (panel-v1 §3, AC-025/026)
const guardarPanel = (puerto, cuerpo, extra = {}) => firmado(puerto, { metodo: 'POST', ruta: '/api/v1/panel', cuerpo, ...extra });

test('/estado trae «panel» (ids visibles) y el grupo de cada acción', async (t) => {
  const { puerto } = await levantar(t);
  const e = await firmado(puerto, { ruta: '/api/v1/estado' });
  assert.deepEqual(e.json.panel, ['vscode', 'claude', 'chrome']);
  assert.equal(e.json.acciones.find((a) => a.id === 'claude').grupo, 'panel');
  assert.equal(e.json.acciones.find((a) => a.id === 'mic').grupo, 'botonera');
});

test('AC-025 por la red: guardar el panel → 200 firmado y /estado lo refleja', async (t) => {
  const { puerto } = await levantar(t);
  const r = await guardarPanel(puerto, JSON.stringify({ visibles: ['chrome', 'vscode'] }));
  assert.equal(r.status, 200);
  assert.deepEqual(r.json, { resultado: 'guardado', visibles: ['chrome', 'vscode'] });
  assert.equal(r.headers['x-moiras-firma'], firmaRespuesta(K, r.nonce, 200, r.cuerpo));
  assert.deepEqual((await firmado(puerto, { ruta: '/api/v1/estado' })).json.panel, ['chrome', 'vscode']);
});

test('AC-026 por la red: id no registrado, ruta o JSON roto → 400 y el panel no cambia', async (t) => {
  const { puerto } = await levantar(t);
  for (const c of [JSON.stringify({ visibles: ['calc'] }), JSON.stringify({ visibles: ['C:\\Windows\\System32\\calc.exe'] }), JSON.stringify({ visibles: ['mic'] }), '{roto', '']) {
    assert.equal((await guardarPanel(puerto, c)).status, 400, c);
  }
  assert.deepEqual((await firmado(puerto, { ruta: '/api/v1/estado' })).json.panel, ['vscode', 'claude', 'chrome']);
  assert.equal((await firmado(puerto, { metodo: 'GET', ruta: '/api/v1/panel' })).status, 404);
});

test('logos (panel-v1 §5): GET /api/v1/logos firmado devuelve los data URI; sin firma 401; POST 404', async (t) => {
  const { puerto } = await levantar(t);
  const r = await firmado(puerto, { ruta: '/api/v1/logos' });
  assert.equal(r.status, 200);
  assert.deepEqual(r.json, { logos: { vscode: 'data:image/png;base64,AAAA' } });
  assert.equal(r.headers['x-moiras-firma'], firmaRespuesta(K, r.nonce, 200, r.cuerpo));
  assert.equal((await pedir(puerto, { ruta: '/api/v1/logos' })).status, 401);
  assert.equal((await firmado(puerto, { metodo: 'POST', ruta: '/api/v1/logos', cuerpo: '{}' })).status, 404);
});

test('/estado no expone rutas de programa ni de logo al teléfono', async (t) => {
  const { puerto } = await levantar(t);
  const e = await firmado(puerto, { ruta: '/api/v1/estado' });
  assert.ok(!e.cuerpo.includes(process.execPath.replaceAll('\\', '\\\\')), 'ruta del programa en /estado');
  assert.ok(e.json.acciones.every((a) => !('logo' in a) && !('programa' in a)));
});

test('T-22 en el panel: ts anterior al arranque → 401', async (t) => {
  const arranque = Date.now();
  const { puerto } = await levantar(t, { arranque });
  assert.equal((await guardarPanel(puerto, JSON.stringify({ visibles: [] }), { ts: arranque - 2000 })).status, 401);
  assert.deepEqual((await firmado(puerto, { ruta: '/api/v1/estado' })).json.panel, ['vscode', 'claude', 'chrome']);
});
