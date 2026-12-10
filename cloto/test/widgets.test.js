// Paso 10a (widgets-v1): historial del sistema (W3) y clima (W5).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crearHistorial } from '../src/widgets/historial.js';
import { leerConfigClima, urlClima, interpretarClima, crearClima, CLIMA_POR_OMISION, descripcionClima, obtenerJson, asegurarConfigWidgets } from '../src/widgets/clima.js';

// ---- W3 historial ----
test('historial: guarda muestras en orden y respeta la capacidad (anillo)', () => {
  const h = crearHistorial({ capacidad: 3 });
  for (let i = 1; i <= 5; i++) h.agregar({ ts: i, cpu: i, ram: 10 + i, gpu: null, red: 0.5 });
  assert.deepEqual(h.lista().map((m) => m.ts), [3, 4, 5]);
  assert.deepEqual(h.lista()[2], { ts: 5, cpu: 5, ram: 15, gpu: null, red: 0.5 });
});

test('historial: por omisión guarda 300 muestras (10 min a 2 s)', () => {
  const h = crearHistorial();
  for (let i = 0; i < 400; i++) h.agregar({ ts: i, cpu: 1, ram: 1, gpu: 1, red: 1 });
  assert.equal(h.lista().length, 300);
  assert.equal(h.lista()[0].ts, 100);
});

test('historial: valores no numéricos o fuera de rango se guardan como null, nunca se inventan', () => {
  const h = crearHistorial();
  h.agregar({ ts: 1, cpu: 'x', ram: -3, gpu: 150, red: NaN });
  assert.deepEqual(h.lista()[0], { ts: 1, cpu: null, ram: null, gpu: null, red: null });
});

test('historial: lista() devuelve una copia (la API no puede alterar el anillo)', () => {
  const h = crearHistorial();
  h.agregar({ ts: 1, cpu: 1, ram: 1, gpu: 1, red: 1 });
  h.lista().pop();
  assert.equal(h.lista().length, 1);
});

// ---- W5 clima: configuración ----
function tmp(t) { const d = mkdtempSync(join(tmpdir(), 'moiras-clima-')); t.after(() => rmSync(d, { recursive: true, force: true })); return d; }

test('clima: sin widgets.json usa Buenos Aires', (t) => {
  const c = leerConfigClima(join(tmp(t), 'no-existe.json'));
  assert.deepEqual(c, CLIMA_POR_OMISION);
  assert.equal(c.ciudad, 'Buenos Aires');
});

test('clima: widgets.json válido manda', (t) => {
  const r = join(tmp(t), 'widgets.json');
  writeFileSync(r, JSON.stringify({ version: 1, clima: { ciudad: 'Rosario', latitud: -32.95, longitud: -60.65 } }));
  assert.deepEqual(leerConfigClima(r), { ciudad: 'Rosario', latitud: -32.95, longitud: -60.65, zona: 'America/Argentina/Buenos_Aires' });
});

test('clima: widgets.json inválido (coordenadas fuera de rango, ciudad larga, Unicode Cf) vuelve a Buenos Aires', (t) => {
  const d = tmp(t);
  const casos = [
    { ciudad: 'X', latitud: 91, longitud: 0 },
    { ciudad: 'X', latitud: 0, longitud: -181 },
    { ciudad: 'X'.repeat(41), latitud: 0, longitud: 0 },
    { ciudad: 'Buenos‮Aires', latitud: 0, longitud: 0 },
    { ciudad: 'X', latitud: '1', longitud: 0 }
  ];
  for (const clima of casos) {
    const r = join(d, 'w.json');
    writeFileSync(r, JSON.stringify({ version: 1, clima }));
    assert.deepEqual(leerConfigClima(r), CLIMA_POR_OMISION, JSON.stringify(clima));
  }
  const r = join(d, 'roto.json'); writeFileSync(r, '{no es json');
  assert.deepEqual(leerConfigClima(r), CLIMA_POR_OMISION);
});

test('clima: leer la configuración no escribe el archivo', (t) => {
  const r = join(tmp(t), 'widgets.json');
  const texto = JSON.stringify({ version: 1, clima: { ciudad: 'Rosario', latitud: -32.95, longitud: -60.65 } });
  writeFileSync(r, texto);
  leerConfigClima(r);
  assert.equal(readFileSync(r, 'utf8'), texto);
});

