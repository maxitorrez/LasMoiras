// Panel (FR-010, AC-025/026; panel-v1 §2-3): qué atajos se ven y en qué orden, guardado en la PC.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { crearPanel } from '../src/acciones/panel.js';

const atajo = (id) => ({ id, etiqueta: id, icono: 'i-code', tipo: 'programa', riesgo: 'normal', grupo: 'panel', programa: 'C:\\x.exe', argumentos: [] });
const boton = (id) => ({ id, etiqueta: id, icono: 'i-play', tipo: 'tecla', riesgo: 'normal', grupo: 'botonera', tecla: 'media.play' });

function armar(t, catalogoInicial = [boton('media.play'), atajo('vscode'), atajo('claude'), atajo('ollama'), atajo('chrome')]) {
  const dir = mkdtempSync(join(tmpdir(), 'moiras-panel-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const ruta = join(dir, 'panel.json');
  let catalogo = catalogoInicial;
  const protegidos = []; const registro = [];
  const nuevo = () => crearPanel({ ruta, catalogo: () => catalogo, proteger: (r) => { protegidos.push(r); return true }, registro: { anotar: (x) => registro.push(x) } });
  return { ruta, nuevo, protegidos, registro, cambiarCatalogo: (c) => { catalogo = c; } };
}

test('sin archivo: se ven todos los atajos del panel en el orden del catálogo (nunca los de la botonera)', (t) => {
  const { nuevo, ruta } = armar(t);
  assert.deepEqual(nuevo().visibles(), ['vscode', 'claude', 'ollama', 'chrome']);
  assert.equal(existsSync(ruta), false);
});

test('AC-025: guardar quita y ordena; sobrevive a crear el panel de nuevo (reinicio de Cloto)', (t) => {
  const { nuevo, ruta, protegidos, registro } = armar(t);
  const r = nuevo().guardar({ visibles: ['chrome', 'vscode', 'claude'] });
  assert.deepEqual(r, { status: 200, cuerpo: { resultado: 'guardado', visibles: ['chrome', 'vscode', 'claude'] } });
  assert.deepEqual(JSON.parse(readFileSync(ruta, 'utf8')), { version: 1, visibles: ['chrome', 'vscode', 'claude'] });
  assert.deepEqual(protegidos, [ruta]);
  assert.deepEqual(nuevo().visibles(), ['chrome', 'vscode', 'claude']);
  assert.deepEqual(registro.at(-1), { tipo: 'panel', detalle: '3 visibles', resultado: 'guardado' });
});

test('lista vacía vale: panel vacío', (t) => {
  const { nuevo } = armar(t);
  const p = nuevo();
  assert.equal(p.guardar({ visibles: [] }).status, 200);
  assert.deepEqual(p.visibles(), []);
});

test('AC-026: cualquier id inválido rechaza el pedido entero y el panel no cambia', (t) => {
  const { nuevo, registro } = armar(t);
  const p = nuevo();
  p.guardar({ visibles: ['claude'] });
  const malos = [
    { visibles: ['claude', 'no-existe'] },
    { visibles: ['media.play'] },                       // de la botonera
    { visibles: ['claude', 'claude'] },                 // repetido
    { visibles: ['C:\\Windows\\System32\\calc.exe'] },  // una ruta
    { visibles: ['../vscode'] },
    { visibles: [5] },
    { visibles: 'claude' },
    { visibles: ['claude'], programa: 'C:\\x.exe' },    // campo extra
    {}, null, [], 'x',
    { visibles: Array.from({ length: 41 }, (_, i) => 'a' + i) }
  ];
  for (const c of malos) {
    const r = p.guardar(c);
    assert.equal(r.status, 400, JSON.stringify(c));
    assert.equal(r.cuerpo.error, 'panel-invalido');
  }
  assert.deepEqual(p.visibles(), ['claude']);
  assert.ok(registro.filter((x) => x.resultado === 'rechazado').length >= malos.length);
});

test('ids que el Señor borró del catálogo se descartan al leer', (t) => {
  const { nuevo, cambiarCatalogo } = armar(t);
  const p = nuevo();
  p.guardar({ visibles: ['ollama', 'claude'] });
  cambiarCatalogo([atajo('vscode'), atajo('claude')]);
  assert.deepEqual(p.visibles(), ['claude']);
});

test('archivo roto o con otra forma: se vuelve al panel por omisión', (t) => {
  const { nuevo, ruta } = armar(t);
  writeFileSync(ruta, '{ roto');
  assert.deepEqual(nuevo().visibles(), ['vscode', 'claude', 'ollama', 'chrome']);
  writeFileSync(ruta, JSON.stringify({ version: 2, visibles: ['claude'] }));
  assert.deepEqual(nuevo().visibles(), ['vscode', 'claude', 'ollama', 'chrome']);
});
