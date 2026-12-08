// T-02, T-04, T-08: credenciales y verificación de pedidos firmados (SEC-05, SEC-09, SEC-17/18)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nuevaCredencial, crearVerificador, autenticarHooks } from '../src/auth/credenciales.js';
import { cabeceraAutorizacion } from '../src/auth/protocolo.js';

const K = 'q7Zx3pW9mN2vB8kL4hJ6tR1yU5oI0eA3sD7fG2cX9bQ';
const AHORA = 1_796_700_000_000;
const NONCE = '0123456789abcdef0123456789abcdef';
const dispositivos = [
  { id: 'd1', nombre: 'moto e22', credencial: K, revocado: false },
  { id: 'd2', nombre: 'viejo', credencial: 'b'.repeat(43), revocado: true },
  { id: 'd3', nombre: 'del protocolo anterior', tokenHash: 'a'.repeat(64), revocado: false }
];
const pedido = (o = {}) => ({ metodo: 'GET', ruta: '/api/v1/estado', ts: AHORA, nonce: NONCE, cuerpo: '', ...o });
function verif(tiempo = { t: AHORA }) {
  const v = crearVerificador({ ahora: () => tiempo.t });
  return { v, tiempo, ver: (o, cabecera, disp = 'd1', cred = K) => v.verificar({
    cabecera: cabecera ?? cabeceraAutorizacion(disp, cred, pedido(o)),
    metodo: (o ?? {}).metodo ?? 'GET', ruta: (o ?? {}).ruta ?? '/api/v1/estado', cuerpo: (o ?? {}).cuerpo ?? '', dispositivos
  }) };
}

