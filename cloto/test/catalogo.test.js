// Catálogo de acciones (BR-001, T-06, acciones-v1 §1): validación pura y carga desde %LOCALAPPDATA%.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, existsSync, utimesSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { validarCatalogo, crearCatalogo, CATALOGO_INICIAL, atajosPanel } from '../src/acciones/catalogo.js';

const EXE = process.execPath;   // un .exe que existe de verdad (node.exe)
const base = (x) => ({ id: 'a', etiqueta: 'A', icono: 'i-play', tipo: 'tecla', tecla: 'media.play', ...x });

test('el catálogo inicial es válido y trae los 6 botones elegidos por el Señor, en orden', () => {
  const r = validarCatalogo(CATALOGO_INICIAL);
  assert.deepEqual(r.avisos, []);
  assert.deepEqual(r.acciones.map((a) => a.id), ['media.play', 'media.siguiente', 'vol.menos', 'vol.mas', 'mic', 'web']);
  assert.deepEqual(r.acciones.map((a) => a.tipo), ['tecla', 'tecla', 'tecla', 'tecla', 'audio', 'url']);
});

test('una acción válida de cada tipo pasa sin cambios (lo legítimo no se toca)', () => {
  const entradas = [
    base({ id: 'media.play', tecla: 'media.play' }),
    base({ id: 'vol.silencio', tecla: 'vol.silencio', riesgo: 'alto' }),
    { id: 'mic', etiqueta: 'Silenciar mic', icono: 'i-mic', tipo: 'audio', audio: 'mic.alternar' },
    { id: 'web', etiqueta: 'Navegador', icono: 'i-web', tipo: 'url', url: 'https://www.google.com/search?q=las-moiras&x=1#y' },
    { id: 'node', etiqueta: 'Node ñandú', icono: 'i-app', tipo: 'programa', programa: EXE, argumentos: ['--version', 'C:/Users/x/a b.txt'] }
  ];
  const r = validarCatalogo({ version: 1, acciones: entradas });
  assert.deepEqual(r.avisos, []);
  assert.equal(r.acciones.length, 5);
  assert.equal(r.acciones[3].url, entradas[3].url);
  assert.deepEqual(r.acciones[4].argumentos, entradas[4].argumentos);
  assert.equal(r.acciones[4].programa, EXE);
  assert.equal(r.acciones[0].riesgo, 'normal');   // por omisión
  assert.equal(r.acciones[1].riesgo, 'alto');
});

test('ids inválidos o repetidos invalidan solo esa acción', () => {
  const malos = ['', 'A', '-x', '../x', 'a;b', 'a b', 'a&&b', 'a|b', 'a`b', 'a$(b)', 'ñ', 'a'.repeat(41), 5, null];
  for (const id of malos) {
    const r = validarCatalogo({ version: 1, acciones: [base({ id }), base({ id: 'ok' })] });
    assert.deepEqual(r.acciones.map((a) => a.id), ['ok'], `id ${JSON.stringify(id)}`);
    assert.equal(r.avisos.length, 1);
  }
  const r = validarCatalogo({ version: 1, acciones: [base({ id: 'x' }), base({ id: 'x' })] });
  assert.deepEqual(r.acciones.map((a) => a.id), ['x']);
  assert.equal(r.avisos.length, 1);
});

test('campos desconocidos, de otro tipo o con valores fuera de lista invalidan la acción', () => {
  const casos = [
    base({ cmd: 'calc' }),
    base({ url: 'https://x.com' }),                          // campo de otro tipo
    base({ tecla: 'F4' }),
    base({ riesgo: 'bajo' }),
    base({ tipo: 'shell' }),
    base({ etiqueta: '' }), base({ etiqueta: 'x'.repeat(25) }), base({ etiqueta: 'a\u202Eb' }), base({ etiqueta: 'a\nb' }),
    base({ icono: 'play' }), base({ icono: 'i-<x>' }),
    { id: 'm', etiqueta: 'M', icono: 'i-mic', tipo: 'audio', audio: 'mic.subir' }
  ];
  for (const c of casos) assert.equal(validarCatalogo({ version: 1, acciones: [c] }).acciones.length, 0, JSON.stringify(c));
});

