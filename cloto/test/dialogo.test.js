// Ventana de la PC (T-03): los datos viajan por variables de entorno; la ventana solo muestra el código y se cierra desde Node.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { argumentosDialogo, abrirVentana } from '../src/emparejamiento/dialogo-pc.js';

const PS1 = fileURLToPath(new URL('../src/emparejamiento/dialogo-emparejar.ps1', import.meta.url));

test('powershell sin shell, script fijo del repo y datos solo por entorno', () => {
  const a = argumentosDialogo({ nombre: "moto'; Remove-Item C:\\ -Recurse #", codigo: '482913', series: ['ZE223DXZ46'], plazoS: 120 });
  assert.equal(a.comando, 'powershell.exe');
  assert.ok(a.argumentos.includes('-NoProfile'));
  assert.ok(a.argumentos.includes('-File'));
  assert.match(a.argumentos[a.argumentos.indexOf('-File') + 1], /dialogo-emparejar\.ps1$/);
  assert.ok(!a.argumentos.some((x) => x.includes('Remove-Item')), 'el nombre nunca entra en la línea de comando');
  assert.ok(!a.argumentos.some((x) => x.includes('482913')), 'el código tampoco');
  assert.equal(a.opciones.shell, false);
  assert.equal(a.opciones.env.MOIRAS_NOMBRE, "moto'; Remove-Item C:\\ -Recurse #");
  assert.equal(a.opciones.env.MOIRAS_CODIGO, '482913');
  assert.equal(a.opciones.env.MOIRAS_SERIES, 'ZE223DXZ46');
  assert.equal(a.opciones.env.MOIRAS_PLAZO, '120');
});

test('el script de la ventana: BOM UTF-8, muestra «Escribilo en el teléfono», un solo botón «Cancelar», sin «Permitir»', () => {
  const bytes = readFileSync(PS1);
  assert.deepEqual([...bytes.subarray(0, 3)], [0xef, 0xbb, 0xbf], 'PowerShell 5.1 necesita el BOM para leer acentos');
  const texto = bytes.toString('utf8');
  assert.match(texto, /Escribilo en el teléfono/);
  assert.match(texto, /'Cancelar'/);
  assert.doesNotMatch(texto, /Permitir|permitir|Rechazar/);
  assert.equal((texto.match(/New-Object System\.Windows\.Forms\.Button/g) ?? []).length, 1, 'un solo botón');
  assert.match(texto, /'vencido'/);
});

test('el script de la ventana: sintaxis válida para el intérprete de PowerShell', { skip: process.platform !== 'win32' }, () => {
  const cmd = `$e=$null;$t=$null;[void][System.Management.Automation.Language.Parser]::ParseFile($env:MOIRAS_PS1,[ref]$t,[ref]$e);if($e.Count){$e|%{$_.Message};exit 1}`;
  const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', cmd], { env: { ...process.env, MOIRAS_PS1: PS1 }, encoding: 'utf8', timeout: 20000 });
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

function falso() {
  const p = new EventEmitter(); p.stdout = new EventEmitter(); p.matado = 0;
  p.kill = () => { p.matado++; queueMicrotask(() => p.emit('exit', null)); return true; };
  return p;
}
const datos = { nombre: 'moto', codigo: '482913', series: [], plazoS: 120 };

test('abrirVentana: el script imprime «cancelar» → termino = cancelar', async () => {
  const p = falso();
  const v = abrirVentana(datos, { lanzar: () => p });
  p.stdout.emit('data', 'cancelar\r\n'); p.emit('exit', 0);
  assert.equal(await v.termino, 'cancelar');
});

test('abrirVentana: el script imprime «vencido» → termino = vencido', async () => {
  const p = falso();
  const v = abrirVentana(datos, { lanzar: () => p });
  p.stdout.emit('data', 'vencido\r\n'); p.emit('exit', 0);
  assert.equal(await v.termino, 'vencido');
});

test('abrirVentana: fallo al lanzar o salida rara → cancelar (nunca aprobar nada)', async () => {
  const a = falso(); const va = abrirVentana(datos, { lanzar: () => a });
  a.emit('error', new Error('ENOENT'));
  assert.equal(await va.termino, 'cancelar');
  const b = falso(); const vb = abrirVentana(datos, { lanzar: () => b });
  b.stdout.emit('data', 'permitir\n'); b.emit('exit', 0);
  assert.equal(await vb.termino, 'cancelar');
});

test('abrirVentana: cerrar() mata el proceso que lanzamos (por su handle) y es idempotente', async () => {
  const p = falso();
  const v = abrirVentana(datos, { lanzar: () => p });
  v.cerrar(); v.cerrar();
  assert.equal(p.matado, 1);
  assert.equal(await v.termino, 'cerrada');
});

test('ventana real: se abre, se cierra desde Node matando su PID y vence sola (solo con MOIRAS_PRUEBA_VENTANA=1; abre una ventana visible)', { skip: process.env.MOIRAS_PRUEBA_VENTANA !== '1' }, async () => {
  const v = abrirVentana({ nombre: 'prueba de ventana', codigo: '123456', series: [], plazoS: 120 });
  await new Promise((r) => setTimeout(r, 2500));
  v.cerrar();
  assert.equal(await v.termino, 'cerrada');
  const w = abrirVentana({ nombre: 'prueba de ventana', codigo: '123456', series: [], plazoS: 2 });
  assert.equal(await w.termino, 'vencido');
});
