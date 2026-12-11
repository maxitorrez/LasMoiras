// Prueba de humo del artefacto real: arranca src/main.js como proceso hijo con datos temporales,
// le pega por HTTP (con pedidos firmados del protocolo v1) y apaga SOLO ese hijo.
// Uso: HUMO_PUERTO=<puerto libre> node scripts/humo.mjs   (por defecto 5330: no usarlo con el Cloto real en marcha)
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync, mkdirSync, realpathSync } from 'node:fs';
import { huellaServidor } from '../src/desarrollos/servidores.js';
import { crearClave } from '../src/integridad/integridad.js';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { request } from 'node:http';
import { createServer } from 'node:net';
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

function pedir({ puerto = PUERTO, metodo = 'GET', ruta, cabeceras = {}, cuerpo, plazo = 2000 }) {
  return new Promise((resolve) => {
    const req = request({ host: '127.0.0.1', port: puerto, method: metodo, path: ruta, headers: { host: `127.0.0.1:${puerto}`, ...cabeceras }, timeout: plazo }, (res) => {
      let d = ''; res.on('data', (c) => { d += c; }); res.on('end', () => resolve({ status: res.statusCode, cuerpo: d, headers: res.headers }));
    });
    req.on('error', (e) => resolve({ status: 'sin respuesta (' + e.code + ')', headers: {} }));
    req.on('timeout', () => { req.destroy(); });
    if (cuerpo) req.write(cuerpo);
    req.end();
  });
}
/** Pedido firmado como lo hace el teléfono. */
async function firmado({ disp = 'humo-1', cred = CRED, metodo = 'GET', ruta = '/api/v1/estado', nonce = nuevoNonce(), ts = Date.now(), cuerpo, plazo } = {}) {
  const cab = { authorization: cabeceraAutorizacion(disp, cred, { metodo, ruta, ts, nonce, ...(cuerpo ? { cuerpo } : {}) }) };
  if (cuerpo) cab['content-type'] = 'application/json';
  const r = await pedir({ metodo, ruta, cabeceras: cab, cuerpo, plazo });
  return { ...r, nonce };
}

