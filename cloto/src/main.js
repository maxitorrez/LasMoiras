// Arranque de Cloto. Siempre en 127.0.0.1; puerto 5330 (ADR-008).
import { readFileSync } from 'node:fs';
import { crearServidor } from './http/servidor.js';
import { crearRegistro } from './registro/registro.js';
import { crearAlmacen } from './almacen/dispositivos.js';
import { crearEmparejador } from './emparejamiento/emparejamiento.js';
import { confirmarEnPC, seriesAdb } from './emparejamiento/dialogo-pc.js';
import { PUERTO, RUTA_DISPOSITIVOS, RUTA_REGISTRO, rutaAdb } from './config.js';
import { crearVigiaReverse, ejecutarAdb } from './adb/reverso.js';
import { crearEstadoPC } from './metricas/estado-pc.js';
import { crearMuestreador } from './metricas/muestreador.js';

const VERSION = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;
const registro = crearRegistro(RUTA_REGISTRO);
const almacen = crearAlmacen(RUTA_DISPOSITIVOS);
const tokenHooks = process.env.LASMOIRAS_HOOK_TOKEN || '';
if (!tokenHooks) console.warn('Aviso: LASMOIRAS_HOOK_TOKEN no está definido; los hooks de Claude Code serán rechazados.');

const emparejador = crearEmparejador({
  dispositivosAdb: () => seriesAdb(rutaAdb()),
  confirmar: confirmarEnPC,
  guardarDispositivo: (d) => {
    almacen.agregar(d);
    registro.anotar({ tipo: 'emparejamiento', dispositivo: d.id, detalle: `${d.nombre} (${d.serie ?? 'sin serie'})`, resultado: 'permitido' });
  }
});

const muestreador = process.env.LASMOIRAS_SIN_MUESTREO === '1' ? { ultimo: () => null, detener() {} }
  : crearMuestreador({ avisar: (m) => registro.anotar({ tipo: 'metricas', detalle: m, resultado: 'aviso' }) });
const estadoPC = crearEstadoPC({ muestreo: muestreador.ultimo });
estadoPC.actualizar();
setInterval(() => { estadoPC.actualizar(); }, 2000).unref();
const estado = () => ({ pc: estadoPC.pc() });
process.on('SIGINT', () => { muestreador.detener(); process.exit(0); });
process.on('SIGTERM', () => { muestreador.detener(); process.exit(0); });
process.on('exit', () => muestreador.detener());

const srv = crearServidor({ dispositivos: almacen.listar, tokenHooks, registro, estado, version: VERSION, emparejador });
srv.on('error', (e) => { console.error(e.code === 'EADDRINUSE' ? `El puerto ${PUERTO} está ocupado.` : e.message); process.exit(1); });
srv.listen(PUERTO, '127.0.0.1', () => {
  registro.anotar({ tipo: 'arranque', detalle: `v${VERSION} en 127.0.0.1:${PUERTO}`, resultado: 'ok' });
  console.log(`Cloto v${VERSION} escuchando en http://127.0.0.1:${PUERTO}`);
  if (process.env.LASMOIRAS_SIN_ADB !== '1') {
    crearVigiaReverse({
      puerto: PUERTO,
      series: () => seriesAdb(rutaAdb()),
      ejecutar: ejecutarAdb(rutaAdb()),
      avisar: (m) => { console.log(m); registro.anotar({ tipo: 'adb', detalle: m, resultado: 'info' }); }
    }).iniciar();
  }
});
