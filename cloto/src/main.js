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
import { crearPanel } from './acciones/panel.js';
import { crearLogos } from './acciones/logos.js';
import { crearCatalogo, atajosPanel } from './acciones/catalogo.js';
import { join } from 'node:path';
import { crearDesarrollos } from './desarrollos/desarrollos.js';
import { crearServidores, huellaServidor } from './desarrollos/servidores.js';
import { puertoAbierto, lanzarServidor, abrirVentanaServidor, abrirVentanaAccion, crearTuneles } from './desarrollos/pc.js';
import { crearAyudante, lanzarDesprendido } from './acciones/ayudante.js';
import { crearAcciones, partesAccion } from './acciones/acciones.js';
import { crearVigiaReverse, ejecutarAdb } from './adb/reverso.js';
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
estadoPC.actualizar();
setInterval(() => { estadoPC.actualizar(); }, 2000).unref();
const sesiones = crearSesiones();
const estado = () => ({ pc: estadoPC.pc(), sesiones: sesiones.lista() });
const atropos = crearAtropos({ registro });   // permisos: el servidor le pasa los hooks y la decisión del teléfono
const alHook = (evento, cuerpo) => { sesiones.alHook(evento, cuerpo); return null; };
// Botonera (FR-007): catálogo de %LOCALAPPDATA%, ayudante de teclas/micrófono permanente, programas sin shell
const avisoAcciones = (m) => registro.anotar({ tipo: 'acciones', detalle: m, resultado: 'aviso' });
const catalogo = crearCatalogo({ ruta: RUTA_ACCIONES, avisar: avisoAcciones });
const ayudante = process.env.LASMOIRAS_SIN_AYUDANTE === '1' ? { orden: async () => null, micSilenciado: () => null, detener() {} }
  : crearAyudante({ avisar: avisoAcciones });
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
const desarrollos = crearDesarrollos({
  raiz: RAIZ_DESARROLLOS,
  servidores: crearServidores({ ruta: RUTA_SERVIDORES, puertoCloto: PUERTO, avisar: avisoDes }).lista,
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
  vigia?.cerrar();
  tuneles.cerrar();   // también los túneles de servidores (desarrollos-v1 §3)
  registro.vaciar();
}
process.on('SIGINT', () => { cerrarTodo(); process.exit(0); });
process.on('SIGTERM', () => { cerrarTodo(); process.exit(0); });
process.on('exit', cerrarTodo);

const srv = crearServidor({ dispositivos: almacen.listar, tokenHooks, registro, estado, alHook, atropos, acciones, panel, logos, desarrollos, version: VERSION, emparejador });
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
  }
});
