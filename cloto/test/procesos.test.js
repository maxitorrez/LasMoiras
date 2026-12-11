// W4 (FR-014, widgets-v1 §2, §5b, T-25): procesos que más usan, y cerrar uno con doble toque.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { normalizarProcesos, normalizarTodos, esProtegido, crearProcesos, refProceso, SCRIPT_PROCESOS } from '../src/widgets/procesos.js';

const PROPIO = 21320;
const CLAVE = Buffer.alloc(32, 7);
const REF = refProceso(CLAVE, 100, '638690000000000000');
// Forma que contesta el ayudante (procesos.ps1): ya dividida por procesadores; ram en bytes
const P = (o) => ({ pid: 100, nombre: 'chrome.exe', cpu: 1.5, ram: 200 * 1024 * 1024, sesion: 1, inicio: '638690000000000000', cmd: '"C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"', ruta: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', ...o });
const HADES = { pid: 900, nombre: 'node.exe', sesion: 1, cmd: '"C:\\Program Files\\nodejs\\node.exe" P:\\Desarrollos\\ProyectoHades\\server\\main.ts', ruta: 'C:\\Program Files\\nodejs\\node.exe' };

// Revisión T-27 (2026-12-10)
test('R10-1/R10-7: consolas, terminal, Claude Code y el shell de Windows no se cierran (decisión del Señor)', () => {
  const op = { pidPropio: PROPIO };
  for (const n of ['conhost.exe', 'OpenConsole.exe', 'WindowsTerminal.exe', 'claude.exe', 'StartMenuExperienceHost.exe', 'ShellExperienceHost.exe', 'SearchHost.exe', 'RuntimeBroker.exe', 'taskhostw.exe']) {
    assert.equal(esProtegido(P({ nombre: n }), op), true, n);
  }
  assert.equal(esProtegido(P({ nombre: 'adb.exe' }), op), false, 'adb queda cerrable (el Señor no lo eligió)');
});

test('R10-1: un pariente directo (padre o hijo) del ecosistema protege al proceso; los de sistema no contagian', () => {
  const op = { pidPropio: PROPIO };
  assert.equal(esProtegido(P({ nombre: 'cmd.exe', familia: [HADES] }), op), true, 'cmd que lanzó HADES');
  assert.equal(esProtegido(P({ nombre: 'x.exe', familia: [{ pid: PROPIO, nombre: 'node.exe', sesion: 1 }] }), op), true, 'hijo de Cloto');
  assert.equal(esProtegido(P({ nombre: 'x.exe', familia: [{ pid: 5, nombre: 'y.exe', sesion: 1, escucha: true }] }), op), true, 'hijo de quien escucha en un puerto protegido');
  assert.equal(esProtegido(P({ familia: [{ pid: 3, nombre: 'explorer.exe', sesion: 1, cmd: 'C:\\Windows\\Explorer.EXE' }] }), op), false, 'lo abierto desde el Inicio sigue cerrable');
  assert.equal(esProtegido(P({ familia: [{ pid: 3, nombre: 'Code.exe', sesion: 1, cmd: 'Code.exe' }] }), op), false);
  assert.equal(esProtegido(P({ familia: 'x' }), op), false, 'familia mal formada se ignora');
  assert.equal(esProtegido(P({ familia: [null, 3] }), op), false);
});

test('R10-4: protección por puerto en escucha y rutas con barras repetidas', () => {
  const op = { pidPropio: PROPIO };
  assert.equal(esProtegido(P({ nombre: 'node.exe', cmd: 'node server.js', escucha: true }), op), true, 'dueño de 5190/5320/5330/8787 aunque la línea sea relativa');
  assert.equal(esProtegido(P({ nombre: 'node.exe', cmd: 'node P:\\\\Desarrollos\\\\\\PanelAres\\src\\main.js' }), op), true);
  assert.equal(esProtegido(P({ escucha: 'si' }), op), false, 'solo true cuenta');
});

test('R10-3: ref opaco atado a pid + inicio', () => {
  assert.match(REF, /^[A-Za-z0-9_-]{22}$/);
  assert.notEqual(refProceso(CLAVE, 100, '638690000000000001'), REF);
  assert.notEqual(refProceso(CLAVE, 101, '638690000000000000'), REF);
  assert.notEqual(refProceso(Buffer.alloc(32, 8), 100, '638690000000000000'), REF);
  const r = normalizarProcesos({ ok: true, lista: [P({})] }, { pidPropio: PROPIO, ahora: 1, clave: CLAVE });
  assert.deepEqual(Object.keys(r.cpu[0]).sort(), ['cerrable', 'cpu', 'nombre', 'pid', 'ramMb', 'ref']);
  assert.equal(r.cpu[0].ref, REF);
  const t = normalizarTodos({ ok: true, lista: [P({})] }, { pidPropio: PROPIO, ahora: 1, clave: CLAVE });
  assert.equal(t.grupos[0].procesos[0].ref, REF);
  assert.ok(!JSON.stringify([r, t]).includes('638690000000000000'), 'el inicio no sale');
});

test('esProtegido: sistema, sesión 0, nombres fijos, Cloto y proyectos del ecosistema', () => {
  const op = { pidPropio: PROPIO };
  assert.equal(esProtegido(P({}), op), false);
  assert.equal(esProtegido(P({ pid: 0 }), op), true);
  assert.equal(esProtegido(P({ pid: 4 }), op), true);
  assert.equal(esProtegido(P({ pid: PROPIO }), op), true);
  assert.equal(esProtegido(P({ sesion: 0 }), op), true, 'servicios');
  for (const n of ['csrss.exe', 'winlogon.exe', 'WININIT.EXE', 'smss.exe', 'lsass.exe', 'services.exe', 'svchost.exe', 'dwm.exe', 'fontdrvhost.exe', 'sihost.exe', 'explorer.exe', 'Registry', 'Memory Compression']) {
    assert.equal(esProtegido(P({ nombre: n }), op), true, n);
  }
  // Fixtures reales de esta PC (2026-12-10): HADES, su escucha, PanelAres, Cloto, el vigilante y los ayudantes
  for (const cmd of [
    '"C:\\Program Files\\nodejs\\node.exe" P:\\Desarrollos\\ProyectoHades\\server\\main.ts',
    'C:\\Users\\maxit\\AppData\\Roaming\\ares-desktop\\models\\vosk-env\\Scripts\\python.exe -I P:\\Desarrollos\\ProyectoHades\\server\\listen\\vosk_kws.py',
    '"C:\\Program Files\\nodejs\\node.exe" P:\\Desarrollos\\PanelAres\\src\\main.js',
    '"C:\\Program Files\\nodejs\\node.exe" "P:\\Desarrollos\\LasMoiras\\cloto\\src\\main.js"',
    'powershell.exe -NoProfile -File "P:\\Desarrollos\\LasMoiras\\pc\\arrancar.ps1"',
    'powershell.exe -NoProfile -File P:\\Desarrollos\\LasMoiras\\cloto\\src\\acciones\\teclado-audio.ps1'
  ]) assert.equal(esProtegido(P({ nombre: 'node.exe', cmd }), op), true, cmd);
  assert.equal(esProtegido(P({ nombre: 'Ares.exe', cmd: '', ruta: 'C:\\Users\\maxit\\AppData\\Local\\Programs\\ares-desktop\\Ares.exe' }), op), true, 'app de escritorio de HADES');
  // Mayúsculas y barras distintas no esquivan la exclusión
  assert.equal(esProtegido(P({ cmd: 'node p:/desarrollos/panelares/src/main.js' }), op), true);
  // Sin línea de comandos legible (otro usuario o elevado) → no se cierra
  assert.equal(esProtegido(P({ cmd: null, ruta: null }), op), true);
  // Headroom (proxy de Claude Code y MCP): protegido por decisión del Señor (2026-12-10). Fixtures reales de esta PC.
  for (const cmd of [
    '"C:\\Users\\maxit\\AppData\\Roaming\\uv\\tools\\headroom-ai\\Scripts\\python.exe" "C:\\Users\\maxit\\.local\\bin\\headroom.exe" proxy --port 8787',
    '"C:\\Users\\maxit\\.local\\bin\\headroom.EXE" mcp serve'
  ]) assert.equal(esProtegido(P({ nombre: 'python.exe', cmd }), op), true, cmd);
  // Otro node cualquiera sí se puede cerrar
  assert.equal(esProtegido(P({ nombre: 'node.exe', cmd: 'node C:\\temp\\bucle.js' }), op), false);
});

test('normalizarProcesos: 5 por CPU y 5 por RAM, sin línea de comandos ni ruta, con cerrable', () => {
  const lista = Array.from({ length: 8 }, (_, i) => P({ pid: 200 + i, nombre: `p${i}.exe`, cpu: i, ram: (8 - i) * 1024 * 1024 }));
  lista.push(P({ pid: 300, nombre: 'svchost.exe', cpu: 50, ram: 1 }));
  const r = normalizarProcesos({ ok: true, lista }, { pidPropio: PROPIO, ahora: 7 });
  assert.equal(r.ts, 7);
  assert.deepEqual(r.cpu.map((x) => x.pid), [300, 207, 206, 205, 204]);
  assert.deepEqual(r.ram.map((x) => x.pid), [200, 201, 202, 203, 204]);
  assert.deepEqual(r.cpu[0], { pid: 300, nombre: 'svchost', cpu: 50, ramMb: 0, cerrable: false });
  assert.deepEqual(r.ram[0], { pid: 200, nombre: 'p0', cpu: 0, ramMb: 8, cerrable: true });
  assert.ok(!JSON.stringify(r).includes('Program Files'), 'ni rutas ni líneas de comandos al teléfono');
});

test('normalizarProcesos: respuesta mala → sinDatos; entradas raras se descartan; nombres limpios', () => {
  for (const malo of [null, {}, { ok: false, error: 'fallo-pc' }, { ok: true, lista: 'x' }]) assert.deepEqual(normalizarProcesos(malo, { pidPropio: 1 }), { sinDatos: true });
  const r = normalizarProcesos({ ok: true, lista: [P({ pid: -1 }), P({ pid: 'x' }), P({ pid: 5, cpu: 'mucho' }), P({ pid: 6, nombre: 'a‮b\u0007' + 'x'.repeat(200) + '.exe', cpu: 1000 })] }, { pidPropio: 1, ahora: 1 });
  assert.deepEqual(r.cpu.map((x) => x.pid), [6]);
  assert.ok(r.cpu[0].nombre.startsWith('ab')); assert.ok(r.cpu[0].nombre.length <= 40);
  assert.equal(r.cpu[0].cpu, 100, 'tope 100 %');
});

test('normalizarTodos: «Ver todos» agrupa por nombre, grupos y procesos por RAM, cerrable por proceso, sin rutas', () => {
  const lista = [
    P({ pid: 1, nombre: 'chrome.exe', ram: 100 * 1048576, cpu: 1 }), P({ pid: 2, nombre: 'chrome.exe', ram: 300 * 1048576, cpu: 2 }),
    P({ pid: 3, nombre: 'Notepad.exe', ram: 65 * 1048576, cpu: 0 }),
    P({ pid: 4, nombre: 'node.exe', ram: 95 * 1048576, cmd: '"node.exe" "P:\\Desarrollos\\LasMoiras\\cloto\\src\\main.js"' }),
    P({ pid: 5, nombre: 'node.exe', ram: 10 * 1048576, cmd: 'node C:\\temp\\x.js' }),
    P({ pid: 6, nombre: 'svchost.exe', ram: 1, sesion: 0 })
  ];
  const r = normalizarTodos({ ok: true, lista }, { pidPropio: PROPIO, ahora: 3 });
  assert.equal(r.ts, 3);
  assert.deepEqual(r.grupos.map((g) => [g.nombre, g.ramMb, g.procesos.map((p) => p.pid)]), [
    ['chrome', 400, [2, 1]], ['node', 105, [4, 5]], ['Notepad', 65, [3]]
  ], 'la sesión 0 no se lista');
  assert.deepEqual(r.grupos[1].procesos.map((p) => p.cerrable), [false, true]);
  assert.equal(r.grupos[0].cpu, 3);
  assert.ok(!JSON.stringify(r).includes('Desarrollos'));
  assert.deepEqual(normalizarTodos(null, { pidPropio: 1 }), { sinDatos: true });
  const muchos = normalizarTodos({ ok: true, lista: Array.from({ length: 900 }, (_, i) => P({ pid: 10 + i, nombre: `p${i}.exe` })) }, { pidPropio: 1, ahora: 1 });
  assert.equal(muchos.grupos.reduce((s, g) => s + g.procesos.length, 0), 500, 'tope de 500 procesos');
});

test('crearProcesos.todos: pregunta «todos» al pedirlo (no en el tick)', async () => {
  const ordenes = [];
  const p = crearProcesos({ ayudante: { orden: async (o) => { ordenes.push(o); return { ok: true, lista: [P({ pid: 7, nombre: 'Notepad.exe' })] }; } }, pidPropio: PROPIO, registro: { anotar() {} }, ahora: () => 5 });
  const r = await p.todos();
  assert.deepEqual(ordenes, ['todos']);
  assert.equal(r.grupos[0].nombre, 'Notepad'); assert.equal(r.grupos[0].procesos[0].cerrable, true);
});

function armar({ info = P({ pid: 100 }), cerrar = { ok: true }, activo = true } = {}) {
  const ordenes = []; const reg = []; let t = 1000;
  const ayudante = {
    orden: async (o) => {
      ordenes.push(o);
      if (o === 'procesos') return { ok: true, lista: [P({ pid: 100 })] };
      if (o.startsWith('info ')) return info ? { ok: true, existe: true, ...info } : { ok: true, existe: false };
      if (o.startsWith('cerrar ')) return cerrar;
      return null;
    }
  };
  const p = crearProcesos({ ayudante, activo: () => activo, pidPropio: PROPIO, registro: { anotar: (x) => reg.push(x) }, ahora: () => t, aleatorio: () => 'tok_' + 'a'.repeat(20), clave: CLAVE });
  return { p, ordenes, reg, avanzar: (ms) => { t += ms; } };
}

test('R10-3: el 1.er toque exige el ref de la lista; si el pid ya es de otro proceso → 409 sin token', async () => {
  const a = armar({ info: P({ pid: 100, nombre: 'WINWORD.EXE', inicio: '638690000000000999' }) });
  const r = await a.p.cerrar('100', { ref: REF }, 'd1');
  assert.equal(r.status, 409); assert.equal(r.cuerpo.error, 'cambio');
  assert.equal(a.reg.at(-1).resultado, 'cambio');
  assert.deepEqual(a.ordenes, ['info 100']);
  assert.equal((await a.p.cerrar('100', {}, 'd1')).status, 400, 'sin ref no hay primer toque');
});

test('R10-1: el conhost de un protegido (familia en «info») → 403', async () => {
  const a = armar({ info: P({ pid: 100, nombre: 'cmd.exe', familia: [HADES] }) });
  assert.equal((await a.p.cerrar('100', { ref: REF }, 'd1')).status, 403);
});

test('R10-8: «Ver todos» se guarda 2 s (cada pedido es una consulta WMI completa)', async () => {
  const ordenes = []; let t = 0;
  const p = crearProcesos({ ayudante: { orden: async (o) => { ordenes.push(o); return { ok: true, lista: [P({})] }; } }, pidPropio: PROPIO, registro: { anotar() {} }, ahora: () => t, clave: CLAVE });
  await p.todos(); t = 1999; await p.todos();
  assert.deepEqual(ordenes, ['todos']);
  t = 2001; await p.todos();
  assert.deepEqual(ordenes, ['todos', 'todos']);
});

test('crearProcesos.tick: solo con teléfono activo pregunta «procesos»', async () => {
  const a = armar({ activo: false });
  await a.p.tick();
  assert.deepEqual(a.ordenes, []); assert.deepEqual(a.p.dato(), { sinDatos: true });
  const b = armar();
  await b.p.tick();
  assert.deepEqual(b.ordenes, ['procesos']); assert.equal(b.p.dato().cpu[0].pid, 100);
});

test('cerrar: 1.er toque pide confirmación atada al inicio; 2.º toque cierra ese mismo proceso', async () => {
  const a = armar();
  const r1 = await a.p.cerrar('100', { ref: REF }, 'd1');
  assert.equal(r1.status, 200);
  assert.equal(r1.cuerpo.resultado, 'requiere-confirmacion');
  assert.equal(r1.cuerpo.nombre, 'chrome');
  assert.deepEqual(a.ordenes, ['info 100']);
  const r2 = await a.p.cerrar('100', { confirmacion: r1.cuerpo.confirmacion }, 'd1');
  assert.deepEqual(r2, { status: 200, cuerpo: { resultado: 'hecho' } });
  assert.deepEqual(a.ordenes, ['info 100', 'cerrar 100 638690000000000000']);
  assert.deepEqual(a.reg.map((x) => x.resultado), ['confirmacion-pedida', 'hecho']);
  assert.ok(a.reg.every((x) => x.tipo === 'proceso' && x.dispositivo === 'd1' && x.detalle.includes('chrome')));
  // El token se usa una sola vez
  const r3 = await a.p.cerrar('100', { confirmacion: r1.cuerpo.confirmacion }, 'd1');
  assert.equal(r3.status, 409);
});

test('cerrar: token vencido, de otro dispositivo, de otro pid o inventado → 409 sin cerrar', async () => {
  const a = armar();
  const { cuerpo } = await a.p.cerrar('100', { ref: REF }, 'd1');
  assert.equal((await a.p.cerrar('100', { confirmacion: cuerpo.confirmacion }, 'd2')).status, 409);
  assert.equal((await a.p.cerrar('101', { confirmacion: cuerpo.confirmacion }, 'd1')).status, 409);
  assert.equal((await a.p.cerrar('100', { confirmacion: 'otro_' + 'b'.repeat(20) }, 'd1')).status, 409);
  a.avanzar(5001);
  assert.equal((await a.p.cerrar('100', { confirmacion: cuerpo.confirmacion }, 'd1')).status, 409);
  assert.ok(!a.ordenes.some((o) => o.startsWith('cerrar ')));
});

test('cerrar: protegido → 403; no existe → 404; pid o cuerpo inválidos → 400/404, sin preguntar al ayudante', async () => {
  const a = armar({ info: P({ pid: 100, nombre: 'node.exe', cmd: 'node P:\\Desarrollos\\PanelAres\\src\\main.js' }) });
  const r = await a.p.cerrar('100', { ref: REF }, 'd1');
  assert.equal(r.status, 403); assert.equal(r.cuerpo.error, 'protegido');
  assert.equal(a.reg.at(-1).resultado, 'protegido');
  const b = armar({ info: null });
  assert.equal((await b.p.cerrar('100', { ref: REF }, 'd1')).status, 404);
  const c = armar();
  for (const pid of ['0', '4', String(PROPIO)]) assert.equal((await c.p.cerrar(pid, { ref: REF }, 'd1')).status, 403, pid);
  for (const pid of ['', 'x', '-1', '1.5', '99999999', '12 34']) assert.equal((await c.p.cerrar(pid, { ref: REF }, 'd1')).status, 404, pid);
  for (const cu of [null, [], {}, { ref: 'corto' }, { ref: REF + 'x' }, { ref: 3 }, { ref: REF, confirmacion: 'a' }, { confirmacion: 3 }, { otra: 1 }, { confirmacion: 'a', x: 1 }]) assert.equal((await c.p.cerrar('100', cu, 'd1')).status, 400, JSON.stringify(cu));
  assert.deepEqual(c.ordenes, [], 'nada llega al ayudante');
});

test('cerrar: el pid cambió de dueño (otro inicio) o el ayudante falla → «fallo» con motivo', async () => {
  const a = armar({ cerrar: { ok: false, error: 'cambio' } });
  const { cuerpo } = await a.p.cerrar('100', { ref: REF }, 'd1');
  const r = await a.p.cerrar('100', { confirmacion: cuerpo.confirmacion }, 'd1');
  assert.deepEqual(r, { status: 200, cuerpo: { resultado: 'fallo', detalle: 'el proceso ya no es el mismo' } });
  const b = armar({ cerrar: null });
  const x = await b.p.cerrar('100', { ref: REF }, 'd1');
  const r2 = await b.p.cerrar('100', { confirmacion: x.cuerpo.confirmacion }, 'd1');
  assert.equal(r2.cuerpo.resultado, 'fallo'); assert.equal(r2.cuerpo.detalle, 'la PC no respondió');
  assert.equal(b.reg.at(-1).resultado, 'fallo');
});

test('cerrar: más de 10 toques por segundo de un dispositivo → 429', async () => {
  const a = armar();
  for (let i = 0; i < 10; i++) await a.p.cerrar('100', { ref: REF }, 'd1');
  assert.equal((await a.p.cerrar('100', { ref: REF }, 'd1')).status, 429);
});

// El ayudante real: «procesos» lista con la forma esperada; «info» de un pid inexistente; «cerrar» con inicio
// equivocado no cierra (se prueba sobre un proceso propio de la prueba, nunca sobre uno del Señor).
test('ayudante real: procesos / info / cerrar con inicio distinto', { timeout: 60000, skip: process.platform !== 'win32' && 'solo Windows' }, () => {
  const hijo = spawnSync('powershell.exe', ['-NoProfile', '-Command', '$p = Start-Process -FilePath ping.exe -ArgumentList "-n","30","127.0.0.1" -WindowStyle Hidden -PassThru; $p.Id'], { encoding: 'utf8', timeout: 20000 });
  const pid = Number(hijo.stdout.trim());
  assert.ok(pid > 0, 'proceso de prueba lanzado');
  try {
    const entrada = `procesos\ninfo ${pid}\ninfo 3999999\ncerrar ${pid} 1\ninfo ${pid}\ntodos\n`;
    const p = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', SCRIPT_PROCESOS], { input: entrada, encoding: 'utf8', timeout: 50000 });
    const lineas = p.stdout.trim().split(/\r?\n/);
    assert.equal(lineas.length, 6, p.stdout + p.stderr);
    for (const l of lineas) assert.match(l, /^[\x20-\x7e]+$/, 'solo ASCII');
    const [lista, info, nada, cerrar, otraVez, todos] = lineas.map((l) => JSON.parse(l));
    assert.equal(todos.ok, true);
    assert.ok(todos.lista.some((x) => x.pid === pid), '«todos» incluye el proceso de prueba');
    assert.ok(todos.lista.every((x) => x.sesion !== 0), '«todos» no trae la sesión 0');
    assert.ok(normalizarTodos(todos, { pidPropio: 1 }).grupos.some((g) => /^ping$/i.test(g.nombre)));
    assert.equal(lista.ok, true); assert.ok(Array.isArray(lista.lista) && lista.lista.length > 0 && lista.lista.length <= 10);
    const x = lista.lista[0];
    for (const k of ['pid', 'nombre', 'cpu', 'ram', 'sesion', 'inicio']) assert.ok(k in x, k);
    assert.ok(!normalizarProcesos(lista, { pidPropio: 1 }).sinDatos);
    assert.equal(info.existe, true); assert.equal(info.pid, pid); assert.match(info.nombre, /^PING\.EXE$/i); assert.match(info.inicio, /^\d+$/);
    // R10-1: «info» trae la familia directa (el padre es el powershell que lo lanzó: ya terminó, así que puede faltar)
    assert.ok(Array.isArray(info.familia), 'familia en info');
    assert.ok(lista.lista.every((x) => Array.isArray(x.familia)), 'familia en procesos');
    assert.ok(todos.lista.some((x) => /^conhost/i.test(x.nombre) && x.familia.length > 0), 'los conhost traen a su padre');
    assert.deepEqual(nada, { ok: true, existe: false });
    assert.deepEqual(cerrar, { ok: false, error: 'cambio' });
    assert.equal(otraVez.existe, true, 'con inicio equivocado no se cerró');
    const ok = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', SCRIPT_PROCESOS], { input: `cerrar ${pid} ${info.inicio}\ninfo ${pid}\n`, encoding: 'utf8', timeout: 30000 });
    const [c2, i2] = ok.stdout.trim().split(/\r?\n/).map((l) => JSON.parse(l));
    assert.deepEqual(c2, { ok: true });
    assert.equal(i2.existe, false, 'con el inicio correcto se cerró');
  } finally {
    spawnSync('taskkill.exe', ['/PID', String(pid), '/F'], { stdio: 'ignore' });
  }
});
