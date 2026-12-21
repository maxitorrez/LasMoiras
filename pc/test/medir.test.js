// Paso 9 (backlog E6): medición de 24 h — AC-022, umbral de memoria de BR-009 y CPU de Cloto en reposo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { interpretarMeminfo, interpretarBateria, interpretarFoco, paqueteFoco, cpuEntre, resumir, filaCsv, CABECERA, COLUMNAS, contarReinicios, cobertura, evaluarAc022, AC022 } from '../medir.mjs';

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

// 2026-12-14: la 3.ª corrida mostró «salud p95 1» con 155 reinicios de Cloto en el día: el resumen debe contarlos.
test('contarReinicios: cada cambio de pid de Cloto es un reinicio; los huecos sin pid no cuentan', () => {
  const f = (clotoPid) => ({ clotoPid });
  assert.equal(contarReinicios([f(10), f(10), f(10)]), 0);
  assert.equal(contarReinicios([f(10), f(null), f(11), f(11), f(12)]), 2);
  assert.equal(contarReinicios([f(null), f(10)]), 0, 'el primer pid visto no es un reinicio');
  assert.equal(contarReinicios([]), 0);
});

test('cobertura: fracción del tiempo realmente muestreado; un hueco es > 2 intervalos sin fila', () => {
  const cada = 60_000;
  const seguidas = Array.from({ length: 61 }, (_, i) => ({ ts: i * cada }));
  assert.deepEqual(cobertura(seguidas, cada), { cobertura: 1, huecos: 0 });
  // 1 h con un salto de la fila del min 15 a la del 45: se pierden 29 min (el salto menos un intervalo normal) → 31/60
  const conHueco = [...Array.from({ length: 16 }, (_, i) => ({ ts: i * cada })), ...Array.from({ length: 16 }, (_, i) => ({ ts: (45 + i) * cada }))];
  const c = cobertura(conHueco, cada);
  assert.equal(c.huecos, 1);
  assert.equal(c.cobertura, 0.52);
  assert.deepEqual(cobertura([], cada), { cobertura: 0, huecos: 0 });
});

test('resumir: con cadaMs agrega reinicios, cobertura y huecos', () => {
  const filas = Array.from({ length: 3 }, (_, i) => ({ ts: i * 60_000, clotoPid: i === 2 ? 2 : 1 }));
  const r = resumir(filas, ['clotoPid'], { cadaMs: 60_000 });
  assert.equal(r.reinicios, 1);
  assert.equal(r.cobertura, 1);
  assert.equal(r.huecos, 0);
});

// AC-022 aprobado por el Señor el 2026-12-14: 6 h (antes 8 h), cobertura ≥ 98 %, 0 reinicios, memoria plana, CPU de Cloto < 2 %
test('evaluarAc022: aprueba solo si se cumplen todos los criterios y nombra cada falla', () => {
  const bueno = {
    horas: 6.1, cobertura: 0.995, reinicios: 0,
    salud: { min: 1 }, enFrente: { min: 1 }, clotoCpu: { p95: 0.8 },
    appMb: { pendientePorHora: -0.8 }, rendererMb: { pendientePorHora: 0.4 }, clotoMb: { pendientePorHora: 0.2 }
  };
  assert.equal(AC022.horas, 6);
  assert.deepEqual(evaluarAc022(bueno), { aprobado: true, motivos: [] });
  const malo = { ...bueno, horas: 5.5, cobertura: 0.9, reinicios: 3, clotoCpu: { p95: 2 }, rendererMb: { pendientePorHora: 1.5 }, enFrente: { min: 0 } };
  const r = evaluarAc022(malo);
  assert.equal(r.aprobado, false);
  for (const m of ['horas', 'cobertura', 'reinicios', 'clotoCpu', 'rendererMb', 'enFrente']) assert.ok(r.motivos.some((x) => x.startsWith(m)), m);
  assert.equal(evaluarAc022({ ...bueno, appMb: { n: 0 } }).aprobado, false, 'sin datos no aprueba');
});

test('filaCsv: columnas en orden fijo, nulos vacíos, sin comas sueltas', () => {
  assert.equal(CABECERA.split(',')[0], 'hora');
  const f = filaCsv({ hora: '2026-12-10T12:00:00.000Z', salud: 1, rendererMb: 69.3, appMb: null });
  assert.equal(f.split(',').length, CABECERA.split(',').length);
  assert.ok(f.startsWith('2026-12-10T12:00:00.000Z,1,'));
});

// 2026-12-21: la 4.ª corrida dio «horas 5.98 < 6» con 360 muestras cada 60 s: el lapso primero→último
// (359 min) nunca llega a las horas pedidas. Con cadaMs, cada fila cubre su intervalo.
test('resumir: con cadaMs, horas = lapso + un intervalo (360 filas cada 60 s = 6 h)', () => {
  const filas = Array.from({ length: 360 }, (_, i) => ({ ts: i * 60_000, clotoPid: 1 }));
  assert.equal(resumir(filas, [], { cadaMs: 60_000 }).horas, 6);
  assert.equal(resumir(filas, []).horas, 5.98, 'sin cadaMs sigue siendo el lapso');
  assert.equal(resumir([], [], { cadaMs: 60_000 }).horas, 0);
});

// 2026-12-21: Láquesis perdió el foco 279 de 360 muestras y el CSV no decía quién lo tenía.
test('paqueteFoco: componente de la ventana con foco (forma real del g24)', () => {
  assert.equal(paqueteFoco('  mCurrentFocus=Window{1 u0 com.android.launcher3/com.android.launcher3.Launcher}\n'), 'com.android.launcher3/com.android.launcher3.Launcher');
  assert.equal(paqueteFoco('  mCurrentFocus=Window{9b67a7f u0 ar.torres.moiras/ar.torres.moiras.MainActivity}\n'), 'ar.torres.moiras/ar.torres.moiras.MainActivity');
  assert.equal(paqueteFoco('  mCurrentFocus=Window{2 u0 NotificationShade}\n'), 'NotificationShade');
  assert.equal(paqueteFoco('  mCurrentFocus=null\n'), 'null');
  assert.equal(paqueteFoco(''), null, 'sin respuesta de adb');
});

test('foco: columna nueva al final del CSV (las anteriores no cambian de lugar)', () => {
  assert.equal(COLUMNAS.at(-1), 'foco');
  assert.equal(COLUMNAS.indexOf('clotoPid'), 10);
  assert.ok(filaCsv({ foco: 'com.android.launcher3/com.android.launcher3.Launcher' }).endsWith(',com.android.launcher3/com.android.launcher3.Launcher'));
});

test('resumir: focosAjenos cuenta quién tuvo el foco cuando no fue Láquesis', () => {
  const filas = [
    { ts: 0, enFrente: 1, foco: 'ar.torres.moiras/ar.torres.moiras.MainActivity' },
    { ts: 60_000, enFrente: 0, foco: 'com.android.launcher3/com.android.launcher3.Launcher' },
    { ts: 120_000, enFrente: 0, foco: 'com.android.launcher3/com.android.launcher3.Launcher' },
    { ts: 180_000, enFrente: 0, foco: 'null' },
    { ts: 240_000, enFrente: null, foco: null }
  ];
  assert.deepEqual(resumir(filas, [], { cadaMs: 60_000 }).focosAjenos, { 'com.android.launcher3/com.android.launcher3.Launcher': 2, null: 1 });
});
