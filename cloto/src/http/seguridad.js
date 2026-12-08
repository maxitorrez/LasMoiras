// T-01: defensa contra páginas web (DNS rebinding y peticiones entre orígenes).

const HOSTS = new Set(['127.0.0.1', 'localhost']);

/** El Host debe ser exactamente 127.0.0.1 o localhost con el puerto de Cloto. */
export function hostValido(host, puerto) {
  if (typeof host !== 'string' || host === '') return false;
  const m = /^([^:]+):(\d{1,5})$/.exec(host.toLowerCase());
  return !!m && HOSTS.has(m[1]) && Number(m[2]) === Number(puerto);
}

/** I-1: sin Origin (Claude Code, curl, la app nativa) se acepta; con cualquier Origin, no (la interfaz no llama a Cloto). */
export function origenValido(origen) {
  return origen === undefined;
}
