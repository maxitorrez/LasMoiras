// Piezas de la PC para los servidores de proyectos (desarrollos-v1 §3): sondeo de puerto, lanzador desprendido,
// ventana VEN-002 (confirmación del comando en la PC) y un túnel adb por puerto listo.
import { connect } from 'node:net';
import { spawn } from 'node:child_process';
import { openSync, closeSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT = fileURLToPath(new URL('./dialogo-servidor.ps1', import.meta.url));

/** ¿Algo acepta conexiones en 127.0.0.1:puerto? */
export function puertoAbierto(puerto, plazoMs = 500) {
  return new Promise((resolve) => {
    const s = connect({ host: '127.0.0.1', port: puerto });
    const fin = (v) => { s.destroy(); resolve(v); };
    s.setTimeout(plazoMs, () => fin(false));
    s.once('connect', () => fin(true));
    s.once('error', () => fin(false));
  });
}

/**
 * Lanza el servidor sin shell, desprendido y sin ventana, en la carpeta del proyecto. La salida va a `log`,
 * que se trunca en cada lanzamiento (tope práctico: el registro de una sola corrida).
 */
export function lanzarServidor(exe, args, { cwd, log }) {
  return new Promise((resolve) => {
    let fd;
    try { mkdirSync(dirname(log), { recursive: true }); fd = openSync(log, 'w'); } catch (e) { return resolve({ ok: false, motivo: 'no se pudo abrir el registro' }); }
    let p;
    try { p = spawn(exe, args, { cwd, shell: false, detached: true, windowsHide: true, stdio: ['ignore', fd, fd] }); }
    catch (e) { closeSync(fd); return resolve({ ok: false, motivo: e.code ?? 'no se pudo lanzar' }); }
    const salidas = []; let codigo;
    p.once('exit', (c) => { codigo = c ?? -1; for (const cb of salidas) cb(codigo); });
    p.once('spawn', () => { closeSync(fd); p.unref(); resolve({ ok: true, alSalir: (cb) => (codigo === undefined ? salidas.push(cb) : cb(codigo)) }); });
    p.once('error', (e) => { try { closeSync(fd); } catch { /* ya cerrado */ } resolve({ ok: false, motivo: e.code === 'ENOENT' ? 'el programa no existe' : (e.code ?? 'no se pudo lanzar') }); });
  });
}

export function argumentosVentanaServidor({ id, carpeta, programa, argumentos, puerto, plazoS = 120 }) {
  return {
    comando: 'powershell.exe',
    argumentos: ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-STA', '-File', SCRIPT],
    opciones: {
      shell: false, windowsHide: false,
      env: { ...process.env, MOIRAS_PROYECTO: id, MOIRAS_CARPETA: carpeta, MOIRAS_COMANDO: JSON.stringify([programa, ...argumentos]), MOIRAS_PUERTO: String(puerto), MOIRAS_PLAZO: String(plazoS) }
    }
  };
}

/** Abre VEN-002. `termino` resuelve 'permitir' solo si el Señor tocó «Permitir»; cualquier otra cosa es 'cancelar' o 'vencido'. */
export function abrirVentanaServidor(datos, { lanzar = spawn } = {}) {
  const { comando, argumentos, opciones } = argumentosVentanaServidor(datos);
  let salida = '';
  const termino = new Promise((resolve) => {
    let p;
    try { p = lanzar(comando, argumentos, { ...opciones, stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return resolve('cancelar'); }
    p.stdout.on('data', (c) => { salida += c; });
    p.on('error', () => resolve('cancelar'));
    p.on('exit', () => { const s = salida.trim(); resolve(s === 'permitir' ? 'permitir' : s === 'vencido' ? 'vencido' : 'cancelar'); });
  });
  return { termino };
}

/** Un vigía `adb reverse` por puerto de servidor listo; se cierran todos al apagar Cloto. */
export function crearTuneles({ crearVigia }) {
  const vigias = new Map();
  return {
    asegurar(puerto) {
      if (vigias.has(puerto)) return;
      const v = crearVigia(puerto); vigias.set(puerto, v); v.iniciar();
    },
    cerrar() { for (const v of vigias.values()) { try { v.cerrar(); } catch { /* adb no está */ } } }
  };
}
