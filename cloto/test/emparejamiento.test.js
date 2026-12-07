// FR-001: emparejamiento (AC-001, AC-002; T-03: SEC-06..08)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearEmparejador } from '../src/emparejamiento/emparejamiento.js';
import { hashCredencial } from '../src/auth/credenciales.js';

function armar({ respuesta = 'permitir', serials = ['ZE223DXZ46'] } = {}) {
  let t = 1_000_000;
  const guardados = []; const ventanas = [];
  let resolverVentana;
  const em = crearEmparejador({
    ahora: () => t,
    dispositivosAdb: async () => serials,
    confirmar: (datos) => { ventanas.push(datos); return new Promise((r) => { resolverVentana = r; }); },
    guardarDispositivo: (d) => guardados.push(d)
  });
  return { em, guardados, ventanas, avanzar: (ms) => { t += ms; }, responder: (x = respuesta) => resolverVentana(x) };
}
const tick = () => new Promise((r) => setImmediate(r));

test('pedir: id de 128 bits, código de 6 dígitos y vence a los 120 s', async () => {
  const { em } = armar();
  const p = await em.pedir('moto e22');
  assert.match(p.id, /^[0-9a-f]{32}$/);
  assert.match(p.codigo, /^\d{6}$/);
  assert.equal(p.vence, 1_000_000 + 120_000);
});

test('SEC-08 la ventana de la PC recibe nombre, código y las series adb conectadas', async () => {
  const { em, ventanas } = armar();
  const p = await em.pedir('moto e22');
  assert.deepEqual(ventanas, [{ nombre: 'moto e22', codigo: p.codigo, series: ['ZE223DXZ46'], plazoS: 120 }]);
});

test('AC-001 permitir → la credencial se entrega una sola vez; en la PC solo queda el hash', async () => {
  const { em, guardados, responder } = armar();
  const p = await em.pedir('moto e22');
  assert.deepEqual(em.consultar(p.id), { estado: 'pendiente' });
  responder('permitir'); await tick();
  const r = em.consultar(p.id);
  assert.equal(r.estado, 'aprobado');
  assert.match(r.credencial, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(guardados.length, 1);
  assert.equal(guardados[0].tokenHash, hashCredencial(r.credencial));
  assert.equal(guardados[0].nombre, 'moto e22');
  assert.equal(guardados[0].serie, 'ZE223DXZ46');
  assert.equal(guardados[0].revocado, false);
  assert.ok(!JSON.stringify(guardados[0]).includes(r.credencial), 'el registro guardado no lleva la credencial');
  assert.deepEqual(em.consultar(p.id), { estado: 'aprobado' }, 'segunda consulta: sin credencial');
});

test('rechazar → rechazado, sin credencial ni dispositivo guardado', async () => {
  const { em, guardados, responder } = armar();
  const p = await em.pedir('moto e22');
  responder('rechazar'); await tick();
  assert.deepEqual(em.consultar(p.id), { estado: 'rechazado' });
  assert.equal(guardados.length, 0);
});

test('AC-002 sin respuesta en 120 s → vencido; un «permitir» tardío no entrega nada', async () => {
  const { em, guardados, avanzar, responder } = armar();
  const p = await em.pedir('moto e22');
  avanzar(120_001);
  assert.deepEqual(em.consultar(p.id), { estado: 'vencido' });
  responder('permitir'); await tick();
  assert.deepEqual(em.consultar(p.id), { estado: 'vencido' });
  assert.equal(guardados.length, 0);
});

test('SEC-07 un solo emparejamiento pendiente a la vez', async () => {
  const { em } = armar();
  await em.pedir('moto e22');
  await assert.rejects(em.pedir('otro'), { codigo: 'demasiados' });
});

test('SEC-07 límite de 5 pedidos por minuto', async () => {
  const { em, responder } = armar();
  for (let i = 0; i < 5; i++) { await em.pedir('t' + i); responder('rechazar'); await tick(); }
  await assert.rejects(em.pedir('sexto'), { codigo: 'demasiados' });
});

test('nombre inválido: vacío, más de 40 o con caracteres de control', async () => {
  const { em } = armar();
  for (const n of ['', ' ', 'x'.repeat(41), 'a\nb', 'a\u0007b', 42, undefined]) {
    await assert.rejects(em.pedir(n), { codigo: 'nombre-invalido' }, String(n));
  }
});

test('SEC-08 sin teléfono conectado por adb, la ventana recibe series vacías (la ventana avisa)', async () => {
  const { em, ventanas } = armar({ serials: [] });
  await em.pedir('moto e22');
  assert.deepEqual(ventanas[0].series, []);
});

test('consultar un id desconocido → null', () => {
  const { em } = armar();
  assert.equal(em.consultar('f'.repeat(32)), null);
});
