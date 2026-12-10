// W1 (FR-011, widgets-v1): cuotas de Claude que Claude Code entrega a la línea de estado (rate_limits).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { extraerCuotas, textoLinea, guardarCuotas, leerCuotas } from '../src/widgets/cuotas.js';

// Forma documentada (code.claude.com/docs/en/statusline, «Rate limit usage»); el resto del JSON se recorta.
const ENTRADA = {
  session_id: 's', transcript_path: 'C:\\x.jsonl', cwd: 'P:\\Desarrollos\\LasMoiras',
  model: { id: 'claude-opus-5-5', display_name: 'Opus 5.5' },
  context_window: { context_window_size: 1000000, used_percentage: 32.6, current_usage: { input_tokens: 2, output_tokens: 600, cache_creation_input_tokens: 458, cache_read_input_tokens: 325992 } },
  rate_limits: { five_hour: { used_percentage: 42.4, resets_at: 1765330000 }, seven_day: { used_percentage: 18, resets_at: 1765800000 } }
};

test('extraerCuotas: solo porcentajes y horas de reinicio (ms); nada más del JSON', () => {
  assert.deepEqual(extraerCuotas(ENTRADA, 1000), {
    cinco: { usado: 42.4, reinicia: 1765330000 * 1000 }, siete: { usado: 18, reinicia: 1765800000 * 1000 }, ts: 1000
  });
});

test('extraerCuotas: ventanas faltantes o con tipos malos se omiten; sin ninguna → null', () => {
  assert.deepEqual(extraerCuotas({ rate_limits: { seven_day: { used_percentage: 5, resets_at: 10 } } }, 1), { siete: { usado: 5, reinicia: 10000 }, ts: 1 });
  for (const malo of [{}, { rate_limits: null }, { rate_limits: { five_hour: { used_percentage: '42', resets_at: 1 } } },
    { rate_limits: { five_hour: { used_percentage: 101, resets_at: 1 } } }, { rate_limits: { five_hour: { used_percentage: 5, resets_at: -1 } } }, null, 'x']) {
    assert.equal(extraerCuotas(malo, 1), null, JSON.stringify(malo));
  }
});

test('textoLinea: cuotas y contexto; sin cuotas solo modelo y contexto; nunca rompe', () => {
  assert.equal(textoLinea(ENTRADA), 'Opus 5.5 · 5h 42% · 7d 18% · contexto 326k');
  assert.equal(textoLinea({ model: { display_name: 'Opus 5.5' } }), 'Opus 5.5');
  assert.equal(textoLinea(null), 'Claude');
  assert.equal(textoLinea({ model: { display_name: 'X\u001b[31m' } }), 'X[31m', 'sin caracteres de control en la terminal');
});

const tmp = (t) => { const d = mkdtempSync(join(tmpdir(), 'moiras-cuotas-')); t.after(() => rmSync(d, { recursive: true, force: true })); return d; };

test('guardarCuotas / leerCuotas: archivo atómico; leer descarta ventanas vencidas y datos rotos', (t) => {
  const r = join(tmp(t), 'sub', 'cuotas.json');
  guardarCuotas(r, extraerCuotas(ENTRADA, 5));
  assert.deepEqual(JSON.parse(readFileSync(r, 'utf8')).cinco, { usado: 42.4, reinicia: 1765330000000 });
  assert.deepEqual(leerCuotas(r, 1765330000000 - 1).cinco, { usado: 42.4, reinicia: 1765330000000 });
  const tarde = leerCuotas(r, 1765330000000 + 1);
  assert.equal(tarde.cinco, undefined, 'la ventana de 5 h ya se reinició: no se muestra un porcentaje viejo');
  assert.deepEqual(tarde.siete.usado, 18);
  assert.deepEqual(leerCuotas(r, 1765800000000 + 1), { sinDatos: true });
  writeFileSync(r, '{roto');
  assert.deepEqual(leerCuotas(r, 1), { sinDatos: true });
  assert.deepEqual(leerCuotas(join(tmp(t), 'no-existe.json'), 1), { sinDatos: true });
  writeFileSync(r, JSON.stringify({ cinco: { usado: 'mucho', reinicia: 9e15 }, ts: 1 }));
  assert.deepEqual(leerCuotas(r, 1), { sinDatos: true });
});

test('guardarCuotas(null) no borra el último dato válido', (t) => {
  const r = join(tmp(t), 'cuotas.json');
  guardarCuotas(r, extraerCuotas(ENTRADA, 5));
  guardarCuotas(r, null);
  assert.equal(JSON.parse(readFileSync(r, 'utf8')).siete.usado, 18);
});

// El script real que corre Claude Code: lee stdin, imprime una línea, guarda solo cuotas.
const SCRIPT = fileURLToPath(new URL('../../pc/linea-estado.mjs', import.meta.url));
test('pc/linea-estado.mjs: imprime la línea y escribe cuotas.json en LASMOIRAS_DATOS', { timeout: 20000 }, (t) => {
  const d = tmp(t);
  const p = spawnSync(process.execPath, [SCRIPT], { input: JSON.stringify(ENTRADA), encoding: 'utf8', env: { ...process.env, LASMOIRAS_DATOS: d } });
  assert.equal(p.status, 0, p.stderr);
  assert.equal(p.stdout.trim(), 'Opus 5.5 · 5h 42% · 7d 18% · contexto 326k');
  const guardado = JSON.parse(readFileSync(join(d, 'cuotas.json'), 'utf8'));
  assert.deepEqual(Object.keys(guardado).sort(), ['cinco', 'siete', 'ts']);
  assert.ok(!readFileSync(join(d, 'cuotas.json'), 'utf8').includes('LasMoiras'), 'ni la carpeta ni el transcript se guardan');
});

test('pc/linea-estado.mjs: entrada basura → imprime algo y sale 0, sin crear archivo', { timeout: 20000 }, (t) => {
  const d = tmp(t);
  const p = spawnSync(process.execPath, [SCRIPT], { input: 'no es json', encoding: 'utf8', env: { ...process.env, LASMOIRAS_DATOS: d } });
  assert.equal(p.status, 0);
  assert.equal(p.stdout.trim(), 'Claude');
  assert.equal(existsSync(join(d, 'cuotas.json')), false);
});
