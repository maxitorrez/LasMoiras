// Lanza el muestreador de PowerShell (sin shell) y guarda la última lectura válida. Se relanza si muere.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { leerLineaMuestreo } from './metricas.js';

const SCRIPT = fileURLToPath(new URL('./muestreador.ps1', import.meta.url));

export function crearMuestreador({ avisar = () => {} } = {}) {
  let ultimo = null; let hora = 0; let proc = null; let parar = false;

  function lanzar() {
    if (parar) return;
    proc = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', SCRIPT],
      { shell: false, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'], env: { ...process.env, MOIRAS_PADRE: String(process.pid) } });
    let resto = '';
    proc.stdout.setEncoding('utf8');
    proc.stdout.on('data', (c) => {
      const lineas = (resto + c).split(/\r?\n/); resto = lineas.pop();
      for (const l of lineas) { const m = leerLineaMuestreo(l.trim()); if (m) { ultimo = m; hora = Date.now(); } }
    });
    proc.on('exit', () => { if (!parar) { avisar('muestreador caído: se relanza en 5 s'); setTimeout(lanzar, 5000).unref(); } });
    proc.on('error', () => {});
  }
  lanzar();

  return {
    // Una lectura de más de 10 s es vieja: mejor «–» que un dato falso
    ultimo: () => (Date.now() - hora < 10_000 ? ultimo : null),
    detener: () => { parar = true; proc?.kill(); }
  };
}
