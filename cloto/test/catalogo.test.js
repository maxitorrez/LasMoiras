// Catálogo de acciones (BR-001, T-06, acciones-v1 §1): validación pura y carga desde %LOCALAPPDATA%.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, existsSync, utimesSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { validarCatalogo, crearCatalogo, CATALOGO_INICIAL } from '../src/acciones/catalogo.js';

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
  const cat = crearCatalogo({ ruta, proteger: (r) => { protegidos.push(r); return true; }, avisar: (m) => avisos.push(m) });

  assert.deepEqual(cat.lista().map((a) => a.id), ['media.play', 'media.siguiente', 'vol.menos', 'vol.mas', 'mic', 'web']);
  assert.ok(existsSync(ruta));
  assert.deepEqual(protegidos, [ruta]);
  assert.deepEqual(JSON.parse(readFileSync(ruta, 'utf8')), CATALOGO_INICIAL);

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
  const cat = crearCatalogo({ ruta, proteger: () => true, avisar: () => {} });
  assert.deepEqual(cat.lista(), []);
});
