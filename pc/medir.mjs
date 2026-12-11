// Las Moiras — medición de 24 h (paso 9 del backlog de E6): AC-022 (24 h sin intervención), umbral de memoria
// de BR-009 (app + renderizador del WebView en el teléfono) y CPU de Cloto en reposo (< 2 % de un hilo).
// Solo lee: Cloto por /api/v1/salud y sus procesos por CIM; el teléfono por adb (dumpsys). Sin capturas de
// pantalla (decisión del Señor, 2026-12-10): AC-022 se mide con salud + Láquesis en primer plano + renderizador vivo.
// Escribe solo en %LOCALAPPDATA%\LasMoiras\medicion\.
// Uso: node pc/medir.mjs [--horas 24] [--serie ZT322SDJS9] [--cada 60]
import { execFile } from 'node:child_process';
import { appendFileSync, writeFileSync, mkdirSync, existsSync, readFileSync, unlinkSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const COLUMNAS = ['hora', 'salud', 'enFrente', 'clotoMb', 'clotoCpu', 'ayudantesMb', 'appMb', 'rendererMb', 'bateria', 'tempC'];
export const CABECERA = COLUMNAS.join(',');
const r1 = (v) => Math.round(v * 10) / 10;
const r2 = (v) => Math.round(v * 100) / 100;

/** `dumpsys meminfo --package <app>` → PSS de la app y de su renderizador (sandboxed_process), en MB. */
export function interpretarMeminfo(texto) {
  let appMb = null; let rendererMb = null;
  const bloques = String(texto).split(/\*\* MEMINFO in pid /).slice(1);
  for (const b of bloques) {
    const nombre = /^\d+ \[([^\]]+)\]/.exec(b)?.[1] ?? '';
    const pss = /TOTAL PSS:\s+(\d+)/.exec(b)?.[1];
    if (pss === undefined) continue;
    const mb = r1(Number(pss) / 1024);
    if (nombre.includes('sandboxed_process')) rendererMb = r1((rendererMb ?? 0) + mb);
    else if (!nombre.includes(':')) appMb = mb;
  }
  return { appMb, rendererMb };
}

/** `dumpsys battery` → nivel (%) y temperatura (°C; Android la da en décimas). */
export function interpretarBateria(texto) {
  const n = /\blevel:\s*(\d+)/.exec(texto)?.[1];
  const t = /\btemperature:\s*(\d+)/.exec(texto)?.[1];
  return { bateria: n === undefined ? null : Number(n), tempC: t === undefined ? null : Number(t) / 10 };
}

/** `dumpsys window` → 1 si Láquesis tiene el foco, 0 si no, null sin respuesta (AC-022). */
export function interpretarFoco(texto) {
  const m = /mCurrentFocus=(.*)/.exec(String(texto));
  if (!m) return null;
  return /\sar\.torres\.moiras\//.test(m[1]) ? 1 : 0;
}

/** % de un hilo usado entre dos lecturas de tiempo de CPU (100 ns) y reloj (ms). */
export function cpuEntre(antes, ahora) {
  if (!antes || !ahora || ahora.cpu100ns < antes.cpu100ns || ahora.ts <= antes.ts) return null;
  return r2(((ahora.cpu100ns - antes.cpu100ns) / 10_000) / (ahora.ts - antes.ts) * 100);
}

function estadistica(valores, ts) {
  const v = valores.filter((x) => typeof x.y === 'number' && Number.isFinite(x.y));
  if (!v.length) return { n: 0 };
  const orden = v.map((x) => x.y).sort((a, b) => a - b);
  const p = (q) => orden[Math.max(0, Math.ceil(q * orden.length) - 1)];
  // Pendiente por mínimos cuadrados, en unidades por hora: una pérdida de memoria se ve como pendiente sostenida
  const xs = v.map((x) => x.t / 3_600_000); const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
  const my = v.reduce((a, x) => a + x.y, 0) / v.length;
  const den = xs.reduce((a, x) => a + (x - mx) ** 2, 0);
  const pend = den ? xs.reduce((a, x, i) => a + (x - mx) * (v[i].y - my), 0) / den : 0;
  return { n: v.length, min: r1(orden[0]), mediana: r1(p(0.5)), p95: r1(p(0.95)), max: r1(orden.at(-1)), pendientePorHora: r2(pend) };
}

/** Resumen por columna de las filas medidas. */
export function resumir(filas, columnas) {
  const ts = filas.map((f) => f.ts);
  const r = { muestras: filas.length, horas: filas.length ? r2((Math.max(...ts) - Math.min(...ts)) / 3_600_000) : 0 };
  for (const c of columnas) r[c] = estadistica(filas.map((f) => ({ t: f.ts, y: f[c] })), ts);
  return r;
}

export function filaCsv(f) {
  return COLUMNAS.map((c) => (f[c] === null || f[c] === undefined ? '' : String(f[c]).replace(/[,\r\n]/g, ' '))).join(',');
}

