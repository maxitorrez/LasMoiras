// Integridad (integridad-v1 §2-3, M-1): clave cifrada con DPAPI, huellas HMAC y archivos de huellas v2.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { crearClave, huella, crearHuellas, cifrarDpapi, descifrarDpapi } from '../src/integridad/integridad.js';

const carpeta = (t) => { const d = mkdtempSync(join(tmpdir(), 'moiras-int-')); t.after(() => rmSync(d, { recursive: true, force: true })); return d; };
// Cifrado falso reversible: invierte los bytes (lo real es DPAPI)
const falso = { cifrar: (b) => Buffer.from(b).reverse(), descifrar: (b) => Buffer.from(b).reverse() };

test('clave: se crea una vez (32 bytes), se guarda cifrada y protegida, y se vuelve a leer igual', (t) => {
  const d = carpeta(t); const ruta = join(d, 'clave-integridad.bin'); const protegidos = [];
  const k1 = crearClave({ ruta, ...falso, proteger: (r) => protegidos.push(r) });
  assert.equal(k1.length, 32);
  assert.ok(existsSync(ruta));
  assert.notDeepEqual(readFileSync(ruta), k1, 'en disco no queda la clave en claro');
  assert.deepEqual(protegidos, [ruta]);
  const k2 = crearClave({ ruta, ...falso, proteger: () => {} });
  assert.deepEqual(k2, k1);
});

test('clave: si no se puede descifrar, se crea una nueva y se avisa (nunca se sigue sin clave)', (t) => {
  const d = carpeta(t); const ruta = join(d, 'clave-integridad.bin');
  const k1 = crearClave({ ruta, ...falso, proteger: () => {} });
  const avisos = [];
  const k2 = crearClave({ ruta, cifrar: falso.cifrar, descifrar: () => { throw new Error('otro usuario'); }, proteger: () => {}, avisar: (m) => avisos.push(m) });
  assert.equal(k2.length, 32);
  assert.notDeepEqual(k2, k1);
  assert.ok(avisos.some((m) => /nueva/.test(m)));
  writeFileSync(ruta, 'corto');
  assert.equal(crearClave({ ruta, ...falso, proteger: () => {}, avisar: () => {} }).length, 32);
});

test('huella: HMAC con clave; otra clave u otro contenido cambian la huella; no es el SHA-256 sin clave', () => {
  const k = Buffer.alloc(32, 7); const k2 = Buffer.alloc(32, 8);
  const partes = ['servidor', 'Portfolio', 'P:\\Desarrollos\\Portfolio', 'C:\\node.exe', ['x.js'], 5400];
  const h = huella(k, partes);
  assert.match(h, /^[0-9a-f]{64}$/);
  assert.equal(huella(k, partes), h);
  assert.notEqual(huella(k2, partes), h);
  assert.notEqual(huella(k, [...partes.slice(0, 5), 5401]), h);
  assert.notEqual(h, createHash('sha256').update(JSON.stringify(partes)).digest('hex'));
});

test('huellas v2: agregar persiste con ACL; un archivo v1 (SHA-256 sin clave) se descarta entero', (t) => {
  const d = carpeta(t); const ruta = join(d, 'servidores-confirmados.json'); const protegidos = [];
  const hv1 = 'a'.repeat(64);
  writeFileSync(ruta, JSON.stringify({ version: 1, huellas: [hv1] }));
  const h = crearHuellas({ ruta, proteger: (r) => protegidos.push(r) });
  assert.equal(h.tiene(hv1), false);
  const nueva = 'b'.repeat(64);
  h.agregar(nueva);
  assert.deepEqual(JSON.parse(readFileSync(ruta, 'utf8')), { version: 2, huellas: [nueva] });
  assert.deepEqual(protegidos, [ruta]);
  assert.equal(crearHuellas({ ruta, proteger: () => {} }).tiene(nueva), true);
  assert.throws(() => h.agregar('no-hex'));
});

test('huellas: el archivo se relee si cambia en disco (una huella borrada a mano deja de valer)', (t) => {
  const d = carpeta(t); const ruta = join(d, 'acciones-confirmadas.json');
  const h = crearHuellas({ ruta, proteger: () => {} });
  h.agregar('c'.repeat(64));
  writeFileSync(ruta, JSON.stringify({ version: 2, huellas: [] }) + ' ');
  assert.equal(h.tiene('c'.repeat(64)), false);
});

test('DPAPI real: cifrar y descifrar vuelven al original; el cifrado no contiene el texto', { skip: process.platform !== 'win32', timeout: 30000 }, () => {
  const dato = Buffer.from('clave-de-prueba-moiras-0123456789');
  const c = cifrarDpapi(dato);
  assert.ok(c.length > dato.length);
  assert.equal(c.includes(dato), false);
  assert.deepEqual(descifrarDpapi(c), dato);
});
