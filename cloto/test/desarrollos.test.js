// Desarrollos en curso (FR-008; desarrollos-v1): lista por RESUMEN, abrir en Claude Code / VS Code y servidores confirmados en la PC.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, symlinkSync, utimesSync, existsSync, readFileSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { leerResumen, listarDesarrollos, crearDesarrollos, ID_DESARROLLO } from '../src/desarrollos/desarrollos.js';
import { validarServidores, huellaServidor, crearServidores } from '../src/desarrollos/servidores.js';
import { createHash } from 'node:crypto';

const CLAVE = Buffer.alloc(32, 3);

const EXE = process.execPath;

test('leerResumen: fecha «Actualizado:» (con o sin hora) y Estado hasta « · », sin markdown, ≤ 80', () => {
  const r = leerResumen('# R\n\nActualizado: 2026-11-16 17:36 · Versión: v0.1.0 · Estado: **validado** para `uso` personal · otra cosa\n', new Date('2026-01-01'));
  assert.deepEqual(r, { actualizado: '2026-11-16', estado: 'validado para uso personal' });
  const largo = leerResumen('Actualizado: 2026-12-01\nEstado: ' + 'x'.repeat(200) + '\n', new Date());
  assert.equal(largo.estado.length, 80);
});

test('leerResumen: «**Estado:**» en negrita y sin «Actualizado» → fecha del archivo', () => {
  const r = leerResumen('# A\n\n**Estado:** proyecto creado. Etapa E0\n', new Date('2026-11-15T12:00:00Z'));
  assert.deepEqual(r, { actualizado: '2026-11-15', estado: 'proyecto creado. Etapa E0' });
});

test('leerResumen: en pausa, archivado o finalizado (sin importar mayúsculas) → no es un desarrollo en curso', () => {
  for (const e of ['**en pausa por decisión del Señor**', 'Archivado', '**finalizado por orden del Señor (2026-11-25)**']) {
    assert.equal(leerResumen(`Actualizado: 2026-11-01 · Estado: ${e}\n`, new Date()), null, e);
  }
});

test('leerResumen: caracteres de control y de formato Unicode (bidi) no llegan al teléfono', () => {
  const r = leerResumen('Actualizado: 2026-11-01\nEstado: ok\u202Eevil\u0007 fin\n', new Date());
  assert.equal(r.estado, 'okevil fin');
});

function raizDePrueba(t) {
  const base = mkdtempSync(join(tmpdir(), 'moiras-des-'));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const raiz = join(base, 'Desarrollos'); mkdirSync(raiz);
  const proyecto = (dir, nombre, texto) => { mkdirSync(join(dir, nombre, 'resumen'), { recursive: true }); writeFileSync(join(dir, nombre, 'resumen', 'RESUMEN.md'), texto); return join(dir, nombre); };
  proyecto(raiz, 'Alfa', 'Actualizado: 2026-12-01 · Estado: E1\n');
  proyecto(raiz, 'Beta', 'Actualizado: 2026-12-05 · Estado: E6\n');
  proyecto(raiz, 'Gamma', 'Actualizado: 2026-12-07 · Estado: en pausa\n');
  proyecto(raiz, 'con espacio', 'Actualizado: 2026-12-07 · Estado: E2\n');
  mkdirSync(join(raiz, 'SinResumen'));
  writeFileSync(join(raiz, 'archivo.md'), 'no es carpeta');
  // SEC-15: una unión que sale de la raíz no cuenta, aunque tenga RESUMEN
  const afuera = proyecto(base, 'Afuera', 'Actualizado: 2026-12-08 · Estado: E9\n');
  symlinkSync(afuera, join(raiz, 'Union'), 'junction');
  return { base, raiz };
}

test('listarDesarrollos: solo carpetas válidas con RESUMEN activo, sin uniones que salen, más reciente primero', (t) => {
  const { raiz } = raizDePrueba(t);
  const l = listarDesarrollos(raiz);
  assert.deepEqual(l.map((d) => d.id), ['Beta', 'Alfa']);
  assert.deepEqual(l[0], { id: 'Beta', estado: 'E6', actualizado: '2026-12-05', carpeta: realpathSync(join(raiz, 'Beta')) });
  assert.equal(listarDesarrollos(join(raiz, 'no-existe')).length, 0);
});