test('url: solo http/https sin espacios, comillas, ^, %00 ni controles, ≤ 300', () => {
  const u = (url) => validarCatalogo({ version: 1, acciones: [{ id: 'w', etiqueta: 'W', icono: 'i-web', tipo: 'url', url }] }).acciones.length;
  assert.equal(u('http://127.0.0.1:5320/'), 1);
  for (const mala of ['file:///C:/Windows/System32/calc.exe', 'javascript:alert(1)', 'ms-settings:', 'https://a b.com', 'https://a.com/"x',
    "https://a.com/'x", 'https://a.com/^x', 'https://a.com/%00', 'https://a.com/\u0007', 'https://' + 'a'.repeat(300), 'C:\\x.exe', '\\\\srv\\x']) {
    assert.equal(u(mala), 0, mala);
  }
});

test('programa: .exe absoluto existente; nada de .bat/.cmd/.ps1, UNC, .. ni argumentos peligrosos', () => {
  const p = (programa, argumentos = []) => validarCatalogo({ version: 1, acciones: [{ id: 'p', etiqueta: 'P', icono: 'i-app', tipo: 'programa', programa, argumentos }] }).acciones.length;
  assert.equal(p(EXE), 1);
  for (const malo of ['node.exe', 'C:\\no\\existe.exe', 'C:\\x\\script.bat', 'C:\\x\\script.cmd', 'C:\\x\\s.ps1', '\\\\srv\\share\\x.exe', 'C:\\Windows\\..\\x.exe', 5]) {
    assert.equal(p(malo), 0, String(malo));
  }
  assert.equal(p(EXE, ['a"b']), 0);
  assert.equal(p(EXE, ['a\nb']), 0);
  assert.equal(p(EXE, ['x'.repeat(201)]), 0);
  assert.equal(p(EXE, Array(11).fill('x')), 0);
  assert.equal(p(EXE, 'texto'), 0);
});

test('logo (panel-v1 §5): ruta absoluta existente a .exe/.ico/.png en un programa; otra cosa invalida la acción', () => {
  const con = (logo, tipo = 'programa') => validarCatalogo({ version: 1, acciones: [
    tipo === 'programa' ? { id: 'p', etiqueta: 'P', icono: 'i-app', tipo, programa: EXE, argumentos: [], logo } : { ...base(), logo }
  ] }).acciones;
  const ok = con(EXE);
  assert.equal(ok.length, 1); assert.equal(ok[0].logo, EXE);
  assert.equal(validarCatalogo({ version: 1, acciones: [{ id: 'p', etiqueta: 'P', icono: 'i-app', tipo: 'programa', programa: EXE }] }).acciones[0].logo, undefined);
  for (const malo of ['logo.png', 'C:\\no\\existe.ico', 'C:\\x\\a.svg', '\\\\srv\\share\\a.ico', 'C:\\Windows\\..\\a.exe', 5, '']) {
    assert.equal(con(malo).length, 0, String(malo));
  }
  assert.equal(con(EXE, 'tecla').length, 0, 'logo solo en acciones programa');
});

test('forma general: versión, lista y tope de 40', () => {
  assert.equal(validarCatalogo(null).acciones, null);
  assert.equal(validarCatalogo({ version: 2, acciones: [] }).acciones, null);
  assert.equal(validarCatalogo({ version: 1 }).acciones, null);
  const muchas = Array.from({ length: 45 }, (_, i) => base({ id: 'a' + i }));
  const r = validarCatalogo({ version: 1, acciones: muchas });
  assert.equal(r.acciones.length, 40);
  assert.ok(r.avisos.some((a) => /40/.test(a)));
});

test('carga: crea el archivo inicial protegido, relee al cambiar y conserva el último válido', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'moiras-cat-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const ruta = join(dir, 'acciones.json');
  const protegidos = []; const avisos = [];
  const cat = crearCatalogo({ ruta, atajos: [], proteger: (r) => { protegidos.push(r); return true; }, avisar: (m) => avisos.push(m) });

  assert.deepEqual(cat.lista().map((a) => a.id), ['media.play', 'media.siguiente', 'vol.menos', 'vol.mas', 'mic', 'web']);
  assert.ok(existsSync(ruta));
  assert.deepEqual(protegidos, [ruta]);
  assert.deepEqual(JSON.parse(readFileSync(ruta, 'utf8')), { ...CATALOGO_INICIAL, migraciones: ['panel-1', 'panel-2'] });

  writeFileSync(ruta, JSON.stringify({ version: 1, acciones: [base({ id: 'solo' })] }));
  utimesSync(ruta, new Date(), new Date(Date.now() + 5000));
  assert.deepEqual(cat.lista().map((a) => a.id), ['solo']);

  writeFileSync(ruta, '{ roto');
  utimesSync(ruta, new Date(), new Date(Date.now() + 10000));
  assert.deepEqual(cat.lista().map((a) => a.id), ['solo']);    // sigue el último válido
  assert.ok(avisos.some((m) => /inválido/.test(m)));
});

