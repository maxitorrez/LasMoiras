// Paso 9 (2026-12-14): el vigilante pierde la causa de cada caída de Cloto porque Start-Process
// trunca cloto.err.log en cada arranque. caidas.ps1 guarda el error y el código de salida antes de relanzar.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, existsSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), '..', 'caidas.ps1');

function ps(codigo) {
  return execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `[Console]::OutputEncoding = [Text.Encoding]::UTF8; . '${SCRIPT}'; ${codigo}`],
    { encoding: 'utf8', windowsHide: true, timeout: 30_000 }).trim();
}
function carpeta() { return mkdtempSync(join(tmpdir(), 'moiras-caidas-')); }

test('Add-HistorialError: copia el error al historial con encabezado y acumula entre caídas', () => {
  const d = carpeta();
  try {
    const err = join(d, 'cloto.err.log'); const h = join(d, 'cloto.err.historial.log');
    writeFileSync(err, 'Error: primera caída\n');
    ps(`Add-HistorialError -ErrLog '${err}' -Historial '${h}' -Encabezado 'pid 10, código 1'`);
    writeFileSync(err, 'RangeError: segunda caída\n');
    ps(`Add-HistorialError -ErrLog '${err}' -Historial '${h}' -Encabezado 'pid 11, código 3221225725'`);
    const t = readFileSync(h, 'utf8');
    assert.match(t, /=== \d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2} pid 10, código 1 ===/);
    assert.match(t, /Error: primera caída/);
    assert.match(t, /pid 11, código 3221225725/);
    assert.ok(t.indexOf('primera') < t.indexOf('segunda'), 'en orden de llegada');
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test('Add-HistorialError: sin error escrito (archivo vacío o ausente) anota solo el encabezado', () => {
  const d = carpeta();
  try {
    const err = join(d, 'cloto.err.log'); const h = join(d, 'cloto.err.historial.log');
    ps(`Add-HistorialError -ErrLog '${err}' -Historial '${h}' -Encabezado 'pid 12, código 0'`);
    writeFileSync(err, '');
    ps(`Add-HistorialError -ErrLog '${err}' -Historial '${h}' -Encabezado 'pid 13, código 1'`);
    const t = readFileSync(h, 'utf8');
    assert.match(t, /pid 12, código 0 ===\r?\n\(sin salida de error\)/);
    assert.match(t, /pid 13, código 1 ===\r?\n\(sin salida de error\)/);
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test('Add-HistorialError: al pasar el tope rota a .1 y el historial nuevo arranca con la última caída', () => {
  const d = carpeta();
  try {
    const err = join(d, 'cloto.err.log'); const h = join(d, 'cloto.err.historial.log');
    writeFileSync(h, 'x'.repeat(2048));
    writeFileSync(err, 'Error: nueva\n');
    ps(`Add-HistorialError -ErrLog '${err}' -Historial '${h}' -Encabezado 'pid 14, código 1' -TopeBytes 1024`);
    assert.ok(existsSync(h + '.1'), 'rotado');
    assert.equal(statSync(h + '.1').size, 2048);
    const t = readFileSync(h, 'utf8');
    assert.match(t, /Error: nueva/);
    assert.doesNotMatch(t, /xxxx/);
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test('Get-FinProceso: código de salida en decimal y hexadecimal (las caídas nativas se leen en hex)', () => {
  assert.equal(ps('Get-FinProceso $null'), 'sin proceso previo');
  const fin = ps("$p = Start-Process powershell.exe -ArgumentList '-NoProfile','-Command','exit 3' -PassThru -WindowStyle Hidden; $null = $p.Handle; $p.WaitForExit(); Get-FinProceso $p");
  assert.equal(fin, 'pid ' + fin.split(' ')[1].replace(',', '') + ', código 3 (0x00000003)');
  const vivo = ps("$p = Start-Process powershell.exe -ArgumentList '-NoProfile','-Command','Start-Sleep 20' -PassThru -WindowStyle Hidden; $null = $p.Handle; $r = Get-FinProceso $p; $p.Kill(); $r");
  assert.match(vivo, /^pid \d+, sigue vivo$/);
});
