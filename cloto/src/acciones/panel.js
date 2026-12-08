// Panel (FR-010; panel-v1 §2-3): qué atajos se ven y en qué orden. Del teléfono solo llegan ids de atajos ya registrados.
import { readFileSync, writeFileSync, mkdirSync, renameSync } from 'node:fs';
import { dirname } from 'node:path';
import { protegerArchivoWindows } from '../almacen/dispositivos.js';

const TOPE = 40;

/**
 * @param {object} o
 * @param {string} o.ruta                    %LOCALAPPDATA%\LasMoiras\panel.json
 * @param {() => object[]} o.catalogo         acciones validadas (con `grupo`)
 * @param {{anotar: Function}} [o.registro]
 */
export function crearPanel({ ruta, catalogo, proteger = protegerArchivoWindows, registro = { anotar() {} } }) {
  const atajos = () => catalogo().filter((a) => a.grupo === 'panel').map((a) => a.id);

  function leerGuardado() {
    try {
      const d = JSON.parse(readFileSync(ruta, 'utf8'));
      if (d && d.version === 1 && Array.isArray(d.visibles) && d.visibles.every((x) => typeof x === 'string')) return d.visibles;
    } catch { /* sin archivo o roto: panel por omisión */ }
    return null;
  }

  function visibles() {
    const validos = atajos();
    const g = leerGuardado();
    if (g === null) return validos;
    const conjunto = new Set(validos);
    return g.filter((id) => conjunto.has(id));   // los que el Señor borró del catálogo se descartan
  }

  function guardar(cuerpo) {
    const rechazar = () => {
      registro.anotar({ tipo: 'panel', detalle: 'pedido inválido', resultado: 'rechazado' });
      return { status: 400, cuerpo: { error: 'panel-invalido', mensaje: 'Solo ids de atajos registrados, sin repetir.' } };
    };
    if (cuerpo === null || typeof cuerpo !== 'object' || Array.isArray(cuerpo)) return rechazar();
    if (Object.keys(cuerpo).length !== 1 || !Array.isArray(cuerpo.visibles)) return rechazar();
    const v = cuerpo.visibles;
    const validos = new Set(atajos());
    if (v.length > TOPE || new Set(v).size !== v.length || !v.every((id) => typeof id === 'string' && validos.has(id))) return rechazar();

    mkdirSync(dirname(ruta), { recursive: true });
    const tmp = ruta + '.tmp';
    writeFileSync(tmp, JSON.stringify({ version: 1, visibles: v }, null, 2), 'utf8');
    renameSync(tmp, ruta);
    proteger(ruta);
    registro.anotar({ tipo: 'panel', detalle: `${v.length} visibles`, resultado: 'guardado' });
    return { status: 200, cuerpo: { resultado: 'guardado', visibles: [...v] } };
  }

  return { visibles, guardar };
}
