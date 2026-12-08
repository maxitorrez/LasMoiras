// Prueba de humo del artefacto real: arranca src/main.js como proceso hijo con datos temporales,
// le pega por HTTP (con pedidos firmados del protocolo v1) y apaga SOLO ese hijo.
// Uso: HUMO_PUERTO=<puerto libre> node scripts/humo.mjs   (por defecto 5330: no usarlo con el Cloto real en marcha)
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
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
  // FR-005/FR-006 de punta a punta: hook abierto → /estado firmado lo lista → decisión firmada → respuesta del hook.
  const hookAbierto = (cuerpo) => pedir({ metodo: 'POST', ruta: '/hooks/v1/permission-request', cabeceras: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' }, cuerpo: JSON.stringify(cuerpo) });
  const decidirFirmado = async (id, c) => {
    const ruta = `/api/v1/permisos/${id}/decision`, cuerpo = JSON.stringify(c), nonce = nuevoNonce(), ts = Date.now();
    const r = await pedir({ metodo: 'POST', ruta, cuerpo, cabeceras: { 'content-type': 'application/json', authorization: cabeceraAutorizacion('humo-1', CRED, { metodo: 'POST', ruta, ts, nonce, cuerpo }) } });
    return { ...r, firmaOk: r.headers['x-moiras-firma'] === firmaRespuesta(CRED, nonce, r.statusCode ?? r.status, r.cuerpo ?? '') };
  };
  const esperarPermiso = async () => {
    for (let i = 0; i < 40; i++) { const p = JSON.parse((await firmado()).cuerpo).permisos; if (p?.length) return p[0]; await new Promise((r) => setTimeout(r, 50)); }
    return null;
  };
  const sesion = { session_id: 'humo-perm', cwd: 'P:\\Desarrollos\\ProyectoHumo' };
  const ALLOW = '{"hookSpecificOutput":{"hookEventName":"PermissionRequest","decision":{"behavior":"allow"}}}';
  // 1) aprobar un permiso normal
  const h1 = hookAbierto({ ...sesion, tool_name: 'Bash', tool_input: { command: 'npm test' } });
  const p1 = await esperarPermiso();
  anotar('permiso normal listado en /estado', p1?.detalle === 'npm test' && p1.riesgo === 'normal' && p1.proyecto === 'ProyectoHumo', true);
  const d1 = await decidirFirmado(p1.id, { decision: 'aprobar' });
  anotar('decisión aprobar firmada → 200 aplicado', d1.status === 200 && JSON.parse(d1.cuerpo).resultado === 'aplicado' && d1.firmaOk, true);
  const r1 = await h1;
  anotar('el hook recibe allow exacto (sin updatedInput)', r1.cuerpo === ALLOW, true);
  anotar('decisión repetida → ya-respondido', JSON.parse((await decidirFirmado(p1.id, { decision: 'denegar' })).cuerpo).resultado, 'ya-respondido');
  // 2) riesgo alto: doble toque
  const h2 = hookAbierto({ ...sesion, tool_name: 'Bash', tool_input: { command: 'git push origin main' } });
  const p2 = await esperarPermiso();
  anotar('git push clasificado como alto', p2?.riesgo === 'alto' && p2.motivos.includes('publica cambios'), true);
  const t2 = JSON.parse((await decidirFirmado(p2.id, { decision: 'aprobar' })).cuerpo);
  anotar('primer toque → requiere-confirmacion', t2.resultado === 'requiere-confirmacion' && typeof t2.confirmacion === 'string', true);
  anotar('segundo toque con el token → aplicado', JSON.parse((await decidirFirmado(p2.id, { decision: 'aprobar', confirmacion: t2.confirmacion })).cuerpo).resultado, 'aplicado');
  anotar('el hook de riesgo alto recibe allow', (await h2).cuerpo, ALLOW);
  // 3) denegar
  const h3 = hookAbierto({ ...sesion, tool_name: 'Bash', tool_input: { command: 'dir' } });
  const p3 = await esperarPermiso();
  await decidirFirmado(p3.id, { decision: 'denegar' });
  anotar('el hook denegado recibe deny', JSON.parse((await h3).cuerpo).hookSpecificOutput.decision.behavior, 'deny');
  // 4) la terminal responde antes: post-tool-use cierra el permiso
  const h4 = hookAbierto({ ...sesion, tool_name: 'Bash', tool_input: { command: 'whoami' } });
  const p4 = await esperarPermiso();
  await pedir({ metodo: 'POST', ruta: '/hooks/v1/post-tool-use', cabeceras: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' }, cuerpo: JSON.stringify({ ...sesion, tool_name: 'Bash', tool_input: { command: 'whoami' } }) });
  const r4 = await h4;
  anotar('post-tool-use cierra: el hook recibe vacío', r4.status === 200 && r4.cuerpo === '', true);
  anotar('decisión tardía tras la terminal → ya-respondido', JSON.parse((await decidirFirmado(p4.id, { decision: 'aprobar' })).cuerpo).resultado, 'ya-respondido');
  anotar('id desconocido → 404', (await decidirFirmado('noexiste', { decision: 'aprobar' })).status, 404);
  // FR-007 con el ayudante real (sin pulsar teclas ni abrir nada): catálogo inicial creado, ids y cuerpos rechazados, T-22
  const accionFirmada = async (id, cuerpo = '{}', ts = Date.now()) => {
    const ruta = `/api/v1/acciones/${id}`, nonce = nuevoNonce();
    return pedir({ metodo: 'POST', ruta, cuerpo, cabeceras: { 'content-type': 'application/json', authorization: cabeceraAutorizacion('humo-1', CRED, { metodo: 'POST', ruta, ts, nonce, cuerpo }) } });
  };
  const botonera = JSON.parse((await firmado()).cuerpo).acciones;
  anotar('estado trae los 6 botones del catálogo inicial', botonera?.filter((a) => a.grupo === 'botonera').map((a) => a.id).join(','), 'media.play,media.siguiente,vol.menos,vol.mas,mic,web');
  // FR-010: los atajos instalados en esta PC entran al Panel; guardar con un id ajeno se rechaza
  const conPanel = JSON.parse((await firmado()).cuerpo);
  anotar('panel = atajos del catálogo (instalados)', JSON.stringify(conPanel.panel), JSON.stringify(conPanel.acciones.filter((a) => a.grupo === 'panel').map((a) => a.id)));
  anotar('el panel tiene al menos un atajo', conPanel.panel.length > 0, true);
  const panelFirmado = async (cuerpo) => {
    const ruta = '/api/v1/panel', nonce = nuevoNonce(), ts = Date.now();
    return pedir({ metodo: 'POST', ruta, cuerpo, cabeceras: { 'content-type': 'application/json', authorization: cabeceraAutorizacion('humo-1', CRED, { metodo: 'POST', ruta, ts, nonce, cuerpo }) } });
  };
  anotar('guardar panel con una ruta → 400', (await panelFirmado(JSON.stringify({ visibles: ['C:\\x.exe'] }))).status, 400);
  anotar('guardar panel válido → 200', (await panelFirmado(JSON.stringify({ visibles: conPanel.panel.slice(0, 1) }))).status, 200);
  anotar('panel.json escrito', existsSync(join(datos, 'panel.json')), true);
  // panel-v1 §5: logos a color de los programas reales de esta PC, solo PNG en data URI
  const logos = JSON.parse((await firmado({ ruta: '/api/v1/logos' })).cuerpo).logos ?? {};
  anotar('cada atajo del panel tiene logo', conPanel.panel.filter((id) => !logos[id]).join(','), '');
  anotar('los logos son PNG en data URI', Object.values(logos).every((u) => /^data:image\/png;base64,iVBORw0KGgo/.test(u)), true);
  anotar('Claude Code y PowerShell no comparten logo', !logos.claude || !logos.powershell || logos.claude !== logos.powershell, true);
  anotar('acciones.json creado en la carpeta de datos', existsSync(join(datos, 'acciones.json')), true);
  anotar('acción inexistente → 404', (await accionFirmada('no-existe')).status, 404);
  anotar('acción con id inyectado → 404', (await accionFirmada('web%3Bcalc')).status, 404);
  anotar('acción con args en el cuerpo → 400', (await accionFirmada('web', '{"args":["file:///c:/"]}')).status, 400);
  anotar('acción con ts anterior al arranque (T-22) → 401', (await accionFirmada('no-existe', '{}', Date.now() - 20_000)).status, 401);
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