test('nuevaCredencial: 256 bits en base64url, distinta cada vez', () => {
  const a = nuevaCredencial(); const b = nuevaCredencial();
  assert.match(a, /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(a, b);
});

test('SEC-05 pedido firmado válido → ok con el dispositivo y el nonce', () => {
  const { ver } = verif();
  const r = ver({});
  assert.equal(r.estado, 'ok');
  assert.equal(r.dispositivo.id, 'd1');
  assert.equal(r.nonce, NONCE);
});

test('SEC-05 firma hecha para otro método, otra ruta u otro cuerpo → inválido', () => {
  const { v } = verif();
  const cab = cabeceraAutorizacion('d1', K, pedido({ metodo: 'GET', ruta: '/api/v1/estado', cuerpo: '' }));
  const base = { cabecera: cab, metodo: 'GET', ruta: '/api/v1/estado', cuerpo: '', dispositivos };
  for (const cambio of [{ metodo: 'POST' }, { ruta: '/api/v1/otra' }, { ruta: '/api/v1/estado?x=1' }, { cuerpo: '{}' }]) {
    const w = crearVerificador({ ahora: () => AHORA });
    assert.equal(w.verificar({ ...base, ...cambio }).estado, 'invalido', JSON.stringify(cambio));
  }
  assert.equal(v.verificar(base).estado, 'ok', 'control: sin cambios sí pasa');
});

test('SEC-05 ventana de ±30 s: 30 000 ms pasa, 30 001 ms no (viejo y futuro)', () => {
  for (const [delta, esperado] of [[-30_000, 'ok'], [30_000, 'ok'], [-30_001, 'invalido'], [30_001, 'invalido'], [-3_600_000, 'invalido']]) {
    const { ver } = verif();
    assert.equal(ver({ ts: AHORA + delta }).estado, esperado, String(delta));
  }
});

test('SEC-05 nonce repetido dentro de 60 s → inválido; vuelve a servir pasados 60 s (ts nuevo)', () => {
  const { ver, tiempo } = verif();
  assert.equal(ver({}).estado, 'ok');
  assert.equal(ver({}).estado, 'invalido', 'repetido');
  tiempo.t = AHORA + 20_000;
  assert.equal(ver({ ts: tiempo.t }).estado, 'invalido', 'a los 20 s sigue en la caché');
  tiempo.t = AHORA + 61_000;
  assert.equal(ver({ ts: tiempo.t }).estado, 'ok', 'a los 61 s ya se olvidó');
});

test('SEC-05 la caché de nonces es por dispositivo', () => {
  const { v } = verif();
  const otro = [...dispositivos, { id: 'd4', nombre: 'otro', credencial: 'z'.repeat(43), revocado: false }];
  const a = v.verificar({ cabecera: cabeceraAutorizacion('d1', K, pedido()), metodo: 'GET', ruta: '/api/v1/estado', cuerpo: '', dispositivos: otro });
  const b = v.verificar({ cabecera: cabeceraAutorizacion('d4', 'z'.repeat(43), pedido()), metodo: 'GET', ruta: '/api/v1/estado', cuerpo: '', dispositivos: otro });
  assert.equal(a.estado, 'ok'); assert.equal(b.estado, 'ok');
});

test('SEC-05 un pedido con firma mala NO consume el nonce', () => {
  const { v } = verif();
  const mala = cabeceraAutorizacion('d1', 'x'.repeat(43), pedido());
  const base = { metodo: 'GET', ruta: '/api/v1/estado', cuerpo: '', dispositivos };
  assert.equal(v.verificar({ ...base, cabecera: mala }).estado, 'invalido');
  assert.equal(v.verificar({ ...base, cabecera: cabeceraAutorizacion('d1', K, pedido()) }).estado, 'ok');
});

test('SEC-05 dispositivo desconocido, ausente o con solo tokenHash → inválido', () => {
  const { ver } = verif();
  assert.equal(ver({}, undefined, 'nadie').estado, 'invalido');
  assert.equal(ver({}, undefined, 'd3', 'a'.repeat(43)).estado, 'invalido');
  assert.equal(ver({}, '').estado, 'invalido');
});

test('SEC-05 dispositivo revocado con pedido válido → revocado (el servidor lo contesta con 401 firmado)', () => {
  const { ver } = verif();
  const r = ver({}, undefined, 'd2', 'b'.repeat(43));
  assert.equal(r.estado, 'revocado');
  assert.equal(r.nonce, NONCE);
});

test('SEC-05 revocado con firma mala → inválido (no se firma nada)', () => {
  const { ver } = verif();
  assert.equal(ver({}, undefined, 'd2', 'q'.repeat(43)).estado, 'invalido');
});

test('SEC-05 formato: espacios de más, orden distinto, mayúsculas, Bearer, campos extra → inválido', () => {
  const { v } = verif();
  const ok = cabeceraAutorizacion('d1', K, pedido());
  const [, disp, ts, nonce, firma] = /^Moiras (disp=[^,]+), (ts=\d+), (nonce=[0-9a-f]+), (firma=[0-9a-f]+)$/.exec(ok);
  const malos = [
    ok.replace(', ', ',  '), ok.replace('Moiras ', 'Moiras  '), ok + ' ', ' ' + ok, ok.replace(/, /g, ','),
    `Moiras ${ts}, ${disp}, ${nonce}, ${firma}`, `Moiras ${disp}, ${nonce}, ${ts}, ${firma}`,
    'moiras' + ok.slice(6), ok.replace(firma, firma.toUpperCase()), ok.replace(nonce, nonce.toUpperCase()),
    ok + ', extra=1', `Bearer ${K}`, ok.replace('ts=', 'ts=+'), ok.replace(/ts=\d+/, 'ts=1.5e12')
  ];
  for (const cabecera of malos) {
    const w = crearVerificador({ ahora: () => AHORA });
    assert.equal(w.verificar({ cabecera, metodo: 'GET', ruta: '/api/v1/estado', cuerpo: '', dispositivos }).estado, 'invalido', cabecera);
  }
  assert.equal(v.verificar({ cabecera: ok, metodo: 'GET', ruta: '/api/v1/estado', cuerpo: '', dispositivos }).estado, 'ok');
});

test('SEC-17/18 autenticarHooks: solo el token de hooks; la credencial de un dispositivo no sirve', () => {
  const hk = 'h'.repeat(43);
  assert.equal(autenticarHooks(`Bearer ${hk}`, hk), true);
  assert.equal(autenticarHooks(`Bearer ${K}`, hk), false);
  assert.equal(autenticarHooks(undefined, hk), false);
  assert.equal(autenticarHooks(`Bearer ${hk}`, ''), false, 'sin token configurado nada entra');
  assert.equal(autenticarHooks(`Bearer ${hk}`, undefined), false);
});
