// Prueba de humo del artefacto real: arranca src/main.js como proceso hijo con datos temporales,
// le pega por HTTP (con pedidos firmados del protocolo v1) y apaga SOLO ese hijo.
// Uso: HUMO_PUERTO=<puerto libre> node scripts/humo.mjs   (por defecto 5330: no usarlo con el Cloto real en marcha)
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { request } from 'node:http';
import { cabeceraAutorizacion, nuevoNonce, firmaRespuesta } from '../src/auth/protocolo.js';

const PUERTO = Number(process.env.HUMO_PUERTO || 5330);
const TOKEN = 'humo-token-de-prueba';
const CRED = 'q7Zx3pW9mN2vB8kL4hJ6tR1yU5oI0eA3sD7fG2cX9bQ';
const CRED_REVOCADA = 'r7Zx3pW9mN2vB8kL4hJ6tR1yU5oI0eA3sD7fG2cX9bQ';
const datos = mkdtempSync(join(tmpdir(), 'moiras-humo-'));
writeFileSync(join(datos, 'dispositivos.json'), JSON.stringify([
  { id: 'humo-1', nombre: 'humo', serie: null, credencial: CRED, creado: new Date().toISOString(), revocado: false },
  { id: 'humo-2', nombre: 'humo revocado', serie: null, credencial: CRED_REVOCADA, creado: new Date().toISOString(), revocado: true }
]), 'utf8');

function pedir({ puerto = PUERTO, metodo = 'GET', ruta, cabeceras = {}, cuerpo }) {
  return new Promise((resolve) => {
    const req = request({ host: '127.0.0.1', port: puerto, method: metodo, path: ruta, headers: { host: `127.0.0.1:${puerto}`, ...cabeceras }, timeout: 2000 }, (res) => {
      let d = ''; res.on('data', (c) => { d += c; }); res.on('end', () => resolve({ status: res.statusCode, cuerpo: d, headers: res.headers }));
    });
    req.on('error', (e) => resolve({ status: 'sin respuesta (' + e.code + ')', headers: {} }));
    req.on('timeout', () => { req.destroy(); });
    if (cuerpo) req.write(cuerpo);
    req.end();
  });
}
/** Pedido firmado como lo hace el teléfono. */
async function firmado({ disp = 'humo-1', cred = CRED, metodo = 'GET', ruta = '/api/v1/estado', nonce = nuevoNonce(), ts = Date.now() } = {}) {
  const r = await pedir({ metodo, ruta, cabeceras: { authorization: cabeceraAutorizacion(disp, cred, { metodo, ruta, ts, nonce }) } });
  return { ...r, nonce };
}

const hijo = spawn(process.execPath, ['src/main.js'], {
  cwd: new URL('..', import.meta.url),
  env: { ...process.env, LASMOIRAS_DATOS: datos, LASMOIRAS_HOOK_TOKEN: TOKEN, LASMOIRAS_PUERTO: String(PUERTO), LASMOIRAS_SIN_ADB: '1', LASMOIRAS_SIN_MUESTREO: '1' },
  stdio: ['ignore', 'pipe', 'pipe']
});
let salida = ''; hijo.stdout.on('data', (c) => { salida += c; }); hijo.stderr.on('data', (c) => { salida += c; });

const resultados = [];
const anotar = (nombre, real, esperado) => resultados.push({ nombre, real, esperado, ok: real === esperado });
try {
  for (let i = 0; i < 30 && !salida.includes('escuchando'); i++) await new Promise((r) => setTimeout(r, 100));
  const s = await pedir({ ruta: '/api/v1/salud' });
  anotar('salud', s.status, 200);
  anotar('estado sin credencial', (await pedir({ ruta: '/api/v1/estado' })).status, 401);
  anotar('Bearer con la credencial del dispositivo', (await pedir({ ruta: '/api/v1/estado', cabeceras: { authorization: `Bearer ${CRED}` } })).status, 401);
  const ok = await firmado();
  anotar('estado con pedido firmado', ok.status, 200);
  anotar('respuesta firmada correcta', ok.headers['x-moiras-firma'] === firmaRespuesta(CRED, ok.nonce, 200, ok.cuerpo), true);
  const nonce = nuevoNonce();
  await firmado({ nonce });
  anotar('repetir el nonce (replay)', (await firmado({ nonce })).status, 401);
  anotar('ts viejo (−60 s)', (await firmado({ ts: Date.now() - 60_000 })).status, 401);
  anotar('dispositivo desconocido', (await firmado({ disp: 'nadie' })).status, 401);
  const rev = await firmado({ disp: 'humo-2', cred: CRED_REVOCADA });
  anotar('revocado → 401', rev.status, 401);
  anotar('revocado → 401 firmado', rev.headers['x-moiras-firma'] === firmaRespuesta(CRED_REVOCADA, rev.nonce, 401, rev.cuerpo), true);
  anotar('Host falso', (await pedir({ ruta: '/api/v1/salud', cabeceras: { host: 'evil.example' } })).status, 421);
  anotar('Origin web', (await pedir({ ruta: '/api/v1/salud', cabeceras: { origin: 'http://evil.example' } })).status, 403);
  anotar('Origin de la interfaz empaquetada', (await pedir({ ruta: '/api/v1/salud', cabeceras: { origin: 'https://appassets.androidplatform.net' } })).status, 403);
  anotar('URL inválida', (await pedir({ ruta: '//' })).status, 400);
  anotar('hook con token', (await pedir({ metodo: 'POST', ruta: '/hooks/v1/stop', cabeceras: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' }, cuerpo: '{"session_id":"x","cwd":"P:\\\\Desarrollos\\\\ProyectoHumo"}' })).status, 200);
  // FR-003: el hook creó la sesión y /estado firmado la devuelve
  const conSesion = await firmado();
  const sesiones = JSON.parse(conSesion.cuerpo).sesiones;
  anotar('estado con la sesión del hook', sesiones?.length === 1 && sesiones[0].proyecto === 'ProyectoHumo' && sesiones[0].estado === 'termino', true);
  anotar('hook pre-tool-use aceptado', (await pedir({ metodo: 'POST', ruta: '/hooks/v1/pre-tool-use', cabeceras: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' }, cuerpo: '{"session_id":"x","cwd":"C:\\\\p","tool_name":"Agent","tool_input":{"description":"d","subagent_type":"Explore"}}' })).status, 200);
  console.log('salud:', s.cuerpo);
} finally {
  hijo.kill();
  await new Promise((r) => hijo.once('exit', r));
}
console.log('salida de Cloto:', salida.trim());
const registro = readFileSync(join(datos, 'registro.jsonl'), 'utf8').trim();
console.log('registro:\n' + registro);
anotar('registro sin el token', registro.includes(TOKEN), false);
anotar('registro sin la credencial', registro.includes(CRED), false);
anotar('puerto liberado', (await pedir({ ruta: '/api/v1/salud' })).status !== 200, true);
rmSync(datos, { recursive: true, force: true });
for (const r of resultados) console.log(`${r.ok ? 'OK ' : 'MAL'} ${r.nombre}: ${r.real} (esperado ${r.esperado})`);
process.exitCode = resultados.every((r) => r.ok) ? 0 : 1;