test('carga: sin catálogo válido nunca, la botonera queda vacía', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'moiras-cat-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const ruta = join(dir, 'acciones.json');
  writeFileSync(ruta, '{ roto');
  const cat = crearCatalogo({ ruta, atajos: [], proteger: () => true, avisar: () => {} });
  assert.deepEqual(cat.lista(), []);
});

// Panel (panel-v1 §1, D-007)
const NODE_ATAJO = { id: 'nodo', etiqueta: 'Node', icono: 'i-code', tipo: 'programa', programa: EXE, argumentos: [], grupo: 'panel' };

test('grupo: botonera por omisión, panel aceptado, otro valor invalida la acción', () => {
  const r = validarCatalogo({ version: 1, acciones: [base({ id: 'a' }), base({ id: 'b', grupo: 'panel' }), base({ id: 'c', grupo: 'escritorio' })] });
  assert.deepEqual(r.acciones.map((a) => [a.id, a.grupo]), [['a', 'botonera'], ['b', 'panel']]);
  assert.equal(r.avisos.length, 1);
});

test('migraciones: clave de primer nivel admitida (lista de textos); otra forma invalida el catálogo', () => {
  assert.equal(validarCatalogo({ version: 1, acciones: [], migraciones: ['panel-1'] }).acciones.length, 0);
  assert.equal(validarCatalogo({ version: 1, acciones: [], migraciones: 'panel-1' }).acciones, null);
  assert.equal(validarCatalogo({ version: 1, acciones: [], otra: 1 }).acciones, null);
});

const WT = join(process.env.LOCALAPPDATA ?? '', 'Microsoft', 'WindowsApps', 'wt.exe');
test('alias de aplicación de WindowsApps (wt.exe) aceptado como programa; un alias inexistente no', { skip: !process.env.LOCALAPPDATA }, () => {
  const p = (programa) => validarCatalogo({ version: 1, acciones: [{ ...NODE_ATAJO, programa, argumentos: ['-d', 'P:\\Desarrollos'] }] }).acciones.length;
  assert.equal(p(WT), 1);
  assert.equal(p(join(process.env.LOCALAPPDATA, 'Microsoft', 'WindowsApps', 'no-existe-moiras.exe')), 0);
  assert.equal(p(process.env.LOCALAPPDATA + '\\Microsoft\\WindowsApps\\..\\WindowsApps\\wt.exe'), 0);   // sin join: join resolvería el «..»
});

test('atajosPanel: solo los programas instalados, con las rutas y argumentos de D-007', () => {
  const env = { LOCALAPPDATA: 'C:\\L', USERPROFILE: 'C:\\U', SystemRoot: 'C:\\W', ProgramFiles: 'C:\\PF' };
  const todos = atajosPanel(env, () => true);
  assert.deepEqual(todos.map((a) => a.id), ['vscode', 'claude', 'powershell', 'obsidian', 'ollama', 'chrome']);
  assert.ok(todos.every((a) => a.grupo === 'panel' && a.tipo === 'programa'));
  const claude = todos.find((a) => a.id === 'claude');
  assert.equal(claude.programa, 'C:\\L\\Microsoft\\WindowsApps\\wt.exe');
  assert.deepEqual(claude.argumentos, ['-d', 'P:\\Desarrollos', 'C:\\U\\.local\\bin\\claude.exe']);
  assert.deepEqual(todos.find((a) => a.id === 'powershell').argumentos, ['-d', 'P:\\Desarrollos', 'C:\\W\\System32\\WindowsPowerShell\\v1.0\\powershell.exe']);
  assert.equal(todos.find((a) => a.id === 'ollama').programa, 'C:\\L\\Programs\\Ollama\\ollama app.exe');
  // panel-v1 §5: ollama app.exe no trae icono embebido; su logo es app.ico de la misma carpeta
  assert.equal(todos.find((a) => a.id === 'ollama').logo, 'C:\\L\\Programs\\Ollama\\app.ico');
  assert.ok(todos.filter((a) => a.id !== 'ollama').every((a) => !('logo' in a)));
  // sin Obsidian ni claude.exe instalados: esos no aparecen
  const algunos = atajosPanel(env, (r) => !/Obsidian|claude\.exe|app\.ico/.test(r));
  assert.deepEqual(algunos.map((a) => a.id), ['vscode', 'powershell', 'ollama', 'chrome']);
  assert.ok(!('logo' in algunos.find((a) => a.id === 'ollama')), 'sin app.ico no hay logo explícito');
});

