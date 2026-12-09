// Piezas reales del 8b (desarrollos-v1 §3): lanzar un servidor, sondear su puerto, ventana VEN-002 y túneles por puerto.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { mkdtempSync, rmSync, readFileSync, existsSync, writeFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { puertoAbierto, lanzarServidor, argumentosVentanaServidor, argumentosVentanaAccion, crearTuneles } from '../src/desarrollos/pc.js';
const PS1_ACCION = fileURLToPath(new URL('../src/acciones/dialogo-accion.ps1', import.meta.url));

const PS1 = fileURLToPath(new URL('../src/desarrollos/dialogo-servidor.ps1', import.meta.url));

test('puertoAbierto: true con algo escuchando en 127.0.0.1, false con el puerto libre', async (t) => {
  const s = createServer(); await new Promise((r) => s.listen(0, '127.0.0.1', r)); t.after(() => s.close());
  const p = s.address().port;
  assert.equal(await puertoAbierto(p), true);
  const libre = createServer(); await new Promise((r) => libre.listen(0, '127.0.0.1', r)); const q = libre.address().port; await new Promise((r) => libre.close(r));
  assert.equal(await puertoAbierto(q, 300), false);
});

test('lanzarServidor: proceso real en su carpeta, salida al registro (truncado al lanzar) y aviso al salir', { timeout: 20000 }, async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'moiras-lanza-')); t.after(() => rmSync(dir, { recursive: true, force: true }));
  const log = join(dir, 'logs', 'X.log');
  const r = await lanzarServidor(process.execPath, ['-e', 'console.log(process.cwd()); process.exit(3)'], { cwd: dir, log });
  assert.equal(r.ok, true);
  const codigo = await new Promise((res) => r.alSalir(res));
  assert.equal(codigo, 3);
  assert.ok(readFileSync(log, 'utf8').includes(dir.split('\\').at(-1)));
  writeFileSync(log, 'x'.repeat(1000));
  const r2 = await lanzarServidor(process.execPath, ['-e', ''], { cwd: dir, log });
  await new Promise((res) => r2.alSalir(res));
  assert.ok(statSync(log).size < 1000, 'cada lanzamiento empieza el registro de cero');
});

test('lanzarServidor: programa inexistente → ok false con motivo, sin tirar error', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'moiras-lanza-')); t.after(() => rmSync(dir, { recursive: true, force: true }));
  const r = await lanzarServidor(join(dir, 'no-existe.exe'), [], { cwd: dir, log: join(dir, 'a.log') });
  assert.equal(r.ok, false);
  assert.ok(r.motivo);
});

test('VEN-002: powershell sin shell, script fijo y datos solo por entorno (el comando nunca entra a la línea de comando)', () => {
  const malo = "x'; Remove-Item C:\\ -Recurse #";
  const a = argumentosVentanaServidor({ id: 'Beta', carpeta: 'P:\\Desarrollos\\Beta', programa: 'C:\\n\\node.exe', argumentos: ['server.js', malo], puerto: 5399, plazoS: 120 });
  assert.equal(a.comando, 'powershell.exe');
  assert.equal(a.opciones.shell, false);
  assert.match(a.argumentos[a.argumentos.indexOf('-File') + 1], /dialogo-servidor\.ps1$/);
  assert.ok(!a.argumentos.some((x) => x.includes('Remove-Item') || x.includes('Beta')));
  assert.equal(a.opciones.env.MOIRAS_PROYECTO, 'Beta');
  assert.equal(a.opciones.env.MOIRAS_CARPETA, 'P:\\Desarrollos\\Beta');
  assert.equal(a.opciones.env.MOIRAS_PUERTO, '5399');
  assert.deepEqual(JSON.parse(a.opciones.env.MOIRAS_COMANDO), ['C:\\n\\node.exe', 'server.js', malo]);
});