test('real: P:\\Desarrollos lista Las Moiras y no PanelAres (en pausa); solo lee', { skip: !existsSync('P:\\Desarrollos\\LasMoiras') && 'sin vault' }, () => {
  const l = listarDesarrollos('P:\\Desarrollos');
  assert.ok(l.some((d) => d.id === 'LasMoiras'));
  assert.ok(!l.some((d) => d.id === 'PanelAres'));
  assert.ok(l.every((d) => /^\d{4}-\d{2}-\d{2}$/.test(d.actualizado) && ID_DESARROLLO.test(d.id)));
});

test('validarServidores: descarta entradas inválidas (puerto, programa, argumentos, id) y conserva las buenas', () => {
  const r = validarServidores({ version: 1, servidores: {
    Bueno: { programa: EXE, argumentos: ['-e', 'x'], puerto: 5399 },
    PuertoCloto: { programa: EXE, argumentos: [], puerto: 5330 },
    PuertoBajo: { programa: EXE, argumentos: [], puerto: 80 },
    PuertoTexto: { programa: EXE, argumentos: [], puerto: '5399' },
    Cmd: { programa: 'C:\\x\\a.cmd', argumentos: [], puerto: 5400 },
    Relativo: { programa: 'node.exe', argumentos: [], puerto: 5401 },
    Unc: { programa: '\\\\srv\\x.exe', argumentos: [], puerto: 5402 },
    Comillas: { programa: EXE, argumentos: ['a"b'], puerto: 5403 },
    Extra: { programa: EXE, argumentos: [], puerto: 5404, shell: true },
    'mal id': { programa: EXE, argumentos: [], puerto: 5405 }
  } }, { puertoCloto: 5330 });
  assert.deepEqual(Object.keys(r.servidores), ['Bueno']);
  assert.equal(r.avisos.length, 9);
  assert.equal(validarServidores({ version: 2 }).servidores, null);
});

test('huellaServidor: cambia si cambia la carpeta, el programa, un argumento o el puerto', () => {
  const s = { programa: EXE, argumentos: ['a'], puerto: 5399 };
  const hs = (c, x) => huellaServidor(CLAVE, 'X', c, x);
  const h = hs('C:\\p\\X', s);
  assert.match(h, /^[0-9a-f]{64}$/);
  assert.equal(h, hs('C:\\p\\X', { ...s }));
  for (const otro of [hs('C:\\p\\Y', s), hs('C:\\p\\X', { ...s, argumentos: ['b'] }), hs('C:\\p\\X', { ...s, puerto: 5400 }), hs('C:\\p\\X', { ...s, programa: 'C:\\b.exe' })]) {
    assert.notEqual(otro, h);
  }
});

test('AC-039 / M-1: la huella lleva clave; el SHA-256 sin clave (recalculable a mano) no coincide', () => {
  const s = { programa: EXE, argumentos: ['a'], puerto: 5399 };
  const h = huellaServidor(CLAVE, 'X', 'C:\\p\\X', s);
  assert.notEqual(h, huellaServidor(Buffer.alloc(32, 4), 'X', 'C:\\p\\X', s));
  const sinClave = createHash('sha256').update(JSON.stringify(['X', 'C:\\p\\X', s.programa, s.argumentos, s.puerto]), 'utf8').digest('hex');
  assert.notEqual(h, sinClave);
});

test('crearServidores: sin archivo no crea nada; relee al cambiar', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'moiras-srv-')); t.after(() => rmSync(dir, { recursive: true, force: true }));
  const avisos = [];
  const srv = crearServidores({ ruta: join(dir, 'servidores.json'), puertoCloto: 5330, avisar: (m) => avisos.push(m) });
  assert.deepEqual(srv.lista(), {}, 'sin archivo: ningún servidor (no se crea nada solo)');
  assert.equal(existsSync(join(dir, 'servidores.json')), false);
  writeFileSync(join(dir, 'servidores.json'), JSON.stringify({ version: 1, servidores: { A: { programa: EXE, argumentos: [], puerto: 5399 } } }));
  assert.deepEqual(Object.keys(srv.lista()), ['A']);
});