test('migración panel-1: un catálogo viejo recibe los atajos una sola vez; lo que el Señor borre no vuelve', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'moiras-cat-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const ruta = join(dir, 'acciones.json');
  writeFileSync(ruta, JSON.stringify(CATALOGO_INICIAL));   // catálogo del paso 7, sin migraciones
  const cat = crearCatalogo({ ruta, atajos: [NODE_ATAJO], proteger: () => true, avisar: () => {} });
  assert.deepEqual(cat.lista().map((a) => a.id), ['media.play', 'media.siguiente', 'vol.menos', 'vol.mas', 'mic', 'web', 'nodo']);
  const guardado = JSON.parse(readFileSync(ruta, 'utf8'));
  assert.deepEqual(guardado.migraciones, ['panel-1', 'panel-2']);
  assert.equal(guardado.acciones.length, 7);

  // el Señor borra el atajo a mano: no se vuelve a agregar
  writeFileSync(ruta, JSON.stringify({ ...guardado, acciones: guardado.acciones.slice(0, 6) }));
  utimesSync(ruta, new Date(), new Date(Date.now() + 5000));
  const cat2 = crearCatalogo({ ruta, atajos: [NODE_ATAJO], proteger: () => true, avisar: () => {} });
  assert.equal(cat2.lista().length, 6);
  assert.equal(JSON.parse(readFileSync(ruta, 'utf8')).acciones.length, 6);
});

test('migración panel-2: el atajo inicial sin logo recibe el suyo una vez, solo si el programa sigue siendo el mismo', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'moiras-cat-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const ruta = join(dir, 'acciones.json');
  const otro = { ...NODE_ATAJO, id: 'otro', programa: EXE };
  const atajos = [{ ...NODE_ATAJO, logo: EXE }, { ...otro, programa: 'C:\\otra\\cosa.exe', logo: EXE }];
  writeFileSync(ruta, JSON.stringify({ ...CATALOGO_INICIAL, acciones: [...CATALOGO_INICIAL.acciones, NODE_ATAJO, otro], migraciones: ['panel-1'] }));
  const cat = crearCatalogo({ ruta, atajos, proteger: () => true, avisar: () => {} });
  const l = cat.lista();
  assert.equal(l.find((a) => a.id === 'nodo').logo, EXE);
  assert.equal(l.find((a) => a.id === 'otro').logo, undefined, 'el Señor cambió el programa: no se toca');
  const guardado = JSON.parse(readFileSync(ruta, 'utf8'));
  assert.deepEqual(guardado.migraciones, ['panel-1', 'panel-2']);

  // el Señor quita el logo a mano: no vuelve
  writeFileSync(ruta, JSON.stringify({ ...guardado, acciones: guardado.acciones.map(({ logo, ...a }) => a) }));
  utimesSync(ruta, new Date(), new Date(Date.now() + 5000));
  const cat2 = crearCatalogo({ ruta, atajos, proteger: () => true, avisar: () => {} });
  assert.equal(cat2.lista().find((a) => a.id === 'nodo').logo, undefined);
});

test('migración: un catálogo inválido no se toca', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'moiras-cat-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const ruta = join(dir, 'acciones.json');
  writeFileSync(ruta, '{ roto');
  crearCatalogo({ ruta, atajos: [NODE_ATAJO], proteger: () => true, avisar: () => {} }).lista();
  assert.equal(readFileSync(ruta, 'utf8'), '{ roto');
});
