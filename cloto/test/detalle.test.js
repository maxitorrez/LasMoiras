// W2 (FR-012, widgets-v1, T-24): modelo y tokens del último mensaje de una sesión, leídos del final del transcript.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync, existsSync, symlinkSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { tmpdir, homedir } from 'node:os';
import { rutaTranscriptValida, leerDetalle, detalleSeguro } from '../src/sesiones/detalle.js';

const SECRETO = 'TEXTO-DE-LA-CONVERSACION-NO-DEBE-SALIR';
// Forma real (Claude Code 2.1.341): las claves de un mensaje del asistente; el contenido se reemplazó.
const asistente = (model, usage, extra = {}) => JSON.stringify({ parentUuid: 'p', isSidechain: false, type: 'assistant', uuid: 'u', timestamp: '2026-12-09T22:00:00.000Z', sessionId: 's', message: { model, id: 'm', type: 'message', role: 'assistant', content: [{ type: 'text', text: SECRETO }], usage }, ...extra });
const USAGE = { input_tokens: 2, cache_creation_input_tokens: 458, cache_read_input_tokens: 325992, output_tokens: 648, output_tokens_details: { thinking_tokens: 128 } };

function raiz(t) {
  const d = mkdtempSync(join(tmpdir(), 'moiras-det-')); t.after(() => rmSync(d, { recursive: true, force: true }));
  const proyectos = join(d, '.claude', 'projects'); mkdirSync(join(proyectos, 'P--X'), { recursive: true });
  return { d, proyectos };
}

test('T-24 rutaTranscriptValida: solo .jsonl dentro de .claude\\projects (normalizada, sin escaparse)', (t) => {
  const { d, proyectos } = raiz(t);
  const ok = join(proyectos, 'P--X', 'a.jsonl'); writeFileSync(ok, '');
  assert.equal(rutaTranscriptValida(ok, { proyectos }), ok);
  for (const malo of [
    join(proyectos, 'P--X', '..', '..', '..', 'otro.jsonl'), join(proyectos, 'P--X', 'a.txt'), join(d, 'fuera.jsonl'),
    '\\\\servidor\\c$\\x.jsonl', 'relativo.jsonl', 42, null, join(proyectos, 'P--X', 'no-existe.jsonl'), ok + '\u0000'
  ]) assert.equal(rutaTranscriptValida(malo, { proyectos }), null, String(malo));
});

test('T-24: un enlace dentro de projects que apunta afuera no vale', { skip: process.platform === 'win32' && 'symlink requiere privilegios en Windows' }, (t) => {
  const { d, proyectos } = raiz(t);
  writeFileSync(join(d, 'fuera.jsonl'), '');
  symlinkSync(join(d, 'fuera.jsonl'), join(proyectos, 'P--X', 'enlace.jsonl'));
  assert.equal(rutaTranscriptValida(join(proyectos, 'P--X', 'enlace.jsonl'), { proyectos }), null);
});

test('W2 leerDetalle: modelo y tokens del último mensaje del asistente principal; nunca texto', (t) => {
  const { proyectos } = raiz(t); const r = join(proyectos, 'P--X', 's.jsonl');
  writeFileSync(r, [
    asistente('claude-sonnet-5-5', { ...USAGE, output_tokens: 1 }),
    JSON.stringify({ type: 'user', message: { role: 'user', content: SECRETO } }),
    asistente('claude-opus-5-5', USAGE),
    asistente('claude-haiku-5-5', { ...USAGE, output_tokens: 9 }, { isSidechain: true }),   // subagente: no cuenta
    JSON.stringify({ type: 'system', content: SECRETO })
  ].join('\n') + '\n');
  const det = leerDetalle(r);
  assert.deepEqual(det, { modelo: 'claude-opus-5-5', contexto: 2 + 458 + 325992, salida: 648, ts: Date.parse('2026-12-09T22:00:00.000Z') });
  assert.ok(!JSON.stringify(det).includes(SECRETO));
});

