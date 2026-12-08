// FR-001 / BR-003 nueva: emparejamiento con código escrito en el teléfono (AC-001, AC-002; T-03: SEC-06..08)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearEmparejador } from '../src/emparejamiento/emparejamiento.js';
import { claveCodigo, pruebaConfirmacion, firmaConfirmacion } from '../src/auth/protocolo.js';

function armar({ serials = ['ZE223DXZ46'] } = {}) {
  let t = 1_000_000;
  const guardados = []; const ventanas = []; const cierres = [];
  let terminar;
  const em = crearEmparejador({
    ahora: () => t,
    dispositivosAdb: async () => serials,
    abrirVentana: (datos) => {
      ventanas.push(datos);
      const termino = new Promise((r) => { terminar = r; });
      return { termino, cerrar: () => { cierres.push(datos.codigo); terminar('cerrada-por-nodo'); } };
    },
    guardarDispositivo: (d) => guardados.push(d)
  });
  return {
    em, guardados, ventanas, cierres, avanzar: (ms) => { t += ms; },
    cerrarVentanaComoUsuario: (motivo = 'cancelar') => terminar(motivo),
    prueba: (p, codigo) => pruebaConfirmacion(claveCodigo(codigo ?? ventanas.at(-1).codigo, p.id), p.id)
  };
}
const tick = () => new Promise((r) => setImmediate(r));

test('pedir: devuelve solo id de 128 bits y vence a los 120 s; el código NO sale', async () => {
  const { em } = armar();
  const p = await em.pedir('moto e22');
  assert.deepEqual(Object.keys(p).sort(), ['id', 'vence']);
  assert.match(p.id, /^[0-9a-f]{32}$/);
  assert.equal(p.vence, 1_000_000 + 120_000);
});

test('SEC-08 la ventana de la PC recibe nombre, código de 6 dígitos, series adb y plazo', async () => {
  const { em, ventanas } = armar();
  await em.pedir('moto e22');
  assert.equal(ventanas.length, 1);
  assert.match(ventanas[0].codigo, /^\d{6}$/);
  assert.deepEqual({ ...ventanas[0], codigo: 'x' }, { nombre: 'moto e22', codigo: 'x', series: ['ZE223DXZ46'], plazoS: 120 });
});

