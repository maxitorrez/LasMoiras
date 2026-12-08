// Ventana de la PC (VEN-001): muestra el código para escribirlo en el teléfono. El script es fijo; los datos van
// por variables de entorno. No aprueba nada: solo se cancela o se vence, y Node la cierra al confirmarse.
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SCRIPT = fileURLToPath(new URL('./dialogo-emparejar.ps1', import.meta.url));

export function argumentosDialogo({ nombre, codigo, series, plazoS }) {
  return {
    comando: 'powershell.exe',
    argumentos: ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-STA', '-File', SCRIPT],
    opciones: {
      shell: false,
      windowsHide: false,
      env: { ...process.env, MOIRAS_NOMBRE: nombre, MOIRAS_CODIGO: codigo, MOIRAS_SERIES: series.join(','), MOIRAS_PLAZO: String(plazoS) }
    }
  };
}

/**
 * Abre la ventana. `termino` resuelve 'cancelar' (botón, cerrar o fallo), 'vencido' (se agotó el plazo)
 * o 'cerrada' (la cerró Node con cerrar(), matando el proceso que lanzó).
 */
export function abrirVentana(datos, { lanzar = spawn } = {}) {
  const { comando, argumentos, opciones } = argumentosDialogo(datos);
  let salida = ''; let cerradaPorNodo = false;
  const p = lanzar(comando, argumentos, { ...opciones, stdio: ['ignore', 'pipe', 'ignore'] });
  const termino = new Promise((resolve) => {
    p.stdout.on('data', (c) => { salida += c; });
    p.on('error', () => resolve('cancelar'));
    p.on('exit', () => resolve(cerradaPorNodo ? 'cerrada' : (salida.trim() === 'vencido' ? 'vencido' : 'cancelar')));
  });
  return {
    termino,
    cerrar() {
      if (cerradaPorNodo) return;
      cerradaPorNodo = true;
      try { p.kill(); } catch { /* ya terminó */ }
    }
  };
}

/** Series de los teléfonos conectados por adb (estado «device»). */
export async function seriesAdb(adb = process.env.LASMOIRAS_ADB || 'adb') {
  const r = spawnSync(adb, ['devices'], { shell: false, encoding: 'utf8', timeout: 5000 });
  if (r.status !== 0 || !r.stdout) return [];
  return r.stdout.split(/\r?\n/).slice(1).map((l) => l.trim().split(/\s+/)).filter((c) => c[1] === 'device').map((c) => c[0]);
}
