// T-11, T-12: registro de auditoría solo-agregar, con secretos enmascarados, rechazos de
// autenticación agregados por minuto (B-3) y rotación a una copia anterior al superar el tope.
import { appendFileSync, mkdirSync, statSync, renameSync } from 'node:fs';
import { dirname } from 'node:path';

const TOPE_BYTES = 5 * 1024 * 1024;
const NOMBRE_SENSIBLE = '[A-Za-z_-]*(?:token|password|passwd|secret|api[_-]?key|apikey|clave)[A-Za-z_-]*';

const PATRONES = [
  // Authorization: Bearer <x>
  [/(Bearer\s+)[^\s"']+/gi, '$1***'],
  // Authorization: Basic <x>
  [/(Basic\s+)[A-Za-z0-9+/_=-]{6,}/gi, '$1***'],
  // "clave_sensible": "valor" (JSON; el valor admite comillas escapadas)
  [new RegExp(`("${NOMBRE_SENSIBLE}"\\s*:\\s*")(?:[^"\\\\]|\\\\.)*(")`, 'gi'), '$1***$2'],
  // nombre=valor para nombres que suelen guardar secretos
  [/\b([A-Za-z_]*(?:token|password|passwd|secret|api[_-]?key|apikey|clave)[A-Za-z_]*=)[^\s&"']+/gi, '$1***'],
  // curl -u usuario:clave / --user usuario:clave / --user=usuario:clave (con o sin comillas)
  [/((?:^|\s)(?:-u|--user)(?:\s+|=))(?:"[^"\s]*:[^"]*"|'[^'\s]*:[^']*'|[^\s"':]+:\S+)/g, '$1***'],
  // encabezados *-key: y *-token:
  [/\b([A-Za-z0-9_]+(?:-[A-Za-z0-9_]+)*-(?:key|token)\s*:\s*)[^\s"']+/gi, '$1***'],
  // claves sueltas con prefijos conocidos (GitHub, Slack, OpenAI/Anthropic, AWS)
  [/\b(?:gh[pousr]_[A-Za-z0-9]{20,}|xox[abpr]-[A-Za-z0-9-]{10,}|sk-[A-Za-z0-9_-]{20,}|AKIA[0-9A-Z]{16})\b/g, '***']
];

// 32+ caracteres [A-Za-z0-9+/_=-] con al menos 3 de las 4 clases, o 40+ hex.
// El «=» solo cuenta como relleno final de base64: «nombre=valor» no se traga el nombre.
const CANDIDATA = /[A-Za-z0-9+/_-]{32,}={0,2}/g;
const HEX_LARGO = /^[0-9a-fA-F]{40,}$/;
function pareceSecreto(s) {
  if (HEX_LARGO.test(s)) return true;
  // Una ruta con barras (P:/Desarrollos/LasMoiras/…) no es un secreto: un base64 de 43 caracteres casi nunca lleva 4 barras.
  if ((s.match(/\//g) ?? []).length >= 4) return false;
  // Ni una ruta de palabras ($W/skill-observations/last-review-date): con 2+ barras y todos los tramos solo letras
  // unidas por - _ (un tramo base64 de verdad mezcla mayúsculas, minúsculas y dígitos).
  const tramos = s.split('/');
  if (tramos.length >= 3 && tramos.every((t) => /^[A-Za-z]+(?:[-_][A-Za-z]+)*$/.test(t))) return false;
  const clases = [/[a-z]/, /[A-Z]/, /[0-9]/, /[+/_=-]/].filter((re) => re.test(s)).length;
  return clases >= 3;
}

export function enmascarar(texto) {
  if (typeof texto !== 'string') return '';
  const s = PATRONES.reduce((acc, [re, rep]) => acc.replace(re, rep), texto);
  return s.replace(CANDIDATA, (c) => (pareceSecreto(c) ? '***' : c));
}

export function crearRegistro(ruta, ahora = () => new Date().toISOString(), { topeBytes = TOPE_BYTES } = {}) {
  mkdirSync(dirname(ruta), { recursive: true });
  let pendiente = null;   // { minuto, hora, n }: rechazos de autenticación del minuto en curso

  function escribir(linea) {
    try {
      if (statSync(ruta).size > topeBytes) renameSync(ruta, ruta.replace(/(\.[^./\\]+)?$/, '.1$1'));   // registro.jsonl → registro.1.jsonl
    } catch { /* sin archivo todavía */ }
    appendFileSync(ruta, JSON.stringify(linea) + '\n', { encoding: 'utf8', flag: 'a' });
  }

  function vaciar() {
    if (!pendiente) return;
    const { hora, n } = pendiente;
    pendiente = null;
    escribir({ hora, tipo: 'auth', dispositivo: null, detalle: `${n} rechazos`, resultado: 'rechazado' });
  }

  return {
    vaciar,
    anotar({ tipo, dispositivo = null, detalle = '', resultado = '' }) {
      const hora = ahora();
      const minuto = hora.slice(0, 16);
      if (pendiente && pendiente.minuto !== minuto) vaciar();
      if (tipo === 'auth' && resultado === 'rechazado') {
        if (pendiente) pendiente.n++; else pendiente = { minuto, hora, n: 1 };
        return;
      }
      escribir({ hora, tipo, dispositivo, detalle: enmascarar(String(detalle)), resultado });
    }
  };
}
