// Túnel USB: el teléfono habla con 127.0.0.1:5330 de la PC a través de `adb reverse`.
import { spawn } from 'node:child_process';

export function argumentosReverse(serie, puerto) {
  if (typeof serie !== 'string' || !/^[A-Za-z0-9._:-]{1,64}$/.test(serie)) throw new Error('serie inválida');
  const p = `tcp:${Number(puerto)}`;
  return ['-s', serie, 'reverse', p, p];
}

/** Quita el túnel al cerrar Cloto: no queda un puerto del teléfono apuntando a la PC. */
export function argumentosQuitar(serie, puerto) {
  argumentosReverse(serie, puerto);   // misma validación de la serie
  return ['-s', serie, 'reverse', '--remove', `tcp:${Number(puerto)}`];
}

/** Ejecuta adb sin shell y devuelve el código de salida. */
export function ejecutarAdb(adb) {
  return (args) => new Promise((resolve) => {
    const p = spawn(adb, args, { shell: false, stdio: 'ignore', windowsHide: true });
    p.on('error', () => resolve(-1));
    p.on('exit', (c) => resolve(c ?? -1));
  });
}

export function crearVigiaReverse({ puerto, series, ejecutar, quitar = () => 0, avisar = () => {} }) {
  let conectados = new Set();
  let cerrado = false;
  return {
    /** Síncrono (sirve dentro de process.on('exit')): quita el túnel de cada teléfono con túnel abierto. */
    cerrar() {
      if (cerrado) return;
      cerrado = true;
      for (const s of conectados) {
        try { quitar(argumentosQuitar(s, puerto)); } catch { /* adb no está o falló: no se puede hacer más */ }
      }
      conectados = new Set();
    },
    async vuelta() {
      if (cerrado) return;
      const ahora = new Set(await series().catch(() => []));
      for (const s of ahora) {
        if (cerrado) return;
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
