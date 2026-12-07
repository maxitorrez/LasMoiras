// Ventana de confirmación en Windows (VEN-001). El script es fijo; los datos van por variables de entorno.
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

/** Abre la ventana y resuelve 'permitir' o 'rechazar' (cerrar, vencer o fallar = rechazar). */
export function confirmarEnPC(datos) {
  const { comando, argumentos, opciones } = argumentosDialogo(datos);
  return new Promise((resolve) => {
    let salida = '';
    const p = spawn(comando, argumentos, { ...opciones, stdio: ['ignore', 'pipe', 'ignore'] });
    p.stdout.on('data', (c) => { salida += c; });
    p.on('error', () => resolve('rechazar'));
    p.on('exit', () => resolve(salida.trim() === 'permitir' ? 'permitir' : 'rechazar'));
  });
}

/** Series de los teléfonos conectados por adb (estado «device»). */
export async function seriesAdb(adb = process.env.LASMOIRAS_ADB || 'adb') {
  const r = spawnSync(adb, ['devices'], { shell: false, encoding: 'utf8', timeout: 5000 });
  if (r.status !== 0 || !r.stdout) return [];
  return r.stdout.split(/\r?\n/).slice(1).map((l) => l.trim().split(/\s+/)).filter((c) => c[1] === 'device').map((c) => c[0]);
}