test('AC-001 prueba correcta → 200 aprobado con credencial, firmado con kc; dispositivo guardado con la credencial; ventana cerrada', async () => {
  const { em, guardados, ventanas, cierres, prueba } = armar();
  const p = await em.pedir('moto e22');
  const codigo = ventanas[0].codigo;
  const r = em.confirmar(p.id, prueba(p));
  assert.equal(r.status, 200);
  const cuerpo = JSON.parse(r.cuerpo);
  assert.equal(cuerpo.estado, 'aprobado');
  assert.match(cuerpo.credencial, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(cuerpo.dispositivo, guardados[0].id);
  assert.equal(r.cuerpo, JSON.stringify({ estado: 'aprobado', dispositivo: cuerpo.dispositivo, credencial: cuerpo.credencial }), 'orden de claves del protocolo');
  assert.equal(r.firma, firmaConfirmacion(claveCodigo(codigo, p.id), p.id, 200, r.cuerpo));
  assert.equal(guardados.length, 1);
  assert.equal(guardados[0].credencial, cuerpo.credencial, 'Cloto guarda la credencial (es clave de firma)');
  assert.equal(guardados[0].tokenHash, undefined);
  assert.equal(guardados[0].nombre, 'moto e22');
  assert.equal(guardados[0].serie, 'ZE223DXZ46');
  assert.equal(guardados[0].revocado, false);
  assert.deepEqual(cierres, [codigo], 'la ventana se cierra sola al confirmarse');
});

test('SEC-06 confirmar dos veces el mismo emparejamiento → 409; no se crea un segundo dispositivo', async () => {
  const { em, guardados, prueba } = armar();
  const p = await em.pedir('moto e22');
  assert.equal(em.confirmar(p.id, prueba(p)).status, 200);
  assert.equal(em.confirmar(p.id, prueba(p)).status, 409);
  assert.equal(guardados.length, 1);
});

test('SEC-06 prueba mala → 403 con intentos restantes; tres errores cancelan (409) y cierran la ventana', async () => {
  const { em, guardados, cierres, prueba, ventanas } = armar();
  const p = await em.pedir('moto e22');
  const mala = '0'.repeat(64);
  let r = em.confirmar(p.id, mala);
  assert.deepEqual([r.status, JSON.parse(r.cuerpo), r.firma], [403, { estado: 'codigo-incorrecto', intentos: 2 }, undefined]);
  r = em.confirmar(p.id, mala);
  assert.deepEqual([r.status, JSON.parse(r.cuerpo)], [403, { estado: 'codigo-incorrecto', intentos: 1 }]);
  r = em.confirmar(p.id, mala);
  assert.deepEqual([r.status, JSON.parse(r.cuerpo), r.firma], [409, { estado: 'cancelado' }, undefined]);
  assert.deepEqual(cierres, [ventanas[0].codigo]);
  assert.equal(em.confirmar(p.id, prueba(p)).status, 409, 'ni la prueba correcta sirve ya');
  assert.equal(guardados.length, 0);
});

test('SEC-06 una prueba correcta después de 2 errores todavía vale', async () => {
  const { em, guardados, prueba } = armar();
  const p = await em.pedir('moto e22');
  em.confirmar(p.id, 'f'.repeat(64)); em.confirmar(p.id, 'f'.repeat(64));
  assert.equal(em.confirmar(p.id, prueba(p)).status, 200);
  assert.equal(guardados.length, 1);
});

test('SEC-06 pruebas con formato raro (mayúsculas, corta, vacía) cuentan como intento fallido', async () => {
  const { em, prueba } = armar();
  const p = await em.pedir('moto e22');
  const buena = prueba(p);
  assert.equal(em.confirmar(p.id, buena.toUpperCase()).status, 403);
  assert.equal(em.confirmar(p.id, buena.slice(0, 63)).status, 403);
  assert.equal(em.confirmar(p.id, '').status, 409, 'el tercer intento cancela');
});

test('AC-002 confirmar un emparejamiento vencido → 409 vencido, aunque la prueba sea buena', async () => {
  const { em, guardados, avanzar, prueba } = armar();
  const p = await em.pedir('moto e22');
  avanzar(120_001);
  const r = em.confirmar(p.id, prueba(p));
  assert.deepEqual([r.status, JSON.parse(r.cuerpo)], [409, { estado: 'vencido' }]);
  assert.equal(guardados.length, 0);
});

test('cancelar en la ventana de la PC → confirmar da 409 cancelado', async () => {
  const { em, guardados, cerrarVentanaComoUsuario, prueba } = armar();
  const p = await em.pedir('moto e22');
  cerrarVentanaComoUsuario('cancelar'); await tick();
  const r = em.confirmar(p.id, prueba(p));
  assert.deepEqual([r.status, JSON.parse(r.cuerpo)], [409, { estado: 'cancelado' }]);
  assert.equal(guardados.length, 0);
});

test('la ventana que se vence sola deja el emparejamiento vencido', async () => {
  const { em, cerrarVentanaComoUsuario, prueba } = armar();
  const p = await em.pedir('moto e22');
  cerrarVentanaComoUsuario('vencido'); await tick();
  assert.deepEqual(JSON.parse(em.confirmar(p.id, prueba(p)).cuerpo), { estado: 'vencido' });
});

test('SEC-07 id desconocido → null (el servidor responde 404)', () => {
  const { em } = armar();
  assert.equal(em.confirmar('f'.repeat(32), 'a'.repeat(64)), null);
});

test('SEC-07 un solo emparejamiento pendiente a la vez; uno cancelado libera el lugar', async () => {
  const { em, cerrarVentanaComoUsuario } = armar();
  await em.pedir('moto e22');
  await assert.rejects(em.pedir('otro'), { codigo: 'demasiados' });
  cerrarVentanaComoUsuario('cancelar'); await tick();
  await em.pedir('otro');
});

test('SEC-07 límite de 5 pedidos por minuto', async () => {
  const { em, cerrarVentanaComoUsuario } = armar();
  for (let i = 0; i < 5; i++) { await em.pedir('t' + i); cerrarVentanaComoUsuario('cancelar'); await tick(); }
  await assert.rejects(em.pedir('sexto'), { codigo: 'demasiados' });
});

test('nombre inválido: vacío, más de 40, control ASCII o Unicode Cc/Cf/Zl/Zp (B-5)', async () => {
  const { em } = armar();
  const malos = ['', ' ', 'x'.repeat(41), 'a\nb', 'a\u0007b', 'a\u0085b', 'a‮b', 'a​b', 'a⁦b', 'a b', 'a b', 'a﻿b', 42, undefined];
  for (const n of malos) await assert.rejects(em.pedir(n), { codigo: 'nombre-invalido' }, JSON.stringify(n));
});

test('nombres normales con acentos, emoji o espacios siguen valiendo', async () => {
  for (const n of ['moto e22', 'Teléfono de Señor', 'Pixel 🙂']) {
    const { em } = armar();
    await em.pedir(n);
  }
});

test('SEC-08 sin teléfono conectado por adb, la ventana recibe series vacías (la ventana avisa)', async () => {
  const { em, ventanas } = armar({ serials: [] });
  await em.pedir('moto e22');
  assert.deepEqual(ventanas[0].series, []);
});

test('el código se genera con 6 dígitos y se elige al azar (no es fijo)', async () => {
  const codigos = new Set();
  for (let i = 0; i < 12; i++) { const { em, ventanas } = armar(); await em.pedir('t'); codigos.add(ventanas[0].codigo); }
  assert.ok(codigos.size > 5);
  for (const c of codigos) assert.match(c, /^\d{6}$/);
});
