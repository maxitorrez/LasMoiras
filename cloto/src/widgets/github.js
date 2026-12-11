// W8 (FR-018, widgets-v1 §5c): último commit local, commits sin subir y último CI de los desarrollos en curso
// con remoto en GitHub. Solo comandos de lectura, sin shell, con plazo; la credencial de gh queda en la PC.
import { execFile } from 'node:child_process';

export const INTERVALO_MS = 5 * 60_000;
const REMOTO = /^(?:https:\/\/github\.com\/|git@github\.com:)([A-Za-z0-9][A-Za-z0-9-]{0,38})\/([A-Za-z0-9._-]{1,100}?)(?:\.git)?\/?$/;
const FECHA = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;
const HASH = /^[0-9a-f]{4,40}$/;

const limpio = (t, max) => {
  const s = String(t).replace(/[\p{Cc}\p{Cf}]/gu, '').replace(/\s+/g, ' ').trim();
  return s.length > max ? s.slice(0, max - 1) + '…' : s;
};

/** URL del remoto → «dueño/repo» si es GitHub; si no, null. */
export function repoDeRemoto(url) {
  if (typeof url !== 'string') return null;
  const m = REMOTO.exec(url.trim());
  return m ? `${m[1]}/${m[2]}` : null;
}

/** Salida JSON de `gh run list -L 1` → { estado, flujo, fecha } o { estado: 'sin-ci' }; ilegible → null. */
export function interpretarRun(salida) {
  let a;
  try { a = JSON.parse(salida); } catch { return null; }
  if (!Array.isArray(a)) return null;
  if (a.length === 0) return { estado: 'sin-ci' };
  const r = a[0] ?? {};
  const estado = r.status !== 'completed' ? 'en-curso' : (['success', 'skipped', 'neutral'].includes(r.conclusion) ? 'ok' : 'fallo');
  return { estado, flujo: limpio(r.workflowName ?? '', 40), fecha: typeof r.createdAt === 'string' && FECHA.test(r.createdAt) ? r.createdAt : null };
}

/** `git log -1 --format=%h%x1f%s%x1f%cI` → { hash, asunto, fecha } o null. */
export function interpretarCommit(salida) {
  const partes = String(salida).split(/\r?\n/)[0].split('\x1f');
  if (partes.length !== 3 || !HASH.test(partes[0]) || !FECHA.test(partes[2])) return null;
  return { hash: partes[0], asunto: limpio(partes[1], 80), fecha: partes[2] };
}

// R10-2 (revisión T-27): el .git/config de un proyecto puede decidir qué ejecuta git (gpg.program con
// log.showSignature, core.fsmonitor, hooks). Las órdenes de W8 fijan esos valores en la línea de comandos,
// que gana sobre cualquier archivo de configuración.
export const GIT_SEGURO = Object.freeze(['-c', 'log.showSignature=false', '-c', 'core.fsmonitor=false', '-c', 'core.hooksPath=NUL', '-c', 'gpg.program=false', '-c', 'core.sshCommand=false', '-c', 'protocol.allow=never']);

/** Ejecuta un comando de lectura sin shell; nunca lanza: { codigo, salida }. */
export function ejecutarLectura(exe, args, { cwd, plazoMs = 15_000 } = {}) {
  return new Promise((resolve) => {
    try {
      execFile(exe, args, { cwd, shell: false, windowsHide: true, timeout: plazoMs, maxBuffer: 256 * 1024, encoding: 'utf8', env: { ...process.env, GIT_OPTIONAL_LOCKS: '0', GH_PROMPT_DISABLED: '1', GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' } },
        (err, stdout) => resolve({ codigo: err ? (typeof err.code === 'number' ? err.code : 1) : 0, salida: stdout ?? '' }));
    } catch { resolve({ codigo: 1, salida: '' }); }
  });
}

/** @param {{listar: () => {id: string, carpeta: string}[], ejecutar?: Function, activo: () => boolean}} o */
export function crearGithub({ listar, ejecutar = ejecutarLectura, activo, ahora = Date.now, intervaloMs = INTERVALO_MS }) {
  let dato = { sinDatos: true }; let ultimo = -Infinity;
  return {
    async tick() {
      if (!activo() || ahora() - ultimo < intervaloMs) return;
      ultimo = ahora();
      const repos = [];
      for (const d of listar()) {
        const op = { cwd: d.carpeta };
        const rem = await ejecutar('git', [...GIT_SEGURO, 'remote', 'get-url', 'origin'], op);
        const repo = rem.codigo === 0 ? repoDeRemoto(rem.salida) : null;
        if (!repo) continue;
        const c = await ejecutar('git', [...GIT_SEGURO, 'log', '-1', '--no-show-signature', '--format=%h%x1f%s%x1f%cI'], op);
        const s = await ejecutar('git', [...GIT_SEGURO, 'rev-list', '--count', '@{u}..HEAD'], op);
        const ci = await ejecutar('gh', ['run', 'list', '-R', repo, '-L', '1', '--json', 'status,conclusion,workflowName,createdAt'], op);
        repos.push({
          id: d.id, repo,
          commit: c.codigo === 0 ? interpretarCommit(c.salida) : null,
          sinSubir: s.codigo === 0 && /^\d+$/.test(s.salida.trim()) ? Number(s.salida.trim()) : null,
          ci: (ci.codigo === 0 ? interpretarRun(ci.salida) : null) ?? { estado: 'sin-datos' }
        });
      }
      dato = { repos, ts: ultimo };
    },
    dato: () => dato
  };
}