// Ejecutor con dobles: lanzador, puertos, ventana de la PC y túnel.
function armar(t, { servidores = {}, programas, puertoAbierto = new Set(), ventana = 'permitir' } = {}) {
  const { raiz } = raizDePrueba(t);
  const lanzados = []; const ventanas = []; const tuneles = []; const quitados = []; const registro = []; const salidas = [];
  const huellas = new Set();
  let resolverVentana;
  let reloj = 1_000_000;
  const d = crearDesarrollos({
    raiz,
    servidores: () => servidores,
    confirmados: { tiene: (h) => huellas.has(h), agregar: (h) => huellas.add(h) },
    huellaDe: (id, carpeta, s) => huellaServidor(CLAVE, id, carpeta, s),
    programas: programas ?? { wt: 'C:\\L\\WindowsApps\\wt.exe', claude: 'C:\\U\\claude.exe', vscode: 'C:\\L\\Code.exe' },
    lanzar: async (exe, args) => { lanzados.push({ exe, args }); return { ok: true }; },
    lanzarServidor: async (exe, args, op) => { lanzados.push({ exe, args, cwd: op.cwd, servidor: true }); return { ok: true, alSalir: (cb) => salidas.push(cb) }; },
    puertoAbierto: async (p) => puertoAbierto.has(p),
    abrirVentana: (datos) => { ventanas.push(datos); return { termino: ventana === 'manual' ? new Promise((r) => { resolverVentana = r; }) : Promise.resolve(ventana) }; },
    tunel: { asegurar: (p) => tuneles.push(p), quitar: (p) => quitados.push(p) },
    registro: { anotar: (x) => registro.push(x) },
    ahora: () => reloj,
    plazoArranqueMs: 30_000, sondeoMs: 1
  });
  return { d, raiz, lanzados, ventanas, tuneles, quitados, registro, huellas, puertoAbierto, salidas, avanzar: (ms) => { reloj += ms; }, resolverVentana: (v) => resolverVentana(v) };
}
const espera = (ms = 20) => new Promise((r) => setTimeout(r, ms));

test('AC-019: «Claude Code» abre Windows Terminal en la carpeta real con claude.exe; «VS Code» abre la carpeta', async (t) => {
  const { d, raiz, lanzados, registro } = armar(t);
  const carpeta = realpathSync(join(raiz, 'Alfa'));
  assert.deepEqual(await d.ejecutar('Alfa', 'claude', {}, 'd1'), { status: 200, cuerpo: { resultado: 'hecho' } });
  assert.deepEqual(lanzados[0], { exe: 'C:\\L\\WindowsApps\\wt.exe', args: ['-d', carpeta, 'C:\\U\\claude.exe'] });
  assert.deepEqual((await d.ejecutar('Alfa', 'vscode', {}, 'd1')).cuerpo, { resultado: 'hecho' });
  assert.deepEqual(lanzados[1], { exe: 'C:\\L\\Code.exe', args: [carpeta] });
  assert.deepEqual(registro.map((r) => [r.tipo, r.detalle, r.resultado]), [['desarrollo', 'Alfa claude', 'hecho'], ['desarrollo', 'Alfa vscode', 'hecho']]);
  assert.ok(registro.every((r) => !JSON.stringify(r).includes(carpeta)), 'el registro no lleva rutas');
});

test('E1: sin VS Code instalado → «VS Code no encontrado» y no se lanza nada', async (t) => {
  const { d, lanzados } = armar(t, { programas: { wt: 'C:\\wt.exe', claude: 'C:\\claude.exe', vscode: null } });
  assert.deepEqual((await d.ejecutar('Alfa', 'vscode', {}, 'd1')).cuerpo, { resultado: 'fallo', detalle: 'VS Code no encontrado' });
  assert.equal(lanzados.length, 0);
});

test('SEC-14..16: id fuera de la lista, en pausa, unión, con ruta o acción desconocida → 404; cuerpo distinto de {} → 400', async (t) => {
  const { d, lanzados } = armar(t);
  for (const id of ['Gamma', 'Union', 'SinResumen', '..', '..\\Afuera', 'C:\\Windows', 'con espacio', 'alfa ']) {
    assert.equal((await d.ejecutar(id, 'claude', {}, 'd1')).status, 404, id);
  }
  assert.equal((await d.ejecutar('Alfa', 'cmd', {}, 'd1')).status, 404);
  assert.equal((await d.ejecutar('Alfa', 'servidor', {}, 'd1')).status, 404, 'sin servidor registrado');
  for (const c of [null, [], { args: ['x'] }, { carpeta: 'C:\\' }]) assert.equal((await d.ejecutar('Alfa', 'claude', c, 'd1')).status, 400);
  assert.equal(lanzados.length, 0);
});

