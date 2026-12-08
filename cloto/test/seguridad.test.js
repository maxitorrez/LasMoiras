// T-01: Host estricto y Origin (SEC-01, SEC-02, I-1)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hostValido, origenValido } from '../src/http/seguridad.js';

test('SEC-01 Host: acepta solo 127.0.0.1 y localhost en el puerto de Cloto', () => {
  assert.equal(hostValido('127.0.0.1:5330', 5330), true);
  assert.equal(hostValido('localhost:5330', 5330), true);
  assert.equal(hostValido('LOCALHOST:5330', 5330), true);
  assert.equal(hostValido('evil.example', 5330), false);
  assert.equal(hostValido('evil.example:5330', 5330), false);
  assert.equal(hostValido('127.0.0.1:80', 5330), false);
  assert.equal(hostValido('127.0.0.1', 5330), false);
  assert.equal(hostValido('127.0.0.1.evil.example:5330', 5330), false);
  assert.equal(hostValido('', 5330), false);
  assert.equal(hostValido(undefined, 5330), false);
});

test('SEC-02 / I-1 Origin: solo se acepta la ausencia del encabezado; cualquier Origin presente se rechaza', () => {
  assert.equal(origenValido(undefined), true);
  assert.equal(origenValido('https://appassets.androidplatform.net'), false, 'la interfaz no llama a Cloto');
  assert.equal(origenValido('http://evil.example'), false);
  assert.equal(origenValido('null'), false);
  assert.equal(origenValido(''), false);
  assert.equal(origenValido('https://appassets.androidplatform.net.evil.example'), false);
  assert.equal(origenValido('http://127.0.0.1:5330'), false);
});
