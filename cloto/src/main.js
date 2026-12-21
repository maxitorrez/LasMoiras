// Arranque de Cloto. Siempre en 127.0.0.1; puerto 5330 (ADR-008).
import { readFileSync } from 'node:fs';
import { crearServidor } from './http/servidor.js';
import { crearRegistro } from './registro/registro.js';
import { crearAlmacen } from './almacen/dispositivos.js';
import { crearEmparejador } from './emparejamiento/emparejamiento.js';
import { abrirVentana, seriesAdb } from './emparejamiento/dialogo-pc.js';
import { spawnSync } from 'node:child_process';
import { PUERTO, RUTA_DISPOSITIVOS, RUTA_REGISTRO, RUTA_ACCIONES, RUTA_PANEL, EXPLORER, rutaAdb, RAIZ_DESARROLLOS, RUTA_SERVIDORES, RUTA_CONFIRMADOS, CARPETA_LOGS_SERVIDORES, RUTA_CLAVE, RUTA_ACCIONES_CONFIRMADAS } from './config.js';
import { crearClave, crearHuellas, huella } from './integridad/integridad.js';
import { RUTA_WIDGETS, RUTA_CUOTAS } from './config.js';
import { leerCuotas } from './widgets/cuotas.js';
import { crearMultimedia } from './widgets/multimedia.js';
import { crearProcesos, SCRIPT_PROCESOS } from './widgets/procesos.js';
import { crearHistorial } from './widgets/historial.js';
import { rutaTranscriptValida, detalleSeguro } from './sesiones/detalle.js';
import { crearClima, leerConfigClima, obtenerJson, asegurarConfigWidgets } from './widgets/clima.js';
import { crearPanel } from './acciones/panel.js';
import { crearLogos } from './acciones/logos.js';
import { crearCatalogo, atajosPanel } from './acciones/catalogo.js';
import { join } from 'node:path';
import { crearDesarrollos, listarDesarrollos } from './desarrollos/desarrollos.js';
import { crearSitios, leerSitios } from './widgets/sitios.js';
import { crearGithub } from './widgets/github.js';
import { crearPendientes } from './widgets/pendientes.js';
import { crearServidores, huellaServidor } from './desarrollos/servidores.js';
import { puertoAbierto, lanzarServidor, abrirVentanaServidor, abrirVentanaAccion, crearTuneles } from './desarrollos/pc.js';
import { crearAyudante, lanzarDesprendido } from './acciones/ayudante.js';
import { crearAcciones, partesAccion } from './acciones/acciones.js';
import { crearVigiaReverse, ejecutarAdb } from './adb/reverso.js';
import { crearRelanzador, accionesAdb, ejecutarAdbSalida } from './adb/relanzar.js';
import { crearEstadoPC } from './metricas/estado-pc.js';
import { crearMuestreador } from './metricas/muestreador.js';
import { crearSesiones } from './sesiones/sesiones.js';
import { crearAtropos } from './atropos/atropos.js';

const VERSION = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;
const registro = crearRegistro(RUTA_REGISTRO);
setInterval(() => registro.vaciar(), 60_000).unref();   // los rechazos de autenticación se escriben una vez por minuto
const almacen = crearAlmacen(RUTA_DISPOSITIVOS, {
  avisar: (m) => { console.warn('Aviso: ' + m); registro.anotar({ tipo: 'almacen', detalle: m, resultado: 'aviso' }); }
});
const tokenHooks = process.env.LASMOIRAS_HOOK_TOKEN || '';
if (!tokenHooks) console.warn('Aviso: LASMOIRAS_HOOK_TOKEN no está definido; los hooks de Claude Code serán rechazados.');

const emparejador = crearEmparejador({
  dispositivosAdb: () => seriesAdb(rutaAdb()),
  abrirVentana,
  guardarDispositivo: (d) => {
    const { protegido } = almacen.agregar(d);
    registro.anotar({ tipo: 'emparejamiento', dispositivo: d.id, detalle: `${d.nombre} (${d.serie ?? 'sin serie'})`, resultado: protegido ? 'permitido' : 'permitido-sin-acl' });
  }
});

const muestreador = process.env.LASMOIRAS_SIN_MUESTREO === '1' ? { ultimo: () => null, detener() {} }
  : crearMuestreador({ avisar: (m) => registro.anotar({ tipo: 'metricas', detalle: m, resultado: 'aviso' }) });