test('VEN-003 (M-1): ventana de atajos con script fijo y datos solo por entorno; programa o url', () => {
  const malo = "x'; Remove-Item C:\\ -Recurse #";
  const a = argumentosVentanaAccion({ etiqueta: 'VS Code', tipo: 'programa', programa: 'C:\\c\\Code.exe', argumentos: [malo], url: null, logo: 'C:\\c\\Code.exe', plazoS: 120 });
  assert.equal(a.comando, 'powershell.exe');
  assert.equal(a.opciones.shell, false);
  assert.match(a.argumentos[a.argumentos.indexOf('-File') + 1], /dialogo-accion\.ps1$/);
  assert.ok(!a.argumentos.some((x) => x.includes('Remove-Item') || x.includes('Code')));
  assert.equal(a.opciones.env.MOIRAS_ETIQUETA, 'VS Code');
  assert.equal(a.opciones.env.MOIRAS_TIPO, 'programa');
  assert.equal(a.opciones.env.MOIRAS_LOGO, 'C:\\c\\Code.exe');
  assert.deepEqual(JSON.parse(a.opciones.env.MOIRAS_COMANDO), ['C:\\c\\Code.exe', malo]);
  const u = argumentosVentanaAccion({ etiqueta: 'Web', tipo: 'url', programa: null, argumentos: [], url: 'https://a.com/x', logo: null });
  assert.deepEqual(JSON.parse(u.opciones.env.MOIRAS_COMANDO), ['https://a.com/x']);
  assert.equal(u.opciones.env.MOIRAS_LOGO, '');
});

test('VEN-003 script: BOM, Cancelar por omisión, no ejecuta nada; parsea en PowerShell', { skip: process.platform !== 'win32', timeout: 30000 }, () => {
  const bytes = readFileSync(PS1_ACCION);
  assert.deepEqual([...bytes.subarray(0, 3)], [0xef, 0xbb, 0xbf]);
  const s = bytes.toString('utf8');
  assert.match(s, /AcceptButton = \$cancelar/); assert.match(s, /CancelButton = \$cancelar/);
  assert.match(s, /UseMnemonic = \$false/);
  assert.ok(!/Invoke-Expression|iex |Start-Process/.test(s), 'la ventana no ejecuta nada');
  const p = spawnSync('powershell.exe', ['-NoProfile', '-Command', `$e=$null; [void][System.Management.Automation.Language.Parser]::ParseFile('${PS1_ACCION}', [ref]$null, [ref]$e); $e.Count`], { encoding: 'utf8' });
  assert.equal(p.stdout.trim(), '0', p.stderr);
});

test('VEN-002 script: BOM, «Permitir» y «Cancelar», Cancelar por omisión (Enter y Esc), imprime permitir/cancelar/vencido; parsea en PowerShell', { skip: process.platform !== 'win32', timeout: 30000 }, () => {
  const bytes = readFileSync(PS1);
  assert.deepEqual([...bytes.subarray(0, 3)], [0xef, 0xbb, 0xbf]);
  const s = bytes.toString('utf8');
  assert.match(s, /'Permitir'/); assert.match(s, /'Cancelar'/);
  assert.match(s, /AcceptButton = \$cancelar/); assert.match(s, /CancelButton = \$cancelar/);
  assert.match(s, /'permitir'/); assert.match(s, /'vencido'/);
  assert.match(s, /UseMnemonic = \$false/);
  assert.ok(!/Invoke-Expression|iex |Start-Process/.test(s), 'la ventana no ejecuta nada');
  const p = spawnSync('powershell.exe', ['-NoProfile', '-Command', `$e=$null; [void][System.Management.Automation.Language.Parser]::ParseFile('${PS1}', [ref]$null, [ref]$e); $e.Count`], { encoding: 'utf8' });
  assert.equal(p.stdout.trim(), '0', p.stderr);
});

test('crearTuneles: un vigía por puerto, una sola vez; cerrar quita todos', () => {
  const creados = []; const cerrados = [];
  const tun = crearTuneles({ crearVigia: (puerto) => { creados.push(puerto); return { iniciar() {}, cerrar() { cerrados.push(puerto); } }; } });
  tun.asegurar(5399); tun.asegurar(5399); tun.asegurar(5400);
  assert.deepEqual(creados, [5399, 5400]);
  tun.cerrar();
  assert.deepEqual(cerrados, [5399, 5400]);
});

test('crearTuneles.quitar (B-1): cierra el vigía de ese puerto y permite volver a ponerlo', () => {
  const creados = []; const cerrados = [];
  const tun = crearTuneles({ crearVigia: (puerto) => { creados.push(puerto); return { iniciar() {}, cerrar() { cerrados.push(puerto); } }; } });
  tun.asegurar(5399); tun.asegurar(5400);
  tun.quitar(5399); tun.quitar(5399); tun.quitar(6000);
  assert.deepEqual(cerrados, [5399]);
  tun.asegurar(5399);
  assert.deepEqual(creados, [5399, 5400, 5399]);
  tun.cerrar();
  assert.deepEqual(cerrados, [5399, 5400, 5399]);
});
