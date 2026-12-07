// T-04: dispositivos emparejados. Solo huellas de credenciales; archivo con ACL del usuario.
import { readFileSync, writeFileSync, mkdirSync, existsSync, renameSync } from 'node:fs';
import { dirname } from 'node:path';
import { spawnSync } from 'node:child_process';

/** Deja el archivo legible solo por el usuario actual (sin herencia). */
export function protegerArchivoWindows(ruta) {
  if (process.platform !== 'win32') return;
  const usuario = `${process.env.USERDOMAIN}\\${process.env.USERNAME}`;
  spawnSync('icacls', [ruta, '/inheritance:r', '/grant:r', `${usuario}:F`], { shell: false, stdio: 'ignore' });
}

export function crearAlmacen(ruta, { protegerArchivo = protegerArchivoWindows } = {}) {
  function listar() {
    if (!existsSync(ruta)) return [];
    try { const d = JSON.parse(readFileSync(ruta, 'utf8')); return Array.isArray(d) ? d : []; } catch { return []; }
  }
  function escribir(lista) {
    mkdirSync(dirname(ruta), { recursive: true });
    const tmp = ruta + '.tmp';
    writeFileSync(tmp, JSON.stringify(lista, null, 2), 'utf8');
    renameSync(tmp, ruta);              // reemplazo atómico
    protegerArchivo(ruta);
  }
  return {
    listar,
    agregar(d) { escribir([...listar(), d]); },
    revocar(id) {
      const lista = listar(); const d = lista.find((x) => x.id === id);
      if (!d) return false;
      d.revocado = true; escribir(lista); return true;
    }
  };
}
