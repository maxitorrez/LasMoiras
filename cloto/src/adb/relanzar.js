// Relanzador de Láquesis (decisión del Señor 2026-12-21): si la app muere en un teléfono
// conectado (p. ej. Android la mata al actualizar el WebView del sistema), Cloto la vuelve a
// abrir por adb. Solo mira si el proceso vive: no le roba el foco a otra app que el Señor abrió.
import { spawn } from 'node:child_process';
import { argumentosReverse } from './reverso.js';

export const PAQUETE = 'ar.torres.moiras';
const ACTIVIDAD = `${PAQUETE}/.MainActivity`;

function validarSerie(serie) { argumentosReverse(serie, 0); }

export function argumentosVive(serie) {
  validarSerie(serie);
  return ['-s', serie, 'shell', 'pidof', PAQUETE];
}

export function argumentosLanzar(serie) {
  validarSerie(serie);
  return ['-s', serie, 'shell', 'am', 'start', '-n', ACTIVIDAD];
}

/** Ejecuta adb sin shell; devuelve { codigo, salida } (salida recortada a 4 KiB). */
export function ejecutarAdbSalida(adb, plazoMs = 10_000) {
  return (args) => new Promise((resolve) => {
    let salida = '';
    const p = spawn(adb, args, { shell: false, stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true });
    const t = setTimeout(() => p.kill(), plazoMs);
    p.stdout.on('data', (d) => { if (salida.length < 4096) salida += d; });
    p.on('error', () => { clearTimeout(t); resolve({ codigo: -1, salida: '' }); });
    p.on('exit', (c) => { clearTimeout(t); resolve({ codigo: c ?? -1, salida }); });
  });
}

/** vive/lanzar reales sobre un ejecutor de adb con salida. */
export function accionesAdb(ejecutar) {
  return {
    vive: async (s) => {
      const r = await ejecutar(argumentosVive(s));
      if (r.codigo === 0) return /\d/.test(r.salida);
      if (r.codigo === 1) return false;            // pidof: no hay proceso
      throw new Error(`adb ${r.codigo}`);           // teléfono caído u otro error: no decidir
    },
    lanzar: async (s) => {
      const r = await ejecutar(argumentosLanzar(s));
      return /Error/.test(r.salida) ? 1 : r.codigo;   // am start sale 0 aun con «Error: Activity class … does not exist»
    }
  };
}

export function crearRelanzador({ series, vive, lanzar, avisar = () => {}, ahora = Date.now, esperaMs = 60_000 }) {
  const ultimoIntento = new Map();
  const fallando = new Set();
  return {
    async vuelta() {
      const lista = await series().catch(() => []);
      for (const s of lista) {
        let viva;
        try { viva = await vive(s); } catch { continue; }
        if (viva) { fallando.delete(s); continue; }
        const previo = ultimoIntento.get(s);
        if (previo !== undefined && ahora() - previo < esperaMs) continue;
        ultimoIntento.set(s, ahora());
        let codigo;
        try { codigo = await lanzar(s); } catch { codigo = -1; }
        if (codigo === 0) { fallando.delete(s); avisar(`Láquesis relanzada: ${s}`); }
        else if (!fallando.has(s)) { fallando.add(s); avisar(`no se pudo relanzar Láquesis: ${s}`); }
      }
    },
    iniciar(cadaMs = 15_000) {
      const t = setInterval(() => { this.vuelta(); }, cadaMs);
      t.unref();
      return () => clearInterval(t);
    }
  };
}
