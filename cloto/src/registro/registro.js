// T-11, T-12: registro de auditoría solo-agregar, con secretos enmascarados.
import { appendFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const PATRONES = [
  // Authorization: Bearer <x>
  [/(Bearer\s+)[^\s"']+/gi, '$1***'],
  // nombre=valor para nombres que suelen guardar secretos
  [/\b([A-Za-z_]*(?:token|password|passwd|secret|api[_-]?key|apikey|clave)[A-Za-z_]*=)[^\s&"']+/gi, '$1***'],
  // claves sueltas con prefijos conocidos (GitHub, Slack, OpenAI/Anthropic, AWS)
  [/\b(?:gh[pousr]_[A-Za-z0-9]{20,}|xox[abpr]-[A-Za-z0-9-]{10,}|sk-[A-Za-z0-9_-]{20,}|AKIA[0-9A-Z]{16})\b/g, '***']
];

export function enmascarar(texto) {
  if (typeof texto !== 'string') return '';
  return PATRONES.reduce((s, [re, rep]) => s.replace(re, rep), texto);
}

export function crearRegistro(ruta, ahora = () => new Date().toISOString()) {
  mkdirSync(dirname(ruta), { recursive: true });
  return {
    anotar({ tipo, dispositivo = null, detalle = '', resultado = '' }) {
      const linea = { hora: ahora(), tipo, dispositivo, detalle: enmascarar(String(detalle)), resultado };
      appendFileSync(ruta, JSON.stringify(linea) + '\n', { encoding: 'utf8', flag: 'a' });
    }
  };
}