test('W2 leerDetalle: lee solo el final (archivo grande) y no escribe el transcript', (t) => {
  const { proyectos } = raiz(t); const r = join(proyectos, 'P--X', 'grande.jsonl');
  const relleno = JSON.stringify({ type: 'user', message: { content: 'x'.repeat(1000) } });
  writeFileSync(r, asistente('viejo', USAGE) + '\n' + Array(2000).fill(relleno).join('\n') + '\n' + asistente('claude-opus-5-5', USAGE) + '\n');
  const antes = createHash('sha256').update(readFileSync(r)).digest('hex');
  assert.equal(leerDetalle(r).modelo, 'claude-opus-5-5');
  assert.equal(createHash('sha256').update(readFileSync(r)).digest('hex'), antes);
});

test('W2 leerDetalle: sin mensaje del asistente al final, líneas rotas o tipos malos → null', (t) => {
  const { proyectos } = raiz(t); const r = join(proyectos, 'P--X', 'x.jsonl');
  writeFileSync(r, '{roto\n' + JSON.stringify({ type: 'user' }) + '\n');
  assert.equal(leerDetalle(r), null);
  writeFileSync(r, asistente(42, USAGE) + '\n');
  assert.equal(leerDetalle(r), null);
  writeFileSync(r, asistente('claude-opus-5-5', { input_tokens: 'mucho' }) + '\n');
  assert.equal(leerDetalle(r), null);
  writeFileSync(r, asistente('claude-<script>', USAGE) + '\n');
  assert.equal(leerDetalle(r), null, 'el modelo solo puede tener caracteres de un id');
  assert.equal(leerDetalle(join(proyectos, 'no-existe.jsonl')), null);
});

// Revisión T-27, R10-9: la ruta se valida al recibir el hook y se vuelve a validar al leer (entre medio una
// carpeta pudo cambiarse por una unión que sale de .claude\projects).
test('R10-9: detalleSeguro revalida la ruta en el momento de leer', (t) => {
  const { d, proyectos } = raiz(t);
  const r = join(proyectos, 'P--X', 'x.jsonl');
  writeFileSync(r, asistente('claude-opus-5-5', USAGE) + '\n');
  assert.equal(detalleSeguro(r, { proyectos }).modelo, 'claude-opus-5-5');
  const fuera = join(d, 'fuera.jsonl');
  writeFileSync(fuera, asistente('claude-opus-5-5', USAGE) + '\n');
  assert.equal(detalleSeguro(fuera, { proyectos }), null, 'fuera de .claude\\projects');
  assert.equal(detalleSeguro(join(proyectos, 'P--X', '..', '..', '..', 'fuera.jsonl'), { proyectos }), null, 'con ..');
  assert.equal(detalleSeguro(null, { proyectos }), null);
});

// Fixture real: el transcript de una sesión de esta PC, solo lectura (se comprueba que no cambia).
test('fixture real: el transcript más reciente de esta PC da modelo y tokens, sin texto', (t) => {
  const proyectos = join(homedir(), '.claude', 'projects');
  if (!existsSync(proyectos)) return t.skip('sin transcripts en esta PC');
  const archivos = [];
  for (const c of readdirSyncSeguro(proyectos)) for (const f of readdirSyncSeguro(join(proyectos, c))) if (f.endsWith('.jsonl')) archivos.push(join(proyectos, c, f));
  // Los 5 más recientes: una sesión recién abierta todavía no tiene respuesta del asistente (dio null una vez).
  const recientes = archivos.map((f) => [f, statSyncSeguro(f)]).filter(([, s]) => s).sort((a, b) => b[1].mtimeMs - a[1].mtimeMs).slice(0, 5).map(([f]) => f);
  if (!recientes.length) return t.skip('sin transcripts');
  for (const r of recientes) assert.equal(rutaTranscriptValida(r), r);
  const det = recientes.map((r) => leerDetalle(r)).find(Boolean);
  assert.ok(det, 'alguno de los 5 transcripts más recientes debería tener un mensaje del asistente');
  assert.match(det.modelo, /^[a-z0-9][a-z0-9._-]*$/);
  assert.ok(Number.isInteger(det.contexto) && det.contexto > 0);
  assert.deepEqual(Object.keys(det).sort(), ['contexto', 'modelo', 'salida', 'ts']);
});

import { readdirSync, statSync } from 'node:fs';
function readdirSyncSeguro(d) { try { return readdirSync(d); } catch { return []; } }
function statSyncSeguro(f) { try { return statSync(f); } catch { return null; } }