// ---------------- ejecución ----------------
const ejecutar = (exe, args, { encoding = 'utf8', plazo = 30_000 } = {}) => new Promise((resolve) => {
  execFile(exe, args, { shell: false, windowsHide: true, timeout: plazo, encoding, maxBuffer: 16 * 1024 * 1024 }, (err, stdout) => resolve(err ? null : stdout));
});

function rutaAdb() {
  const base = join(process.env.LOCALAPPDATA, 'Microsoft', 'WinGet', 'Packages');
  const d = readdirSync(base).find((x) => x.startsWith('Google.PlatformTools_'));
  return d ? join(base, d, 'platform-tools', 'adb.exe') : 'adb';
}

// Procesos de Cloto (node con cloto\src\main.js) y sus ayudantes PowerShell (scripts de cloto\src)
const CONSULTA_PROCESOS = "Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*\\Desarrollos\\LasMoiras\\cloto\\src\\*' } | " +
  "Select-Object ProcessId, Name, WorkingSetSize, UserModeTime, KernelModeTime | ConvertTo-Json -Compress";

async function leerProcesosPc() {
  const s = await ejecutar('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', CONSULTA_PROCESOS]);
  if (!s) return null;
  let a; try { a = JSON.parse(s); } catch { return null; }
  a = Array.isArray(a) ? a : [a];
  const node = a.filter((p) => /^node/i.test(p.Name));
  const ps = a.filter((p) => /^powershell/i.test(p.Name));
  const mb = (l) => r1(l.reduce((t, p) => t + Number(p.WorkingSetSize || 0), 0) / 1048576);
  return { clotoMb: node.length ? mb(node) : null, ayudantesMb: mb(ps), cpu100ns: node.reduce((t, p) => t + Number(p.UserModeTime || 0) + Number(p.KernelModeTime || 0), 0), pid: node[0]?.ProcessId ?? null };
}

async function salud() {
  try { const r = await fetch('http://127.0.0.1:5330/api/v1/salud', { signal: AbortSignal.timeout(3000) }); return r.ok ? 1 : 0; } catch { return 0; }
}

function argumento(nombre, porOmision) {
  const i = process.argv.indexOf('--' + nombre);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : porOmision;
}

async function principal() {
  const horas = Number(argumento('horas', '24'));
  const serie = argumento('serie', 'ZT322SDJS9');
  const cada = Number(argumento('cada', '60')) * 1000;
  if (!/^[A-Za-z0-9]{6,20}$/.test(serie) || !(horas > 0 && horas <= 48) || !(cada >= 10_000)) { console.error('argumentos inválidos'); process.exit(2); }
  const carpeta = join(process.env.LOCALAPPDATA, 'LasMoiras', 'medicion');
  mkdirSync(carpeta, { recursive: true });
  const cerrojo = join(carpeta, 'medir.lock');
  if (existsSync(cerrojo)) {
    const otro = Number(readFileSync(cerrojo, 'utf8'));
    try { process.kill(otro, 0); console.error(`ya hay una medición en curso (pid ${otro})`); process.exit(1); } catch { /* cerrojo viejo */ }
  }
  writeFileSync(cerrojo, String(process.pid));
  const sello = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 16);
  const csv = join(carpeta, `medicion-${sello}.csv`);
  const json = join(carpeta, `medicion-${sello}-resumen.json`);
  writeFileSync(csv, CABECERA + '\n');
  const adb = rutaAdb();
  const filas = []; let previo = null; const fin = Date.now() + horas * 3_600_000;
  const cerrar = () => { try { unlinkSync(cerrojo); } catch { /* ya no está */ } };
  process.on('exit', cerrar);

  while (Date.now() < fin) {
    const ts = Date.now();
    const [ok, pc, mem, bat, foco] = await Promise.all([
      salud(), leerProcesosPc(),
      ejecutar(adb, ['-s', serie, 'shell', 'dumpsys', 'meminfo', '--package', 'ar.torres.moiras']),
      ejecutar(adb, ['-s', serie, 'shell', 'dumpsys', 'battery']),
      ejecutar(adb, ['-s', serie, 'shell', 'dumpsys', 'window'])
    ]);
    const actual = pc ? { cpu100ns: pc.cpu100ns, ts, pid: pc.pid } : null;
    const f = {
      ts, hora: new Date(ts).toISOString(), salud: ok, enFrente: interpretarFoco(foco ?? ''),
      clotoMb: pc?.clotoMb ?? null, ayudantesMb: pc?.ayudantesMb ?? null,
      clotoCpu: previo && actual && previo.pid === actual.pid ? cpuEntre(previo, actual) : null,
      ...interpretarMeminfo(mem ?? ''), ...interpretarBateria(bat ?? '')
    };
    previo = actual;
    filas.push(f);
    appendFileSync(csv, filaCsv(f) + '\n');
    if (filas.length % 60 === 0) writeFileSync(json, JSON.stringify(resumir(filas, COLUMNAS.slice(1)), null, 2));
    await new Promise((r) => setTimeout(r, Math.max(1000, cada - (Date.now() - ts))));
  }
  writeFileSync(json, JSON.stringify({ ...resumir(filas, COLUMNAS.slice(1)), terminado: new Date().toISOString(), serie }, null, 2));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) principal();
