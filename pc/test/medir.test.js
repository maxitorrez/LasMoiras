// Paso 9 (backlog E6): medición de 24 h — AC-022, umbral de memoria de BR-009 y CPU de Cloto en reposo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { interpretarMeminfo, interpretarBateria, interpretarFoco, cpuEntre, resumir, filaCsv, CABECERA } from '../medir.mjs';

// Salida real del moto g24 (2026-12-10): dumpsys meminfo --package ar.torres.moiras (recortada a lo que se lee)
const MEMINFO = `Applications Memory Usage (in Kilobytes):
Uptime: 123 Realtime: 456

** MEMINFO in pid 30271 [com.google.android.webview:sandboxed_process0:org.chromium.content.app.SandboxedProcessService0:0] **
                   Pss  Private  Private  SwapPss      Rss     Heap     Heap     Heap
           TOTAL PSS:    70969            TOTAL RSS:   142404       TOTAL SWAP PSS:      763

** MEMINFO in pid 30235 [ar.torres.moiras] **
                   Pss  Private  Private  SwapPss      Rss     Heap     Heap     Heap
           TOTAL PSS:   137996            TOTAL RSS:   252968       TOTAL SWAP PSS:      227
`;

test('interpretarMeminfo: app y renderizador del WebView, en MB', () => {
  assert.deepEqual(interpretarMeminfo(MEMINFO), { appMb: 134.8, rendererMb: 69.3 });
  assert.deepEqual(interpretarMeminfo('nada'), { appMb: null, rendererMb: null });
  assert.equal(interpretarMeminfo(MEMINFO.replace(/\*\* MEMINFO in pid 30271[\s\S]*?(?=\*\* MEMINFO in pid 30235)/, '')).rendererMb, null, 'sin renderizador vivo');
});

test('interpretarBateria: nivel y temperatura en °C (dumpsys battery, forma real)', () => {
  assert.deepEqual(interpretarBateria('Current Battery Service state:\n  status: 2\n  level: 95\n  temperature: 300\n'), { bateria: 95, tempC: 30 });
  assert.deepEqual(interpretarBateria(''), { bateria: null, tempC: null });
});

test('interpretarFoco: Láquesis en pantalla (AC-022, sin capturas por decisión del Señor); forma real del g24', () => {
  assert.equal(interpretarFoco('  mCurrentFocus=Window{9b67a7f u0 ar.torres.moiras/ar.torres.moiras.MainActivity}\n  mFocusedApp=ActivityRecord{9bf44a4 u0 ar.torres.moiras/.MainActivity t785}\n'), 1);
  assert.equal(interpretarFoco('  mCurrentFocus=Window{1 u0 com.android.launcher3/com.android.launcher3.Launcher}\n  mFocusedApp=ActivityRecord{2 u0 ar.torres.moiras/.MainActivity t785}\n'), 0, 'solo cuenta el foco actual');
  assert.equal(interpretarFoco('  mCurrentFocus=null\n'), 0);
  assert.equal(interpretarFoco(''), null, 'sin respuesta de adb');
});

test('cpuEntre: % de un hilo entre dos lecturas de tiempos de CPU (unidades de 100 ns)', () => {
  // 0,6 s de CPU en 60 s de reloj = 1 % de un hilo
  assert.equal(cpuEntre({ cpu100ns: 10_000_000, ts: 0 }, { cpu100ns: 16_000_000, ts: 60_000 }), 1);
  assert.equal(cpuEntre(null, { cpu100ns: 1, ts: 1 }), null);
  assert.equal(cpuEntre({ cpu100ns: 50, ts: 0 }, { cpu100ns: 10, ts: 60_000 }), null, 'proceso reiniciado: contador menor');
});

test('resumir: máximo, p95 y pendiente (MB por hora) por columna; nulos ignorados', () => {
  const filas = Array.from({ length: 61 }, (_, i) => ({ ts: i * 60_000, rendererMb: 70 + i * 0.1, appMb: i === 5 ? null : 135, clotoCpu: i % 10 === 0 ? 3 : 0.5 }));
  const r = resumir(filas, ['rendererMb', 'appMb', 'clotoCpu']);
  assert.equal(r.muestras, 61);
  assert.equal(r.horas, 1);
  assert.equal(r.rendererMb.max, 76);
  assert.equal(r.rendererMb.pendientePorHora, 6);
  assert.equal(r.appMb.n, 60);
  assert.equal(r.clotoCpu.p95, 3);
  assert.equal(r.clotoCpu.mediana, 0.5);
});

test('filaCsv: columnas en orden fijo, nulos vacíos, sin comas sueltas', () => {
  assert.equal(CABECERA.split(',')[0], 'hora');
  const f = filaCsv({ hora: '2026-12-10T12:00:00.000Z', salud: 1, rendererMb: 69.3, appMb: null });
  assert.equal(f.split(',').length, CABECERA.split(',').length);
  assert.ok(f.startsWith('2026-12-10T12:00:00.000Z,1,'));
});