// FR-008: una raíz de desarrollos propia con un proyecto y un servidor real de vida corta (node que escucha 20 s),
// ya confirmado (huella escrita) para que no se abra la ventana VEN-002.
const raizDes = join(datos, 'Desarrollos');
// Puerto libre al azar: un servidor de humo de una corrida anterior (vive 8 s) no puede contaminar esta.
const PUERTO_SRV = await new Promise((r) => { const s = createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
mkdirSync(join(raizDes, 'HumoProyecto', 'resumen'), { recursive: true });
writeFileSync(join(raizDes, 'HumoProyecto', 'resumen', 'RESUMEN.md'), 'Actualizado: 2026-12-08 · Estado: humo\n');
const srvHumo = { programa: process.execPath, argumentos: ['-e', `require('net').createServer().listen(${PUERTO_SRV}, '127.0.0.1'); setTimeout(() => process.exit(0), 8000)`], puerto: PUERTO_SRV };
writeFileSync(join(datos, 'servidores.json'), JSON.stringify({ version: 1, servidores: { HumoProyecto: srvHumo } }));
// M-1: la clave real (DPAPI) se crea aquí; Cloto la descifra al arrancar y debe reconocer esta huella HMAC
const claveHumo = crearClave({ ruta: join(datos, 'clave-integridad.bin') });
writeFileSync(join(datos, 'servidores-confirmados.json'), JSON.stringify({ version: 2, huellas: [huellaServidor(claveHumo, 'HumoProyecto', realpathSync(join(raizDes, 'HumoProyecto')), srvHumo)] }));

const hijo = spawn(process.execPath, ['src/main.js'], {
  cwd: new URL('..', import.meta.url),
  env: { ...process.env, LASMOIRAS_DATOS: datos, LASMOIRAS_HOOK_TOKEN: TOKEN, LASMOIRAS_PUERTO: String(PUERTO), LASMOIRAS_SIN_ADB: '1', LASMOIRAS_SIN_MUESTREO: '1', LASMOIRAS_SIN_INTERNET: '1', LASMOIRAS_DESARROLLOS: raizDes },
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
  // 10a (widgets-v1): historial W3, clima W5 (sin internet en el humo) y widgets.json creado
  const hist = JSON.parse((await firmado({ ruta: '/api/v1/estado/historial' })).cuerpo);
  anotar('W3: historial con muestras de CPU y RAM', Array.isArray(hist.muestras) && hist.muestras.length > 0 && typeof hist.muestras.at(-1).ram === 'number', true);
  await new Promise((r) => setTimeout(r, 300));
  anotar('W5: sin internet el clima dice sinDatos', JSON.stringify(JSON.parse((await firmado({ ruta: '/api/v1/clima' })).cuerpo)), JSON.stringify({ ciudad: 'Buenos Aires', sinDatos: true }));
  const med = await firmado({ ruta: '/api/v1/multimedia' });
  const medJ = JSON.parse(med.cuerpo);
  anotar('W6: multimedia responde (sinDatos o título)', med.status === 200 && (medJ.sinDatos === true || typeof medJ.titulo === 'string'), true);
  for (const [ruta, clave] of [['/api/v1/sitios', 'sitios'], ['/api/v1/github', 'repos'], ['/api/v1/pendientes', 'proyectos']]) {
    const r = await firmado({ ruta }); const j = JSON.parse(r.cuerpo);
    anotar(`10d: ${ruta} responde (sinDatos o ${clave})`, r.status === 200 && (j.sinDatos === true || Array.isArray(j[clave])), true);
  }
  const pro = await firmado({ ruta: '/api/v1/procesos' });
  const proJ = JSON.parse(pro.cuerpo);
  anotar('W4: procesos responde (sinDatos o listas)', pro.status === 200 && (proJ.sinDatos === true || (Array.isArray(proJ.cpu) && Array.isArray(proJ.ram))), true);
  // ~1 s por consulta (foto de procesos + puertos, R10-1/R10-4) y puede ir detrás de un tick: el teléfono espera 5 s
  const tod = await firmado({ ruta: '/api/v1/procesos/todos', plazo: 5000 });
  const todJ = JSON.parse(tod.cuerpo);
  anotar('W4: «Ver todos» trae grupos reales sin rutas', tod.status === 200 && Array.isArray(todJ.grupos) && todJ.grupos.length > 0 && !tod.cuerpo.includes('Desarrollos'), true);
  anotar('W4: el propio Cloto figura en «Ver todos» sin botón', todJ.grupos?.flatMap((g) => g.procesos).find((p) => p.pid === hijo.pid)?.cerrable, false);
  const refCloto = todJ.grupos?.flatMap((g) => g.procesos).find((p) => p.pid === hijo.pid)?.ref;
  anotar('W4: cada proceso de «Ver todos» trae ref opaco (R10-3)', /^[A-Za-z0-9_-]{22}$/.test(refCloto ?? ''), true);
  anotar('W4: cerrar el propio Cloto → 403 protegido', (await firmado({ metodo: 'POST', ruta: `/api/v1/procesos/${hijo.pid}/cerrar`, cuerpo: JSON.stringify({ ref: refCloto }) })).status, 403);
  anotar('W4: primer toque sin ref → 400 (R10-3)', (await firmado({ metodo: 'POST', ruta: `/api/v1/procesos/${hijo.pid}/cerrar`, cuerpo: '{}' })).status, 400);
  anotar('widgets.json creado con CABA', JSON.parse(readFileSync(join(datos, 'widgets.json'), 'utf8')).clima?.latitud, -34.6037);
  // M-1: sin confirmar en la PC, programa y url llegan marcados; teclas no
  anotar('M-1: web y atajos sin confirmar llevan confirmada:false', conPanel.acciones.filter((a) => a.tipo === 'programa' || a.tipo === 'url').every((a) => a.confirmada === false), true);
  anotar('M-1: las teclas no piden confirmación', conPanel.acciones.filter((a) => a.tipo === 'tecla').some((a) => 'confirmada' in a), false);
  anotar('acción inexistente → 404', (await accionFirmada('no-existe')).status, 404);
  anotar('acción con id inyectado → 404', (await accionFirmada('web%3Bcalc')).status, 404);
  anotar('acción con args en el cuerpo → 400', (await accionFirmada('web', '{"args":["file:///c:/"]}')).status, 400);
  anotar('acción con ts anterior al arranque (T-22) → 401', (await accionFirmada('no-existe', '{}', Date.now() - 20_000)).status, 401);
  // FR-008 con el artefacto real: lista, servidor confirmado → arrancando → listo; id ajeno y T-22
  const desFirmado = async (ruta, ts = Date.now()) => {
    const nonce = nuevoNonce(), cuerpo = '{}';
    return pedir({ metodo: 'POST', ruta, cuerpo, cabeceras: { 'content-type': 'application/json', authorization: cabeceraAutorizacion('humo-1', CRED, { metodo: 'POST', ruta, ts, nonce, cuerpo }) } });
  };
  const listaDes = async () => JSON.parse((await firmado({ ruta: '/api/v1/desarrollos' })).cuerpo).desarrollos;
  const l1 = await listaDes();
  anotar('desarrollos: lista el proyecto con servidor apagado', JSON.stringify(l1), JSON.stringify([{ id: 'HumoProyecto', estado: 'humo', actualizado: '2026-12-08', servidor: { estado: 'apagado', puerto: PUERTO_SRV } }]));
  anotar('servidor confirmado → arrancando', JSON.parse((await desFirmado('/api/v1/desarrollos/HumoProyecto/servidor')).cuerpo).resultado, 'arrancando');
  let estadoSrv = null;
  for (let i = 0; i < 40 && estadoSrv !== 'listo'; i++) { await new Promise((r) => setTimeout(r, 250)); estadoSrv = (await listaDes())[0].servidor.estado; }
  anotar('el servidor real pasa a listo', estadoSrv, 'listo');
  anotar('segundo toque con el puerto vivo → listo sin relanzar (BR-008)', JSON.parse((await desFirmado('/api/v1/desarrollos/HumoProyecto/servidor')).cuerpo).resultado, 'listo');
  anotar('registro del servidor escrito', existsSync(join(datos, 'servidores', 'HumoProyecto.log')), true);
  anotar('desarrollo ajeno → 404', (await desFirmado('/api/v1/desarrollos/..%5CWindows/claude')).status, 404);
  anotar('desarrollo con ts anterior al arranque (T-22) → 401', (await desFirmado('/api/v1/desarrollos/HumoProyecto/vscode', Date.now() - 20_000)).status, 401);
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
// El servidor de humo (desprendido, como en producción) sale solo a los 8 s; hasta entonces su carpeta está en uso.
rmSync(datos, { recursive: true, force: true, maxRetries: 30, retryDelay: 500 });
for (const r of resultados) console.log(`${r.ok ? 'OK ' : 'MAL'} ${r.nombre}: ${r.real} (esperado ${r.esperado})`);
process.exitCode = resultados.every((r) => r.ok) ? 0 : 1;
