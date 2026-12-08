// Ayudante por líneas (acciones-v1 §2): un proceso permanente recibe una orden fija por línea y contesta una línea JSON.
// Las órdenes van en serie; sin respuesta en el plazo se mata el proceso (para no desfasar respuestas) y se relanza en la siguiente.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const SCRIPT_AYUDANTE = fileURLToPath(new URL('./teclado-audio.ps1', import.meta.url));
export const ARGS_AYUDANTE = ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', SCRIPT_AYUDANTE];

export function crearAyudante({ exe = 'powershell.exe', args = ARGS_AYUDANTE, plazoMs = 3000, sondeoMs = 2000, avisar = () => {} } = {}) {
  let proc = null; let resto = ''; let esperando = null;   // esperando: (linea|null) => void
  let cola = Promise.resolve(); let parar = false; let mic = null;

  function lanzar() {
    const p = spawn(exe, args, { shell: false, windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
    resto = '';
    p.stdout.setEncoding('utf8');
    // Los eventos de un proceso ya reemplazado (vencido y matado) no tocan la orden del proceso nuevo
    p.stdout.on('data', (c) => {
      if (proc !== p) return;
      const lineas = (resto + c).split(/\r?\n/); resto = lineas.pop();
      for (const l of lineas) if (l.trim() && esperando) { const f = esperando; esperando = null; f(l.trim()); }
    });
    p.on('exit', () => {
      if (proc !== p) return;
      proc = null;
      if (esperando) { const f = esperando; esperando = null; f(null); }
    });
    p.on('error', () => {});
    p.stdin.on('error', () => {});
    proc = p;
  }

  function matar() { const p = proc; proc = null; p?.kill(); }

  function una(orden) {
    return new Promise((resolve) => {
      if (parar) return resolve(null);
      if (!proc) lanzar();
      const p = proc;
      const reloj = setTimeout(() => {
        if (esperando) { esperando = null; avisar('el ayudante no respondió: se relanza'); if (proc === p) matar(); resolve(null); }
      }, plazoMs);
      esperando = (linea) => {
        clearTimeout(reloj);
        let r = null;
        try { r = linea === null ? null : JSON.parse(linea); } catch { r = null; }
        if (r && typeof r.silenciado === 'boolean' && (orden === 'mic estado' || orden === 'mic alternar')) mic = r.silenciado;
        resolve(r && typeof r === 'object' ? r : null);
      };
      p.stdin.write(orden + '\n');
    });
  }

  /** Manda una orden (una sola línea) y devuelve el JSON de respuesta, o null si no hubo. */
  function orden(texto) {
    if (typeof texto !== 'string' || /[\r\n]/.test(texto)) return Promise.resolve(null);
    const r = cola.then(() => una(texto));
    cola = r.catch(() => null);
    return r;
  }

  const sondeo = sondeoMs > 0 ? setInterval(() => { orden('mic estado'); }, sondeoMs) : null;
  sondeo?.unref();
  if (sondeoMs > 0) orden('mic estado');

  return {
    orden,
    micSilenciado: () => mic,
    detener() { parar = true; if (sondeo) clearInterval(sondeo); matar(); }
  };
}

/** Lanza un programa sin shell y desprendido de Cloto. Éxito = el proceso arrancó. */
export function lanzarDesprendido(exe, args) {
  return new Promise((resolve) => {
    let p;
    try { p = spawn(exe, args, { shell: false, detached: true, stdio: 'ignore', windowsHide: false }); }
    catch (e) { return resolve({ ok: false, motivo: e.code ?? 'no se pudo abrir' }); }
    p.once('spawn', () => { p.unref(); resolve({ ok: true }); });
    p.once('error', (e) => resolve({ ok: false, motivo: e.code === 'ENOENT' ? 'ENOENT: el programa no existe' : (e.code ?? 'no se pudo abrir') }));
  });
}
