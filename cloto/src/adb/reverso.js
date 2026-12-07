// Túnel USB: el teléfono habla con 127.0.0.1:5330 de la PC a través de `adb reverse`.
import { spawn } from 'node:child_process';

export function argumentosReverse(serie, puerto) {
  if (typeof serie !== 'string' || !/^[A-Za-z0-9._:-]{1,64}$/.test(serie)) throw new Error('serie inválida');
  const p = `tcp:${Number(puerto)}`;
  return ['-s', serie, 'reverse', p, p];
}

/** Ejecuta adb sin shell y devuelve el código de salida. */
export function ejecutarAdb(adb) {
  return (args) => new Promise((resolve) => {
    const p = spawn(adb, args, { shell: false, stdio: 'ignore', windowsHide: true });
    p.on('error', () => resolve(-1));
    p.on('exit', (c) => resolve(c ?? -1));
  });
}

export function crearVigiaReverse({ puerto, series, ejecutar, avisar = () => {} }) {
  let conectados = new Set();
  return {
    async vuelta() {
      const ahora = new Set(await series().catch(() => []));
      for (const s of ahora) {
        let ok = false;
        try { ok = (await ejecutar(argumentosReverse(s, puerto))) === 0; } catch { ok = false; }
        if (!ok) { avisar(`no se pudo abrir el túnel: ${s}`); ahora.delete(s); continue; }
        if (!conectados.has(s)) avisar(`túnel listo: ${s}`);
      }
      for (const s of conectados) if (!ahora.has(s)) avisar(`teléfono desconectado: ${s}`);
      conectados = ahora;
    },
    iniciar(cadaMs = 5000) {
      const t = setInterval(() => { this.vuelta(); }, cadaMs);
      t.unref();
      this.vuelta();
      return () => clearInterval(t);
    }
  };
}
