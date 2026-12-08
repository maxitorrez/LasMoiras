// T-04: dispositivos emparejados. Guarda la credencial (es la clave de firma, protocolo v1); archivo con ACL del usuario.
import { readFileSync, writeFileSync, mkdirSync, existsSync, renameSync } from 'node:fs';
import { dirname } from 'node:path';
import { spawnSync } from 'node:child_process';

/** Deja el archivo legible solo por el usuario actual (sin herencia). Devuelve si icacls funcionó (I-2). */
export function protegerArchivoWindows(ruta, ejecutar = spawnSync) {
  if (process.platform !== 'win32') return true;
  const usuario = `${process.env.USERDOMAIN}\\${process.env.USERNAME}`;
  const r = ejecutar('icacls', [ruta, '/inheritance:r', '/grant:r', `${usuario}:F`], { shell: false, stdio: 'ignore' });
  return !r.error && r.status === 0;
}

export function crearAlmacen(ruta, { protegerArchivo = protegerArchivoWindows, avisar = () => {} } = {}) {
  function listar() {
    if (!existsSync(ruta)) return [];
    try { const d = JSON.parse(readFileSync(ruta, 'utf8')); return Array.isArray(d) ? d : []; } catch { return []; }
  }
  function escribir(lista) {
    mkdirSync(dirname(ruta), { recursive: true });
    const tmp = ruta + '.tmp';
    writeFileSync(tmp, JSON.stringify(lista, null, 2), 'utf8');
    renameSync(tmp, ruta);              // reemplazo atómico
    const protegido = protegerArchivo(ruta) !== false;
    if (!protegido) avisar('no se pudo restringir el acceso al archivo de dispositivos; contiene credenciales');
    return protegido;
  }
  return {
    listar,
    agregar(d) { return { protegido: escribir([...listar(), d]) }; },
    revocar(id) {
      const lista = listar(); const d = lista.find((x) => x.id === id);
      if (!d) return false;
      d.revocado = true; escribir(lista); return true;
    }
  };
}
