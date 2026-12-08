// Protocolo v1 (docs/architecture/protocolo-v1.md): los 6 vectores de prueba, tal cual.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  H, MAC, firmaPedido, cabeceraAutorizacion, firmaRespuesta, claveCodigo, pruebaConfirmacion, firmaConfirmacion, nuevoNonce
} from '../src/auth/protocolo.js';

const K = 'q7Zx3pW9mN2vB8kL4hJ6tR1yU5oI0eA3sD7fG2cX9bQ';
const NONCE = '0123456789abcdef0123456789abcdef';
const ID = 'a1b2c3d4e5f60718293a4b5c6d7e8f90';

test('vector 1: H("") es la huella SHA-256 de la cadena vacía', () => {
  assert.equal(H(''), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
});

test('vector 2: firma de pedido', () => {
  const esperado = '6dfa8b9ed6a55cba2e88b8b80adf8c06c68b49fc4aeed52f151f4348ba509c3c';
  assert.equal(MAC(K, 'POST\n/api/v1/estado\n1796700000000\n' + NONCE + '\n' + H('')), esperado);
  assert.equal(firmaPedido(K, { metodo: 'POST', ruta: '/api/v1/estado', ts: 1796700000000, nonce: NONCE, cuerpo: '' }), esperado);
});

test('vector 3: firma de respuesta', () => {
  assert.equal(firmaRespuesta(K, NONCE, 200, '{"pc":{"cpu":21}}'), '1b0682b689288503c36ff6993cf3da87e6844356476d0c946769636cf5a20a48');
});

test('vector 4: clave del código kc', () => {
  assert.equal(claveCodigo('482913', ID), '53263d7212eba40c8a6dab27c4deaad85e43c9b98ed61322be0a5ef45c27a9fe');
});

test('vector 5: prueba de confirmación (la clave kc entra como bytes hex)', () => {
  const kc = claveCodigo('482913', ID);
  assert.equal(pruebaConfirmacion(kc, ID), 'fa1eb6cdadcd47e3b0abb75ed63c74b6d12872d0b650bb49a5601ba5ae27e04d');
});

test('vector 6: firma de confirmación', () => {
  const kc = claveCodigo('482913', ID);
  const c = `{"estado":"aprobado","dispositivo":"d1","credencial":"${K}"}`;
  assert.equal(H(c), 'c04411bd117181e08d13448e905ae837efb9e12c522dca1acb2aa1cdc524b35f');
  assert.equal(firmaConfirmacion(kc, ID, 200, c), '83ab6e0f8616ee47dbfdca45a661b0bdb02ac49b50c52a1443aee0537b7a1812');
});

test('cabeceraAutorizacion arma el formato exacto del protocolo', () => {
  const h = cabeceraAutorizacion('d1', K, { metodo: 'POST', ruta: '/api/v1/estado', ts: 1796700000000, nonce: NONCE });
  assert.equal(h, 'Moiras disp=d1, ts=1796700000000, nonce=' + NONCE + ', firma=6dfa8b9ed6a55cba2e88b8b80adf8c06c68b49fc4aeed52f151f4348ba509c3c');
});

test('nuevoNonce: 32 hex, distinto cada vez', () => {
  assert.match(nuevoNonce(), /^[0-9a-f]{32}$/);
  assert.notEqual(nuevoNonce(), nuevoNonce());
});
