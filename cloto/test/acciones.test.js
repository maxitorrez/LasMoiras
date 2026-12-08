// Ejecutor de acciones (FR-007, T-06, AC-016/017, SEC-11..13; acciones-v1 §2-3, §6). Lanzador y ayudante falsos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearAcciones } from '../src/acciones/acciones.js';
import { validarCatalogo, CATALOGO_INICIAL } from '../src/acciones/catalogo.js';

const EXE = process.execPath;
const EXPLORER = 'C:\\Windows\\explorer.exe';

function armar({ acciones, lanzarFalla = null, ayudanteResp, micSilenciado = false } = {}) {
  let t = 1_000_000;
  const lanzados = []; const ordenes = []; const registro = [];
  const cat = acciones ?? validarCatalogo({
    version: 1,
    acciones: [
      ...CATALOGO_INICIAL.acciones,
      { id: 'node', etiqueta: 'Node', icono: 'i-app', tipo: 'programa', programa: EXE, argumentos: ['--version'] },
      { id: 'silencio', etiqueta: 'Silencio', icono: 'i-vol', tipo: 'tecla', tecla: 'vol.silencio', riesgo: 'alto' }
    ]
  }).acciones;
  let silenciado = micSilenciado;
  const a = crearAcciones({
    catalogo: () => cat,
    lanzar: async (exe, args) => { lanzados.push({ exe, args }); return lanzarFalla ? { ok: false, motivo: lanzarFalla } : { ok: true }; },
    ayudante: {
      orden: async (o) => {
        ordenes.push(o);
        if (ayudanteResp !== undefined) return ayudanteResp;
        if (o === 'mic alternar') { silenciado = !silenciado; return { ok: true, silenciado }; }
        return { ok: true };
      },
      micSilenciado: () => silenciado
    },
    registro: { anotar: (x) => registro.push(x) },
    ahora: () => t,
    explorer: EXPLORER
  });
  return { a, lanzados, ordenes, registro, avanzar: (ms) => { t += ms; } };
}

test('lista para /estado: campos públicos en orden; el mic lleva «activo»; nunca programa, url ni argumentos', () => {
  const { a } = armar({ micSilenciado: true });
  const l = a.lista();
  assert.deepEqual(l.map((x) => x.id), ['media.play', 'media.siguiente', 'vol.menos', 'vol.mas', 'mic', 'web', 'node', 'silencio']);
  assert.deepEqual(l[0], { id: 'media.play', etiqueta: 'Play/pausa', icono: 'i-play', tipo: 'tecla', riesgo: 'normal', grupo: 'botonera' });
  assert.equal(l[4].activo, true);
  for (const x of l) for (const k of ['programa', 'argumentos', 'url', 'tecla', 'audio']) assert.ok(!(k in x), k);
});

test('mic sin estado legible: «activo» ausente', () => {
  const { a } = armar({ micSilenciado: null });
  assert.ok(!('activo' in a.lista()[4]));
});

test('tecla: manda al ayudante el código virtual fijo de la tabla', async () => {
  const { a, ordenes, registro } = armar();
  for (const [id, vk] of [['media.play', 179], ['media.siguiente', 176], ['vol.menos', 174], ['vol.mas', 175]]) {
    const r = await a.ejecutar(id, {}, 'd1');
    assert.deepEqual(r, { status: 200, cuerpo: { resultado: 'hecho', detalle: 'hecho' } });
    assert.equal(ordenes.at(-1), `tecla ${vk}`);
  }
  assert.deepEqual(registro[0], { tipo: 'accion', dispositivo: 'd1', detalle: 'media.play tecla', resultado: 'hecho' });
});

test('AC-016: mic alterna y devuelve el estado nuevo', async () => {
  const { a, ordenes } = armar({ micSilenciado: false });
  assert.deepEqual((await a.ejecutar('mic', {}, 'd1')).cuerpo, { resultado: 'hecho', detalle: 'silenciado' });
  assert.equal(ordenes.at(-1), 'mic alternar');
  assert.equal(a.lista()[4].activo, true);
  assert.deepEqual((await a.ejecutar('mic', {}, 'd1')).cuerpo, { resultado: 'hecho', detalle: 'activo' });
});

test('url: explorer.exe con la url del catálogo como único argumento', async () => {
  const { a, lanzados } = armar();
  const r = await a.ejecutar('web', {}, 'd1');
  assert.equal(r.cuerpo.resultado, 'hecho');
  assert.deepEqual(lanzados, [{ exe: EXPLORER, args: ['https://www.google.com'] }]);
});

test('programa: ejecutable y argumentos del catálogo, tal cual', async () => {
  const { a, lanzados } = armar();
  await a.ejecutar('node', {}, 'd1');
  assert.deepEqual(lanzados, [{ exe: EXE, args: ['--version'] }]);
});

test('fallos: lanzador o ayudante → 200 «fallo» con motivo, registrado', async () => {
  const x = armar({ lanzarFalla: 'ENOENT' });
  assert.deepEqual((await x.a.ejecutar('web', {}, 'd1')).cuerpo, { resultado: 'fallo', detalle: 'ENOENT' });
  assert.equal(x.registro.at(-1).resultado, 'fallo');
  const y = armar({ ayudanteResp: null });
  assert.deepEqual((await y.a.ejecutar('media.play', {}, 'd1')).cuerpo, { resultado: 'fallo', detalle: 'la PC no respondió' });
  const z = armar({ ayudanteResp: { ok: false, error: 'sin micrófono' } });
  assert.deepEqual((await z.a.ejecutar('mic', {}, 'd1')).cuerpo, { resultado: 'fallo', detalle: 'sin micrófono' });
});