test('límite: más de 10 por segundo por dispositivo → 429', async (t) => {
  const { d } = armar(t);
  for (let i = 0; i < 10; i++) assert.equal((await d.ejecutar('Alfa', 'vscode', {}, 'd1')).status, 200);
  assert.equal((await d.ejecutar('Alfa', 'vscode', {}, 'd1')).status, 429);
  assert.equal((await d.ejecutar('Alfa', 'vscode', {}, 'd2')).status, 200);
});

const SRV = { programa: EXE, argumentos: ['-e', 'x'], puerto: 5399 };

test('lista: servidor null sin registro (AC-020); «sin-confirmar» hasta la ventana; «apagado» confirmado', async (t) => {
  const x = armar(t, { servidores: { Beta: SRV } });
  let l = await x.d.lista();
  assert.equal(l.find((p) => p.id === 'Alfa').servidor, null);
  assert.deepEqual(l.find((p) => p.id === 'Beta').servidor, { estado: 'sin-confirmar', puerto: 5399 });
  assert.ok(l.every((p) => !('carpeta' in p)), 'la carpeta no sale al teléfono');
  await x.d.ejecutar('Beta', 'servidor', {}, 'd1'); await espera();
  l = await x.d.lista();
  assert.deepEqual(l.find((p) => p.id === 'Beta').servidor, { estado: 'apagado', puerto: 5399 });
});

test('T-07: sin confirmar → ventana de la PC con el comando completo; «Permitir» solo guarda la huella, no lanza', async (t) => {
  const x = armar(t, { servidores: { Beta: SRV }, ventana: 'manual' });
  assert.deepEqual((await x.d.ejecutar('Beta', 'servidor', {}, 'd1')).cuerpo, { resultado: 'confirmar-en-pc' });
  assert.deepEqual((await x.d.ejecutar('Beta', 'servidor', {}, 'd1')).cuerpo, { resultado: 'confirmar-en-pc' });
  assert.equal(x.ventanas.length, 1, 'una sola ventana por proyecto a la vez');
  assert.deepEqual(x.ventanas[0], { id: 'Beta', carpeta: realpathSync(join(x.raiz, 'Beta')), programa: EXE, argumentos: ['-e', 'x'], puerto: 5399 });
  x.resolverVentana('permitir'); await espera();
  assert.equal(x.huellas.size, 1);
  assert.equal(x.lanzados.length, 0);
});

test('T-07: «Cancelar» o vencida no guarda nada; el próximo toque vuelve a preguntar', async (t) => {
  const x = armar(t, { servidores: { Beta: SRV }, ventana: 'cancelar' });
  await x.d.ejecutar('Beta', 'servidor', {}, 'd1'); await espera();
  assert.equal(x.huellas.size, 0);
  await x.d.ejecutar('Beta', 'servidor', {}, 'd1'); await espera();
  assert.equal(x.ventanas.length, 2);
});

test('T-07: si el comando cambia después de confirmado, se vuelve a pedir confirmación', async (t) => {
  const servidores = { Beta: SRV };
  const x = armar(t, { servidores });
  await x.d.ejecutar('Beta', 'servidor', {}, 'd1'); await espera();
  servidores.Beta = { ...SRV, argumentos: ['-e', 'otra cosa'] };
  assert.deepEqual((await x.d.ejecutar('Beta', 'servidor', {}, 'd1')).cuerpo, { resultado: 'confirmar-en-pc' });
  assert.equal(x.ventanas.length, 2);
});

test('AC-021 / BR-008: con el puerto ya respondiendo no se lanza otro proceso; queda listo y con túnel', async (t) => {
  const x = armar(t, { servidores: { Beta: SRV } });
  await x.d.ejecutar('Beta', 'servidor', {}, 'd1'); await espera();
  x.puertoAbierto.add(5399);
  assert.deepEqual((await x.d.ejecutar('Beta', 'servidor', {}, 'd1')).cuerpo, { resultado: 'listo', puerto: 5399 });
  assert.equal(x.lanzados.length, 0);
  assert.deepEqual(x.tuneles, [5399]);
  assert.deepEqual((await x.d.lista()).find((p) => p.id === 'Beta').servidor, { estado: 'listo', puerto: 5399 });
});

