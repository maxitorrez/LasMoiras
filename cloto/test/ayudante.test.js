// Ayudante por líneas (acciones-v1 §2): orden → una línea JSON; en serie, con plazo y relanzamiento. Lanzador real sin shell.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearAyudante, lanzarDesprendido, SCRIPT_AYUDANTE } from '../src/acciones/ayudante.js';

// Doble del ayudante: un node que contesta por líneas («lento» no contesta, «morir» sale)
const DOBLE = `
const rl = require('node:readline').createInterface({ input: process.stdin });
rl.on('line', (l) => {
  if (l === 'lento') return;
  if (l === 'morir') process.exit(3);
  if (l === 'mic estado') return console.log('{"ok":true,"silenciado":true}');
  console.log(JSON.stringify({ ok: true, eco: l }));
});`;
const doble = (t, o = {}) => { const a = crearAyudante({ exe: process.execPath, args: ['-e', DOBLE], plazoMs: 300, sondeoMs: 0, ...o }); t.after(() => a.detener()); return a; };

test('contesta en orden aunque las órdenes lleguen juntas', async (t) => {
  // Mide el orden, no el plazo: 300 ms incluye arrancar el node hijo y bajo la suite en paralelo a veces no alcanza (falla intermitente vista 2026-12-08).
  const a = doble(t, { plazoMs: 4000 });
  const r = await Promise.all([a.orden('uno'), a.orden('dos'), a.orden('tres')]);
  assert.deepEqual(r.map((x) => x.eco), ['uno', 'dos', 'tres']);
});

// Plazos holgados donde no se mide el vencimiento: bajo la suite en paralelo arrancar un node hijo puede pasar los 300 ms
test('sin respuesta en el plazo → null, y la orden siguiente funciona (proceso relanzado)', async (t) => {
  const a = doble(t, { plazoMs: 1500 });
  assert.equal(await a.orden('lento'), null);
  assert.equal((await a.orden('otra')).eco, 'otra');
});

test('si el proceso muere, la orden pendiente da null y la siguiente lo relanza', async (t) => {
  const a = doble(t, { plazoMs: 4000 });
  assert.equal(await a.orden('morir'), null);
  assert.equal((await a.orden('vuelve')).eco, 'vuelve');
});

test('las órdenes con salto de línea se rechazan sin mandarse', async (t) => {
  const a = doble(t, { plazoMs: 4000 });
  assert.equal(await a.orden('tecla 179\nmic alternar'), null);
  assert.equal((await a.orden('ok')).eco, 'ok');
});

test('micSilenciado: lee «mic estado» en el sondeo; null antes de la primera lectura', async (t) => {
  const a = doble(t, { sondeoMs: 20 });
  assert.equal(a.micSilenciado(), null);
  for (let i = 0; i < 50 && a.micSilenciado() === null; i++) await new Promise((r) => setTimeout(r, 20));
  assert.equal(a.micSilenciado(), true);
});

test('lanzador real: arranca un .exe sin shell; un ejecutable inexistente → fallo con motivo', async () => {
  assert.deepEqual(await lanzarDesprendido(process.execPath, ['-e', '0']), { ok: true });
  const r = await lanzarDesprendido('C:\\no\\existe\\nada.exe', []);
  assert.equal(r.ok, false);
  assert.match(r.motivo, /ENOENT|no existe/);
});

test('script real de PowerShell: «mic estado» contesta booleano u error controlado; orden desconocida → error', { skip: process.platform !== 'win32', timeout: 30000 }, async (t) => {   // Add-Type compila C#: con la suite en paralelo supera los 5 s globales
  const a = crearAyudante({ exe: 'powershell.exe', args: ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', SCRIPT_AYUDANTE], plazoMs: 15000, sondeoMs: 0 });
  t.after(() => a.detener());
  const e = await a.orden('mic estado');
  assert.ok(e && (typeof e.silenciado === 'boolean' || e.ok === false), JSON.stringify(e));
  assert.deepEqual(await a.orden('tecla 13'), { ok: false, error: 'orden desconocida' });   // Enter: fuera de la tabla
  assert.deepEqual(await a.orden('calc'), { ok: false, error: 'orden desconocida' });
});
