// T-02, T-04, T-08: credenciales (SEC-05, SEC-09, SEC-17/18)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nuevaCredencial, hashCredencial, autenticarDispositivo, autenticarHooks } from '../src/auth/credenciales.js';

const cred = 'a'.repeat(43);
const dispositivos = [
  { id: 'd1', nombre: 'moto e22', tokenHash: hashCredencial(cred), revocado: false },
  { id: 'd2', nombre: 'viejo', tokenHash: hashCredencial('b'.repeat(43)), revocado: true }
];

test('nuevaCredencial: 256 bits en base64url, distinta cada vez', () => {
  const a = nuevaCredencial(); const b = nuevaCredencial();
  assert.match(a, /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(a, b);
});

test('SEC-09 hashCredencial: SHA-256 hex, nunca devuelve la credencial', () => {
  const h = hashCredencial(cred);
  assert.match(h, /^[0-9a-f]{64}$/);
  assert.ok(!h.includes(cred));
});

test('SEC-05 autenticarDispositivo: Bearer válido devuelve el dispositivo', () => {
  assert.equal(autenticarDispositivo(`Bearer ${cred}`, dispositivos)?.id, 'd1');
});

test('SEC-05 autenticarDispositivo: ausente, vacío, malo, revocado, otro esquema o largo distinto → null', () => {
  for (const h of [undefined, '', 'Bearer ', `Bearer ${'c'.repeat(43)}`, `Bearer ${'b'.repeat(43)}`, `Basic ${cred}`, `Bearer ${cred}x`, `bearer${cred}`]) {
    assert.equal(autenticarDispositivo(h, dispositivos), null, String(h));
  }
});

test('SEC-17/18 autenticarHooks: solo el token de hooks; la credencial de un dispositivo no sirve', () => {
  const hk = 'h'.repeat(43);
  assert.equal(autenticarHooks(`Bearer ${hk}`, hk), true);
  assert.equal(autenticarHooks(`Bearer ${cred}`, hk), false);
  assert.equal(autenticarHooks(undefined, hk), false);
  assert.equal(autenticarHooks(`Bearer ${hk}`, ''), false, 'sin token configurado nada entra');
  assert.equal(autenticarHooks(`Bearer ${hk}`, undefined), false);
});