// ---- W5 clima: URL fija (T-23) ----
test('clima: la URL va siempre a api.open-meteo.com por HTTPS y solo lleva coordenadas', () => {
  const u = new URL(urlClima({ ciudad: 'MiCasa', latitud: -34.61, longitud: -58.38 }));
  assert.equal(u.protocol, 'https:');
  assert.equal(u.host, 'api.open-meteo.com');
  assert.equal(u.pathname, '/v1/forecast');
  assert.equal(u.searchParams.get('latitude'), '-34.61');
  assert.equal(u.searchParams.get('longitude'), '-58.38');
  assert.equal(u.searchParams.get('timezone'), 'America/Argentina/Buenos_Aires');   // contrato §6 (antes «auto»)
  assert.ok(!u.search.includes('MiCasa'), 'el nombre que el Señor le da a la ciudad no sale de la PC');
  assert.deepEqual([...u.searchParams.keys()].sort(), ['current', 'daily', 'forecast_days', 'latitude', 'longitude', 'timezone']);
});

// ---- W5 clima: interpretar la respuesta ----
const RESPUESTA = {
  current: { temperature_2m: 27.4, relative_humidity_2m: 61, weather_code: 2, wind_speed_10m: 14.2 },
  daily: { temperature_2m_max: [30.1], temperature_2m_min: [19.8] }
};

test('clima: interpreta la respuesta de open-meteo', () => {
  assert.deepEqual(interpretarClima(RESPUESTA), { temperatura: 27.4, humedad: 61, codigo: 2, descripcion: 'Parcialmente nublado', viento: 14.2, maxima: 30.1, minima: 19.8 });
});

test('clima: respuesta con tipos malos o faltantes → null (sin datos), nunca valores inventados', () => {
  assert.equal(interpretarClima(null), null);
  assert.equal(interpretarClima({}), null);
  assert.equal(interpretarClima({ ...RESPUESTA, current: { ...RESPUESTA.current, temperature_2m: '27' } }), null);
  assert.equal(interpretarClima({ ...RESPUESTA, current: { ...RESPUESTA.current, weather_code: 1.5 } }), null);
});

test('clima: códigos WMO conocidos tienen descripción en castellano; desconocido → «Sin descripción»', () => {
  assert.equal(descripcionClima(0), 'Despejado');
  assert.equal(descripcionClima(61), 'Lluvia débil');
  assert.equal(descripcionClima(95), 'Tormenta');
  assert.equal(descripcionClima(42), 'Sin descripción');
});

// ---- W5 clima: ciclo de actualización ----
test('clima: sin teléfono activo no consulta internet', async () => {
  let llamadas = 0;
  const c = crearClima({ config: () => CLIMA_POR_OMISION, obtener: async () => { llamadas++; return RESPUESTA; }, activo: () => false, ahora: () => 1000 });
  await c.actualizar();
  assert.equal(llamadas, 0);
  assert.deepEqual(c.dato(), { ciudad: 'Buenos Aires', sinDatos: true });
});

test('clima: con teléfono activo consulta, guarda el dato con su ts y lo sirve', async () => {
  const urls = [];
  const c = crearClima({ config: () => CLIMA_POR_OMISION, obtener: async (u) => { urls.push(u); return RESPUESTA; }, activo: () => true, ahora: () => 5000 });
  await c.actualizar();
  assert.equal(urls.length, 1);
  assert.equal(new URL(urls[0]).host, 'api.open-meteo.com');
  const d = c.dato();
  assert.equal(d.ciudad, 'Buenos Aires');
  assert.equal(d.temperatura, 27.4);
  assert.equal(d.ts, 5000);
});

test('clima: si la consulta falla, conserva el último dato con su ts viejo (el teléfono lo marca «viejo»)', async () => {
  let falla = false;
  let t = 1000;
  const c = crearClima({ config: () => CLIMA_POR_OMISION, obtener: async () => { if (falla) throw new Error('sin red'); return RESPUESTA; }, activo: () => true, ahora: () => t });
  await c.actualizar();
  falla = true; t = 999_999;
  await c.actualizar();
  assert.equal(c.dato().ts, 1000);
});

// ---- Ajustes al contrato aprobado (widgets-v1 §6, T-23) ----
test('contrato §6: por omisión CABA con coordenadas exactas y zona de Buenos Aires', () => {
  assert.deepEqual(CLIMA_POR_OMISION, { ciudad: 'Buenos Aires', latitud: -34.6037, longitud: -58.3816, zona: 'America/Argentina/Buenos_Aires' });
  assert.equal(new URL(urlClima(CLIMA_POR_OMISION)).searchParams.get('timezone'), 'America/Argentina/Buenos_Aires');
});