test('AC-040 / B-1: si el servidor listo se apaga, la lista quita su túnel; si vuelve, se pone de nuevo', async (t) => {
  const x = armar(t, { servidores: { Beta: SRV } });
  await x.d.ejecutar('Beta', 'servidor', {}, 'd1'); await espera();
  x.puertoAbierto.add(5399);
  await x.d.lista();
  assert.deepEqual(x.tuneles, [5399]);
  x.puertoAbierto.delete(5399);
  assert.equal((await x.d.lista()).find((p) => p.id === 'Beta').servidor.estado, 'apagado');
  assert.deepEqual(x.quitados, [5399]);
  await x.d.lista();
  assert.deepEqual(x.quitados, [5399], 'se quita una sola vez');
  x.puertoAbierto.add(5399);
  await x.d.lista();
  assert.deepEqual(x.tuneles, [5399, 5399]);
});

test('sin huellaDe configurada ningún servidor queda confirmado (falla cerrada)', async (t) => {
  const { raiz } = raizDePrueba(t);
  const d = crearDesarrollos({
    raiz, servidores: () => ({ Beta: SRV }), confirmados: { tiene: () => true, agregar() {} }, programas: {},
    lanzar: async () => ({ ok: true }), lanzarServidor: async () => ({ ok: true }), puertoAbierto: async () => false,
    abrirVentana: () => ({ termino: Promise.resolve('cancelar') }), tunel: { asegurar() {}, quitar() {} }, registro: { anotar() {} }
  });
  assert.equal((await d.lista()).find((p) => p.id === 'Beta').servidor.estado, 'sin-confirmar');
});

test('servidor confirmado y apagado: se lanza en la carpeta, «arrancando», y pasa a «listo» al abrir el puerto', async (t) => {
  const x = armar(t, { servidores: { Beta: SRV } });
  await x.d.ejecutar('Beta', 'servidor', {}, 'd1'); await espera();
  assert.deepEqual((await x.d.ejecutar('Beta', 'servidor', {}, 'd1')).cuerpo, { resultado: 'arrancando', puerto: 5399 });
  assert.deepEqual(x.lanzados[0], { exe: EXE, args: ['-e', 'x'], cwd: realpathSync(join(x.raiz, 'Beta')), servidor: true });
  assert.equal((await x.d.lista()).find((p) => p.id === 'Beta').servidor.estado, 'arrancando');
  assert.deepEqual((await x.d.ejecutar('Beta', 'servidor', {}, 'd1')).cuerpo, { resultado: 'arrancando', puerto: 5399 }, 'un segundo toque no lanza otro');
  assert.equal(x.lanzados.length, 1);
  x.puertoAbierto.add(5399); await espera(30);
  assert.deepEqual((await x.d.lista()).find((p) => p.id === 'Beta').servidor, { estado: 'listo', puerto: 5399 });
  assert.deepEqual(x.tuneles, [5399]);
});

test('E2: el servidor no abre el puerto en 30 s, o su proceso termina antes → «fallo» («El servidor no arrancó»)', async (t) => {
  const x = armar(t, { servidores: { Beta: SRV, Alfa: { ...SRV, puerto: 5400 } } });
  for (const id of ['Beta', 'Alfa']) { await x.d.ejecutar(id, 'servidor', {}, 'd1'); await espera(); }
  await x.d.ejecutar('Beta', 'servidor', {}, 'd1');
  x.avanzar(31_000); await espera(30);
  assert.deepEqual((await x.d.lista()).find((p) => p.id === 'Beta').servidor, { estado: 'fallo', puerto: 5399, detalle: 'El servidor no arrancó' });
  await x.d.ejecutar('Alfa', 'servidor', {}, 'd1');
  x.salidas.at(-1)(1); await espera(30);
  assert.equal((await x.d.lista()).find((p) => p.id === 'Alfa').servidor.estado, 'fallo');
  // tras un fallo, un toque nuevo vuelve a intentar
  assert.equal((await x.d.ejecutar('Beta', 'servidor', {}, 'd1')).cuerpo.resultado, 'arrancando');
});