const estadoPC = crearEstadoPC({ muestreo: muestreador.ultimo });
// W3 (FR-013): cada muestra de FR-002 entra al anillo de 300 (10 min)
const historial = crearHistorial();
const muestrear = async () => { await estadoPC.actualizar(); const p = estadoPC.pc(); historial.agregar({ ts: Date.now(), cpu: p.cpu, ram: p.ram, gpu: p.gpu, red: p.red }); };
muestrear();
setInterval(() => { muestrear(); }, 2000).unref();
// W5 (FR-015): open-meteo solo si un teléfono habló en los últimos 60 s (widgets-v1 §1)
let ultimoContacto = 0;
try { asegurarConfigWidgets({ ruta: RUTA_WIDGETS }); } catch (e) { registro.anotar({ tipo: 'widgets', detalle: 'no se pudo crear widgets.json: ' + e.message, resultado: 'aviso' }); }
const clima = crearClima({
  config: () => leerConfigClima(RUTA_WIDGETS),
  obtener: process.env.LASMOIRAS_SIN_INTERNET === '1' ? async () => { throw new Error('sin internet (prueba)'); } : (u) => obtenerJson(u),
  activo: () => Date.now() - ultimoContacto < 60_000
});
setInterval(() => { clima.tick(); }, 60_000).unref();
const widgets = {
  historial: historial.lista, clima: clima.dato,
  cuotas: () => leerCuotas(RUTA_CUOTAS),   // W1 (FR-011): lo escribe pc/linea-estado.mjs
  detalle: (id) => { const r = sesiones.transcriptDe(id); return r ? detalleSeguro(r) : null; }   // W2 (FR-012); R10-9
};
const alContacto = () => { const antes = ultimoContacto; ultimoContacto = Date.now(); if (Date.now() - antes >= 60_000) clima.tick(); };
const sesiones = crearSesiones({ validarRuta: (r) => rutaTranscriptValida(r) });   // W2: transcript confinado a .claude\projects
const estado = () => ({ pc: estadoPC.pc(), sesiones: sesiones.lista() });
const atropos = crearAtropos({ registro });   // permisos: el servidor le pasa los hooks y la decisión del teléfono
const alHook = (evento, cuerpo) => { sesiones.alHook(evento, cuerpo); return null; };
// Botonera (FR-007): catálogo de %LOCALAPPDATA%, ayudante de teclas/micrófono permanente, programas sin shell
const avisoAcciones = (m) => registro.anotar({ tipo: 'acciones', detalle: m, resultado: 'aviso' });
const catalogo = crearCatalogo({ ruta: RUTA_ACCIONES, avisar: avisoAcciones });
const ayudante = process.env.LASMOIRAS_SIN_AYUDANTE === '1' ? { orden: async () => null, micSilenciado: () => null, detener() {} }
  : crearAyudante({ avisar: avisoAcciones });