test('los códigos fijos del ayudante se traducen a un motivo legible', async () => {
  const x = armar({ ayudanteResp: { ok: false, error: 'sin-microfono' } });
  assert.deepEqual((await x.a.ejecutar('mic', {}, 'd1')).cuerpo, { resultado: 'fallo', detalle: 'no hay micrófono en la PC' });
  const y = armar({ ayudanteResp: { ok: false, error: 'fallo-pc' } });
  assert.deepEqual((await y.a.ejecutar('media.play', {}, 'd1')).cuerpo, { resultado: 'fallo', detalle: 'no se pudo en la PC' });
});

test('AC-017 / SEC-11: id inexistente o malformado → 404, registrado, nada se ejecuta', async () => {
  const { a, lanzados, ordenes, registro } = armar();
  const malos = ['no-existe', '../web', 'web;calc', 'web&&calc', 'web|calc', 'web`calc`', 'web$(calc)', 'web calc', 'wéb', 'w'.repeat(41), '', 'WEB', 'web%20x', '__proto__', 'constructor', 'toString'];
  for (const id of malos) {
    const r = await a.ejecutar(id, {}, 'd1');
    assert.equal(r.status, 404, id);
    assert.equal(r.cuerpo.error, 'accion-desconocida');
  }
  assert.equal(lanzados.length + ordenes.length, 0);
  assert.equal(registro.filter((x) => x.resultado === 'desconocida').length, malos.length);
  // el id malformado no se copia crudo al registro
  assert.ok(registro.every((x) => !x.detalle.includes('`') && !x.detalle.includes('$(') && x.detalle.length <= 60));
});

test('SEC-12: cuerpo con campos extra o de otra forma → 400 sin ejecutar', async () => {
  const { a, lanzados, ordenes } = armar();
  for (const c of [{ args: ['--x'] }, { cmd: 'calc' }, { programa: 'C:\\x.exe' }, { url: 'file:///c:/' }, [], null, 'x', 5, { confirmacion: 5 }]) {
    assert.equal((await a.ejecutar('node', c, 'd1')).status, 400, JSON.stringify(c));
  }
  assert.equal(lanzados.length + ordenes.length, 0);
  assert.equal((await a.ejecutar('node', {}, 'd1')).status, 200);
  assert.deepEqual(lanzados[0].args, ['--version']);
});

test('riesgo alto: doble toque con token de un solo uso de 5 s', async () => {
  const { a, ordenes, avanzar, registro } = armar();
  const r1 = await a.ejecutar('silencio', {}, 'd1');
  assert.equal(r1.cuerpo.resultado, 'requiere-confirmacion');
  assert.match(r1.cuerpo.confirmacion, /^[A-Za-z0-9_-]{22}$/);
  assert.equal(r1.cuerpo.vence, 1_000_000 + 5000);
  assert.equal(ordenes.length, 0);
  assert.equal(registro.at(-1).resultado, 'confirmacion-pedida');

  assert.equal((await a.ejecutar('silencio', { confirmacion: 'x'.repeat(22) }, 'd1')).status, 409);
  const ok = await a.ejecutar('silencio', { confirmacion: r1.cuerpo.confirmacion }, 'd1');
  assert.equal(ok.cuerpo.resultado, 'hecho');
  assert.deepEqual(ordenes, ['tecla 173']);
  assert.equal((await a.ejecutar('silencio', { confirmacion: r1.cuerpo.confirmacion }, 'd1')).status, 409);   // usado

  const r2 = await a.ejecutar('silencio', {}, 'd1');
  avanzar(5001);
  assert.equal((await a.ejecutar('silencio', { confirmacion: r2.cuerpo.confirmacion }, 'd1')).status, 409);   // vencido
  const r3 = await a.ejecutar('silencio', {}, 'd1');
  assert.equal((await a.ejecutar('silencio', { confirmacion: r3.cuerpo.confirmacion }, 'd2')).status, 409);   // de otro dispositivo
  assert.equal(ordenes.length, 1);
});

test('riesgo normal ignora una confirmación de texto (no pide doble toque)', async () => {
  const { a } = armar();
  assert.equal((await a.ejecutar('media.play', { confirmacion: 'cualquiera' }, 'd1')).cuerpo.resultado, 'hecho');
});

test('límite: más de 10 por segundo por dispositivo → 429; otro dispositivo no se ve afectado', async () => {
  const { a, ordenes, avanzar, registro } = armar();
  for (let i = 0; i < 10; i++) assert.equal((await a.ejecutar('media.play', {}, 'd1')).status, 200);
  assert.equal((await a.ejecutar('media.play', {}, 'd1')).status, 429);
  assert.equal((await a.ejecutar('media.play', {}, 'd2')).status, 200);
  avanzar(1001);
  assert.equal((await a.ejecutar('media.play', {}, 'd1')).status, 200);
  assert.equal(ordenes.length, 12);
  assert.ok(registro.some((x) => x.resultado === 'limite'));
});

test('catálogo vacío: todo id es desconocido', async () => {
  const { a } = armar({ acciones: [] });
  assert.deepEqual(a.lista(), []);
  assert.equal((await a.ejecutar('media.play', {}, 'd1')).status, 404);
});
