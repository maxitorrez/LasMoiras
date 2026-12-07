// Arranque de Cloto. Siempre en 127.0.0.1; puerto 5330 (ADR-008).
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { crearServidor } from './http/servidor.js';
import { crearRegistro } from './registro/registro.js';

const VERSION = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;
const PUERTO = Number(process.env.LASMOIRAS_PUERTO || 5330);
const DATOS = process.env.LASMOIRAS_DATOS || join(process.env.LOCALAPPDATA || '.', 'LasMoiras');
const RUTA_DISPOSITIVOS = join(DATOS, 'dispositivos.json');

function dispositivos() {
  if (!existsSync(RUTA_DISPOSITIVOS)) return [];
  try { return JSON.parse(readFileSync(RUTA_DISPOSITIVOS, 'utf8')); } catch { return []; }
}

const registro = crearRegistro(join(DATOS, 'registro.jsonl'));
const tokenHooks = process.env.LASMOIRAS_HOOK_TOKEN || '';
if (!tokenHooks) console.warn('Aviso: LASMOIRAS_HOOK_TOKEN no está definido; los hooks de Claude Code serán rechazados.');

const srv = crearServidor({ dispositivos, tokenHooks, registro, estado: () => ({}), version: VERSION });
srv.on('error', (e) => { console.error(e.code === 'EADDRINUSE' ? `El puerto ${PUERTO} está ocupado.` : e.message); process.exit(1); });
srv.listen(PUERTO, '127.0.0.1', () => {
  registro.anotar({ tipo: 'arranque', detalle: `v${VERSION} en 127.0.0.1:${PUERTO}`, resultado: 'ok' });
  console.log(`Cloto v${VERSION} escuchando en http://127.0.0.1:${PUERTO}`);
});
