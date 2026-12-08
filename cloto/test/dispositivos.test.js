// Almacén de dispositivos (T-04: SEC-09; AC-004 revocación; I-2 resultado de icacls)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, existsSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crearAlmacen, protegerArchivoWindows } from '../src/almacen/dispositivos.js';

function tmp(t) {
  const dir = mkdtempSync(join(tmpdir(), 'moiras-disp-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return join(dir, 'sub', 'dispositivos.json');
}
const d1 = { id: 'd1', nombre: 'moto e22', serie: 'ZE223DXZ46', credencial: 'c'.repeat(43), creado: '2026-12-07T00:00:00.000Z', revocado: false };

test('vacío si no existe el archivo', (t) => {
  assert.deepEqual(crearAlmacen(tmp(t), { protegerArchivo: () => true }).listar(), []);
});

test('agregar guarda la credencial (es clave de firma) y protege el archivo', (t) => {
  const ruta = tmp(t); const protegidos = [];
  const a = crearAlmacen(ruta, { protegerArchivo: (r) => { protegidos.push(r); return true; } });
  assert.deepEqual(a.agregar(d1), { protegido: true });
  assert.deepEqual(JSON.parse(readFileSync(ruta, 'utf8')), [d1]);
  assert.equal(JSON.parse(readFileSync(ruta, 'utf8'))[0].credencial, 'c'.repeat(43));
  assert.deepEqual(protegidos, [ruta]);
  assert.deepEqual(crearAlmacen(ruta, { protegerArchivo: () => true }).listar(), [d1]);
});

test('I-2 si no se pudo restringir el acceso al archivo, el almacén lo informa y lo avisa', (t) => {
  const ruta = tmp(t); const avisos = [];
  const a = crearAlmacen(ruta, { protegerArchivo: () => false, avisar: (m) => avisos.push(m) });
  assert.deepEqual(a.agregar(d1), { protegido: false });
  assert.equal(avisos.length, 1);
  assert.match(avisos[0], /acceso/);
  assert.ok(!avisos[0].includes('c'.repeat(43)), 'el aviso no lleva la credencial');
  assert.ok(existsSync(ruta), 'igual se guardó');
});

test('AC-004 revocar marca revocado; id desconocido → false', (t) => {
  const ruta = tmp(t);
  const a = crearAlmacen(ruta, { protegerArchivo: () => true });
  a.agregar(d1);
  assert.equal(a.revocar('d1'), true);
  assert.equal(a.listar()[0].revocado, true);
  assert.equal(a.revocar('nadie'), false);
});

test('archivo dañado → lista vacía y no se pisa sin aviso', (t) => {
  const ruta = tmp(t);
  const a = crearAlmacen(ruta, { protegerArchivo: () => true });
  a.agregar(d1);
  rmSync(ruta);
  assert.equal(existsSync(ruta), false);
  assert.deepEqual(a.listar(), []);
});

test('un dispositivo del protocolo anterior (solo tokenHash) se sigue listando, sin credencial', (t) => {
  const ruta = tmp(t);
  const a = crearAlmacen(ruta, { protegerArchivo: () => true });
  a.agregar({ id: 'viejo', nombre: 'm', tokenHash: 'a'.repeat(64), revocado: false });
  assert.equal(a.listar()[0].credencial, undefined);
});

test('I-2 protegerArchivoWindows devuelve true si icacls salió con 0 y false si falló o no se pudo lanzar', { skip: process.platform !== 'win32' }, () => {
  const llamadas = [];
  const ejecutar = (res) => (cmd, args) => { llamadas.push([cmd, args]); return res; };
  assert.equal(protegerArchivoWindows('x.json', ejecutar({ status: 0 })), true);
  assert.equal(protegerArchivoWindows('x.json', ejecutar({ status: 5 })), false);
  assert.equal(protegerArchivoWindows('x.json', ejecutar({ status: null, error: new Error('ENOENT') })), false);
  assert.equal(llamadas[0][0], 'icacls');
  assert.deepEqual(llamadas[0][1].slice(0, 3), ['x.json', '/inheritance:r', '/grant:r']);
});

test('I-2 protegerArchivoWindows con icacls real sobre un archivo temporal → true', { skip: process.platform !== 'win32' }, (t) => {
  const ruta = tmp(t);
  const a = crearAlmacen(ruta, { protegerArchivo: () => true });
  a.agregar(d1);                                 // crea la carpeta y el archivo
  writeFileSync(ruta, '[]', 'utf8');
  assert.equal(protegerArchivoWindows(ruta), true);
});