test('widgets.json: zona válida manda; inválida o ausente → la de Buenos Aires', (t) => {
  const d = tmp(t); const r = join(d, 'w.json');
  writeFileSync(r, JSON.stringify({ version: 1, clima: { ciudad: 'Madrid', latitud: 40.4, longitud: -3.7, zona: 'Europe/Madrid' } }));
  assert.equal(leerConfigClima(r).zona, 'Europe/Madrid');
  for (const zona of ['../x', 'a b', 'Europe/Madrid&x=1', 'X'.repeat(41), 5]) {
    writeFileSync(r, JSON.stringify({ version: 1, clima: { ciudad: 'Madrid', latitud: 40.4, longitud: -3.7, zona } }));
    assert.deepEqual(leerConfigClima(r), CLIMA_POR_OMISION, String(zona));
  }
});

test('asegurarConfigWidgets: sin archivo lo crea con CABA y ACL; si existe no lo toca (bytes iguales)', (t) => {
  const d = tmp(t); const r = join(d, 'sub', 'widgets.json'); const protegidos = [];
  asegurarConfigWidgets({ ruta: r, proteger: (x) => protegidos.push(x) });
  assert.deepEqual(JSON.parse(readFileSync(r, 'utf8')), { version: 1, clima: CLIMA_POR_OMISION });
  assert.deepEqual(protegidos, [r]);
  writeFileSync(r, '{"version":1,"clima":{"ciudad":"Otra"}}');
  const antes = readFileSync(r);
  asegurarConfigWidgets({ ruta: r, proteger: (x) => protegidos.push(x) });
  assert.deepEqual(readFileSync(r), antes);
  assert.equal(protegidos.length, 1);
});

const respuestaHttp = (texto, { status = 200, largo } = {}) => ({
  ok: status >= 200 && status < 300, status,
  headers: { get: (k) => (k.toLowerCase() === 'content-length' ? (largo ?? String(Buffer.byteLength(texto))) : null) },
  arrayBuffer: async () => { const b = Buffer.from(texto); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); }
});

test('T-23 obtenerJson: solo el host fijo, sin seguir redirecciones, con plazo', async () => {
  const pedidos = [];
  const pedir = async (url, op) => { pedidos.push({ url, op }); return respuestaHttp('{"a":1}'); };
  assert.deepEqual(await obtenerJson(urlClima(CLIMA_POR_OMISION), { pedir }), { a: 1 });
  assert.equal(pedidos[0].op.redirect, 'error');
  assert.ok(pedidos[0].op.signal);
  await assert.rejects(obtenerJson('https://evil.example/v1/forecast', { pedir }), /host/);
  await assert.rejects(obtenerJson('http://api.open-meteo.com/v1/forecast', { pedir }), /https/i);
  assert.equal(pedidos.length, 1);
});

test('T-23 obtenerJson: tope de 256 KiB en bytes (también con caracteres multibyte) y HTTP de error', async () => {
  const u = urlClima(CLIMA_POR_OMISION);
  const grande = '"' + 'á'.repeat(140 * 1024) + '"';   // 140 Ki caracteres = 280 KiB en UTF-8
  await assert.rejects(obtenerJson(u, { pedir: async () => respuestaHttp(grande, { largo: null }) }), /grande/);
  await assert.rejects(obtenerJson(u, { pedir: async () => respuestaHttp('{}', { largo: String(300 * 1024) }) }), /grande/);
  await assert.rejects(obtenerJson(u, { pedir: async () => respuestaHttp('{}', { status: 500 }) }), /HTTP 500/);
});

test('clima.tick: consulta al activarse y después cada 15 min; si falla reintenta a los 2 min; inactivo no consulta', async () => {
  let t = 0; let activo = false; let falla = false; let llamadas = 0;
  const c = crearClima({ config: () => CLIMA_POR_OMISION, obtener: async () => { llamadas++; if (falla) throw new Error('x'); return RESPUESTA; }, activo: () => activo, ahora: () => t });
  await c.tick(); assert.equal(llamadas, 0);
  activo = true; await c.tick(); assert.equal(llamadas, 1);
  t = 14 * 60_000; await c.tick(); assert.equal(llamadas, 1);
  t = 15 * 60_000; await c.tick(); assert.equal(llamadas, 2);
  falla = true; t = 30 * 60_000; await c.tick(); assert.equal(llamadas, 3);
  t += 60_000; await c.tick(); assert.equal(llamadas, 3);
  t += 60_000; falla = false; await c.tick(); assert.equal(llamadas, 4);
  t += 60_000; await c.tick(); assert.equal(llamadas, 4, 'con dato nuevo vuelve a 15 min');
});

test('clima: sin red desde el arranque → sinDatos', async () => {
  const c = crearClima({ config: () => CLIMA_POR_OMISION, obtener: async () => { throw new Error('sin red'); }, activo: () => true, ahora: () => 1 });
  await c.actualizar();
  assert.deepEqual(c.dato(), { ciudad: 'Buenos Aires', sinDatos: true });
});
