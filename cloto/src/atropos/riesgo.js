// BR-005 / T-09: clasificador de riesgo de un permiso (dominio puro, sin E/S, nunca lanza).
// Reglas: las 4 de «Riesgo alto» del modelo de amenazas (OR). Ante la duda, alto.
import { win32, posix } from 'node:path';

export const MAX_COMANDO = 2000;
const NO_ANALIZA = 'no se puede analizar';

// Un sub-comando termina en ; & | (los saltos de línea se vuelven ;).
const S = '[^;&|]*';
const REGLAS_COMANDO = [
  ['borra archivos', [
    new RegExp(`(?:^|[;&|(] ?)(?:rm|ri|rmdir|rd|del|erase|remove-item)\\b${S}\\s(?:-[a-z]*[rf][a-z]*|--recursive|--force|/[sfq])\\b`),
    /\bremove-item\b[^;&|]*\s-(?:r|re|rec|recu|recur|recurs|recurse|fo|for|forc|force)\b/,
    /\bfind\b[^;&|]*\s-delete\b/, /\bshred\b/, /\bmkfs\b/, /\bformat [a-z]:/
  ]],
  ['publica cambios', [
    new RegExp(`\\bgit\\b${S}\\spush\\b`), new RegExp(`\\b(?:npm|pnpm|yarn)\\b${S}\\spublish\\b`),
    new RegExp(`\\bgh\\b${S}\\srelease\\b`), new RegExp(`\\bgh\\b${S}\\spr merge\\b`),
    new RegExp(`\\bdocker\\b${S}\\spush\\b`), /\bcargo publish\b/, /\btwine upload\b/
  ]],
  ['reescribe la historia de git', [
    new RegExp(`\\bgit\\b${S}\\sreset${S}\\s--hard\\b`),
    new RegExp(`\\bgit\\b${S}\\spush${S}\\s(?:--force(?:-with-lease)?|-f)(?:\\s|=|$)`),
    new RegExp(`\\bgit\\b${S}\\sclean${S}\\s(?:-[a-z]*f[a-z]*|--force)\\b`),
    new RegExp(`\\bgit\\b${S}\\sfilter-branch\\b`)
  ]],
  ['descarga y ejecuta', [
    new RegExp(`\\b(?:curl|wget|iwr|irm|invoke-webrequest|invoke-restmethod)\\b${S}\\|\\s?(?:sh|bash|zsh|dash|iex|invoke-expression|python3?|node|powershell|pwsh|cmd)\\b`),
    /<\(\s?(?:curl|wget)\b/, /\b(?:iex|invoke-expression)\b[^;&|]*\b(?:iwr|irm|invoke-webrequest|invoke-restmethod|curl|wget|downloadstring)\b/
  ]],
  ['cambia el sistema', [
    /\breg(?:\.exe)? (?:add|delete|import)\b/, /\bset-executionpolicy\b/, /\bschtasks\b/, /(?:^|[;&|(] ?)sc(?:\.exe)? /,
    /\bnetsh\b/, /\bwinget (?:install|uninstall)\b/, /\bchoco (?:install|uninstall)\b/, /\bsetx\b/, /\bbcdedit\b/, /\bdiskpart\b/,
    new RegExp(`\\bnpm\\b${S}\\s(?:i|install|add)\\b${S}\\s(?:-g|--global)\\b`), new RegExp(`\\bnpm\\b${S}\\s(?:-g|--global)\\b${S}\\s(?:i|install|add)\\b`)
  ]],
  ['pide elevación', [/(?:^|[;&|(] ?)(?:sudo|doas|gsudo|runas)\b/, /-verb runas\b/]],
  ['toca un secreto', [
    /(?:^|[\s/=:(])\.env(?:\.(?!example\b|sample\b|template\b)[a-z0-9_.-]+)?(?=\s|$|[;&|)])/,
    /\bid_(?:rsa|ed25519|ecdsa|dsa)\b/, /credentials/, /\.ssh\//, /\.npmrc\b/, /\.netrc\b/, /\.aws\//, /\.pgpass\b/
  ]]
];

// Cosas que el clasificador no sabe seguir: el comando se arma o se decodifica al ejecutarse.
const NO_ANALIZABLE_CRUDO = [/\$\(/, /`/, /\$\{/, /\$['"]/, /<\(/, /\$ifs\b/i];
const NO_ANALIZABLE_NORM = [
  /\beval\b/, /\biex\b/, /\binvoke-expression\b/, /-encodedcommand\b/, /\s-enc[a-z]*\s/, /\s-ec\s/, /\bbase64 +(?:-[a-z]*d[a-z]*|--decode)\b/, /frombase64string/,
  /\b(?:powershell|pwsh)\b[^;&|]*\s-e(?:\s|$)/, /(?:^|[;&|(] ?)\$[a-z_]/
];
const CURL_PROCESO = /<\(\s?(?:curl|wget)\b/;

/** Minúsculas, sin comillas ni escapes de shell, espacios y saltos de línea colapsados. Devuelve dos variantes (rutas con \ o con /). */
function variantes(comando) {
  let s = comando.toLowerCase().replace(/\\\r?\n/g, '').replace(/\r?\n/g, ' ; ').replace(/[\^"']/g, '').replace(/\s+/g, ' ');
  return [s.replace(/\\(?=[a-z])/g, '').trim(), s.replace(/\\/g, '/').trim()];
}

function clasificarComando(comando) {
  const motivos = new Set();
  if (comando.length > MAX_COMANDO || NO_ANALIZABLE_CRUDO.some((re) => re.test(comando))) motivos.add(NO_ANALIZA);
  if (comando.length <= MAX_COMANDO) {
    for (const v of variantes(comando)) {
      for (const [motivo, res] of REGLAS_COMANDO) if (res.some((re) => re.test(v))) motivos.add(motivo);
      if (NO_ANALIZABLE_NORM.some((re) => re.test(v))) motivos.add(NO_ANALIZA);
      if (CURL_PROCESO.test(v)) motivos.add('descarga y ejecuta');
      if (/\b(?:iwr|irm|invoke-webrequest|invoke-restmethod|curl|wget)\b[^;&|]*\|\s?(?:iex|invoke-expression)\b/.test(v)) motivos.add('descarga y ejecuta');
    }
  }
  return motivos;
}

const HERRAMIENTAS_ESCRITURA = new Set(['Write', 'Edit', 'MultiEdit', 'NotebookEdit']);
const CONFIG = [/(?:^|\/)\.claude(?:\/|$)/, /(?:^|\/)\.git\/hooks(?:\/|$)/, /(?:^|\/)\.github\/workflows(?:\/|$)/, /(?:^|\/)\.git\/config$/, /(?:^|\/)\.gitconfig$/, /(?:^|\/)\.gitmodules$/];
const SECRETO = [/(?:^|\/)\.env(?:\.(?!example$|sample$|template$)[^/]+)?$/i, /(?:^|\/)id_(?:rsa|ed25519|ecdsa|dsa)$/i, /(?:^|\/)\.ssh(?:\/|$)/, /credentials/i, /(?:^|\/)\.(?:npmrc|netrc|pgpass)$/i, /(?:^|\/)\.aws(?:\/|$)/];

function clasificarRuta(ruta, cwd) {
  const motivos = new Set();
  if (typeof ruta !== 'string' || ruta === '') return motivos.add(NO_ANALIZA);
  if (/[$%]/.test(ruta) || ruta.startsWith('~')) { if (ruta.startsWith('~')) motivos.add('escribe fuera del proyecto'); else motivos.add(NO_ANALIZA); }
  if (typeof cwd !== 'string' || cwd === '') return motivos.add(NO_ANALIZA);
  const plat = /^[a-z]:|^\\\\|\\/i.test(cwd) || /^[a-z]:|^\\\\/i.test(ruta) ? win32 : posix;
  const completa = plat.resolve(cwd, ruta);
  const rel = plat === win32 ? win32.relative(cwd.toLowerCase(), completa.toLowerCase()) : posix.relative(cwd, completa);
  if (rel === '..' || rel.startsWith('..' + plat.sep) || plat.isAbsolute(rel)) motivos.add('escribe fuera del proyecto');
  const normal = completa.replace(/\\/g, '/');
  if (CONFIG.some((re) => re.test(normal))) motivos.add('toca la configuración de Claude o de git');
  if (SECRETO.some((re) => re.test(normal))) motivos.add('toca un secreto');
  return motivos;
}

const EFECTO_MCP = /send|create|delete|publish|write|execute/i;
const EFECTO_MCP_EXTRA = /(?:^|[^a-z])(?:update|remove|upload|push|merge|edit|transition)|(?:update|remove|upload|push|merge|edit|transition)(?:[A-Z_]|$)/;

/** @returns {{riesgo: 'normal'|'alto', motivos: string[]}} */
export function clasificar(pedido) {
  try {
    const { tool_name: herramienta, tool_input: entrada, cwd } = pedido ?? {};
    if (typeof herramienta !== 'string' || herramienta === '') return { riesgo: 'alto', motivos: [NO_ANALIZA] };
    const objeto = entrada !== null && typeof entrada === 'object' && !Array.isArray(entrada) ? entrada : null;
    let motivos = new Set();
    if (herramienta === 'Bash' || herramienta === 'PowerShell') {
      const c = objeto?.command;
      motivos = typeof c === 'string' ? clasificarComando(c) : new Set([NO_ANALIZA]);
    } else if (HERRAMIENTAS_ESCRITURA.has(herramienta)) {
      motivos = objeto ? clasificarRuta(objeto.file_path ?? objeto.notebook_path ?? objeto.path, cwd) : new Set([NO_ANALIZA]);
    } else if (herramienta.startsWith('mcp__')) {
      if (EFECTO_MCP.test(herramienta) || EFECTO_MCP_EXTRA.test(herramienta)) motivos.add('herramienta externa con efecto');
    }
    return motivos.size ? { riesgo: 'alto', motivos: [...motivos] } : { riesgo: 'normal', motivos: [] };
  } catch {
    return { riesgo: 'alto', motivos: [NO_ANALIZA] };
  }
}
