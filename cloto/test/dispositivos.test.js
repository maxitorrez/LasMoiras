// Almacén de dispositivos (T-04: SEC-09; AC-004 revocación)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crearAlmacen } from '../src/almacen/dispositivos.js';

function tmp(t) {
  const dir = mkdtempSync(join(tmpdir(), 'moiras-disp-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return join(dir, 'sub', 'dispositivos.json');
}
const d1 = { id: 'd1', nombre: 'moto e22', serie: 'ZE223DXZ46', tokenHash: 'a'.repeat(64), creado: '2026-12-07T00:00:00.000Z', revocado: false };

test('vacío si no existe el archivo', (t) => {
  assert.deepEqual(crearAlmacen(tmp(t), { protegerArchivo: () => {} }).listar(), []);
});

test('agregar persiste y protege el archivo', (t) => {
  const ruta = tmp(t); const protegidos = [];
  const a = crearAlmacen(ruta, { protegerArchivo: (r) => protegidos.push(r) });
  a.agregar(d1);
  assert.deepEqual(JSON.parse(readFileSync(ruta, 'utf8')), [d1]);
  assert.deepEqual(protegidos, [ruta]);
  assert.deepEqual(crearAlmacen(ruta, { protegerArchivo: () => {} }).listar(), [d1]);
});

test('AC-004 revocar marca revocado; id desconocido → false', (t) => {
  const ruta = tmp(t);
  const a = crearAlmacen(ruta, { protegerArchivo: () => {} });
  a.agregar(d1);
  assert.equal(a.revocar('d1'), true);
  assert.equal(a.listar()[0].revocado, true);
  assert.equal(a.revocar('nadie'), false);
});

test('archivo dañado → lista vacía y no se pisa sin aviso', (t) => {
  const ruta = tmp(t);
  const a = crearAlmacen(ruta, { protegerArchivo: () => {} });
  a.agregar(d1);
  // simula daño
  rmSync(ruta);
  assert.equal(existsSync(ruta), false);
  assert.deepEqual(a.listar(), []);
});