// W6 (FR-016): lo que suena en la PC, por el mismo ayudante, cada 2 s y solo con un teléfono activo
const multimedia = crearMultimedia({ ayudante, activo: () => Date.now() - ultimoContacto < 60_000 });
setInterval(() => { multimedia.tick(); }, 2000).unref();
widgets.multimedia = multimedia.dato;
// W4 (FR-014, T-25): procesos por un ayudante propio (se lanza con el primer pedido), cada 5 s y solo con teléfono activo
const ayudanteProcesos = process.env.LASMOIRAS_SIN_AYUDANTE === '1' ? { orden: async () => null, detener() {} }
  : crearAyudante({ args: ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', SCRIPT_PROCESOS], plazoMs: 10_000, sondeoMs: 0, avisar: (m) => registro.anotar({ tipo: 'proceso', detalle: m, resultado: 'aviso' }) });
const procesos = crearProcesos({ ayudante: ayudanteProcesos, activo: () => Date.now() - ultimoContacto < 60_000, pidPropio: process.pid, registro });
setInterval(() => { procesos.tick(); }, 5000).unref();
widgets.procesos = procesos.dato;
widgets.cerrarProceso = procesos.cerrar;
widgets.procesosTodos = procesos.todos;
// M-1 (integridad-v1): lo que ejecuta programas vale solo con su huella HMAC confirmada en la PC
const clave = crearClave({ ruta: RUTA_CLAVE, avisar: (m) => { console.warn('Aviso: ' + m); registro.anotar({ tipo: 'integridad', detalle: m, resultado: 'aviso' }); } });
const acciones = crearAcciones({
  catalogo: catalogo.lista, lanzar: lanzarDesprendido, ayudante, registro, explorer: EXPLORER,
  confirmacion: {
    huellaDe: (a) => { const p = partesAccion(a); return p ? huella(clave, p) : null; },
    confirmados: crearHuellas({ ruta: RUTA_ACCIONES_CONFIRMADAS }),
    abrirVentana: abrirVentanaAccion
  }
});
const panel = crearPanel({ ruta: RUTA_PANEL, catalogo: catalogo.lista, registro });   // FR-010
const logos = crearLogos({ catalogo: catalogo.lista });   // panel-v1 §5
// Desarrollos en curso (FR-008, desarrollos-v1): programas resueltos en la PC; servidores solo registrados y confirmados aquí
const avisoDes = (m) => registro.anotar({ tipo: 'desarrollos', detalle: m, resultado: 'aviso' });
const instalados = atajosPanel();
const atajoClaude = instalados.find((a) => a.id === 'claude');
const tuneles = crearTuneles({
  crearVigia: (puerto) => crearVigiaReverse({
    puerto, series: () => seriesAdb(rutaAdb()), ejecutar: ejecutarAdb(rutaAdb()),
    quitar: (args) => spawnSync(rutaAdb(), args, { shell: false, stdio: 'ignore', timeout: 5000, windowsHide: true }).status,
    avisar: (m) => registro.anotar({ tipo: 'adb', detalle: `${m} (servidor ${puerto})`, resultado: 'info' })
  })
});
const servidoresCfg = crearServidores({ ruta: RUTA_SERVIDORES, puertoCloto: PUERTO, avisar: avisoDes });
// Tanda 10d (widgets-v1 §5c): sitios y pendientes cada 30 s, GitHub cada 5 min; solo con teléfono activo
const conTelefono = () => Date.now() - ultimoContacto < 60_000;
const enCurso = () => listarDesarrollos(RAIZ_DESARROLLOS);
const sitios = crearSitios({ servidores: servidoresCfg.lista, web: () => (process.env.LASMOIRAS_SIN_INTERNET === '1' ? [] : leerSitios(RUTA_WIDGETS)), puertoAbierto, activo: conTelefono });
const github = crearGithub({ listar: enCurso, activo: conTelefono });
const pendientes = crearPendientes({ listar: enCurso, activo: conTelefono });
setInterval(() => { sitios.tick(); github.tick(); pendientes.tick(); }, 5_000).unref();
widgets.sitios = sitios.dato; widgets.github = github.dato; widgets.pendientes = pendientes.dato;
const desarrollos = crearDesarrollos({
  raiz: RAIZ_DESARROLLOS,
  servidores: servidoresCfg.lista,
  confirmados: crearHuellas({ ruta: RUTA_CONFIRMADOS }),
  huellaDe: (id, carpeta, s) => huellaServidor(clave, id, carpeta, s),
  programas: { wt: atajoClaude?.programa ?? null, claude: atajoClaude?.argumentos.at(-1) ?? null, vscode: instalados.find((a) => a.id === 'vscode')?.programa ?? null },
  lanzar: lanzarDesprendido,
  lanzarServidor: (exe, args, { cwd, id }) => lanzarServidor(exe, args, { cwd, log: join(CARPETA_LOGS_SERVIDORES, id + '.log') }),
  puertoAbierto, abrirVentana: abrirVentanaServidor,
  tunel: process.env.LASMOIRAS_SIN_ADB === '1' ? { asegurar() {}, quitar() {}, cerrar() {} } : tuneles,
  registro
});
// Al cerrar se quita el túnel (adb reverse --remove) para no dejar el puerto del teléfono apuntando a la PC.
let vigia = null;
function cerrarTodo() {
  atropos.cerrarTodo();   // los hooks abiertos reciben respuesta vacía: la terminal decide (BR-004)
  muestreador.detener();
  ayudante.detener();
  ayudanteProcesos.detener();
  vigia?.cerrar();
  tuneles.cerrar();   // también los túneles de servidores (desarrollos-v1 §3)
  registro.vaciar();
}
process.on('SIGINT', () => { cerrarTodo(); process.exit(0); });
process.on('SIGTERM', () => { cerrarTodo(); process.exit(0); });
process.on('exit', cerrarTodo);

const srv = crearServidor({ dispositivos: almacen.listar, tokenHooks, registro, estado, alHook, atropos, acciones, panel, logos, desarrollos, widgets, alContacto, version: VERSION, emparejador });
srv.on('error', (e) => { console.error(e.code === 'EADDRINUSE' ? `El puerto ${PUERTO} está ocupado.` : e.message); process.exit(1); });
srv.listen(PUERTO, '127.0.0.1', () => {
  registro.anotar({ tipo: 'arranque', detalle: `v${VERSION} en 127.0.0.1:${PUERTO}`, resultado: 'ok' });
  console.log(`Cloto v${VERSION} escuchando en http://127.0.0.1:${PUERTO}`);
  if (process.env.LASMOIRAS_SIN_ADB !== '1') {
    vigia = crearVigiaReverse({
      puerto: PUERTO,
      series: () => seriesAdb(rutaAdb()),
      ejecutar: ejecutarAdb(rutaAdb()),
      quitar: (args) => spawnSync(rutaAdb(), args, { shell: false, stdio: 'ignore', timeout: 5000, windowsHide: true }).status,
      avisar: (m) => { console.log(m); registro.anotar({ tipo: 'adb', detalle: m, resultado: 'info' }); }
    });
    vigia.iniciar();
    // Si Android mata a Láquesis (p. ej. al actualizar el WebView), Cloto la vuelve a abrir.
    const adbSalida = accionesAdb(ejecutarAdbSalida(rutaAdb()));
    crearRelanzador({
      series: () => seriesAdb(rutaAdb()),
      vive: adbSalida.vive,
      lanzar: adbSalida.lanzar,
      avisar: (m) => { console.log(m); registro.anotar({ tipo: 'adb', detalle: m, resultado: 'info' }); }
    }).iniciar();
  }
});
