// FR-001 / BR-003: emparejamiento confirmado SOLO en la ventana de la PC (no hay ruta HTTP para aprobar).
import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import { nuevaCredencial, hashCredencial } from '../auth/credenciales.js';

const PLAZO_MS = 120_000;
const MAX_POR_MINUTO = 5;

const falla = (codigo) => Object.assign(new Error(codigo), { codigo });
// Imprimibles, sin caracteres de control; 1 a 40 caracteres
const nombreValido = (n) => typeof n === 'string' && n.trim().length > 0 && n.length <= 40 && !/[\u0000-\u001f\u007f]/.test(n);

/**
 * @param {object} o
 * @param {() => number} [o.ahora]
 * @param {() => Promise<string[]>} o.dispositivosAdb   series adb conectadas (para mostrar en la ventana)
 * @param {(datos: object) => Promise<'permitir'|'rechazar'>} o.confirmar  ventana de Windows
 * @param {(d: object) => void} o.guardarDispositivo
 */
export function crearEmparejador({ ahora = Date.now, dispositivosAdb, confirmar, guardarDispositivo }) {
  const pedidos = new Map();     // id → { estado, vence, credencial?, entregada }
  let recientes = [];             // marcas de tiempo de pedidos del último minuto

  const vigente = (p) => p.estado === 'pendiente' && ahora() <= p.vence;
  const actualizar = (p) => { if (p.estado === 'pendiente' && ahora() > p.vence) p.estado = 'vencido'; return p; };

  return {
    async pedir(nombre) {
      if (!nombreValido(nombre)) throw falla('nombre-invalido');
      recientes = recientes.filter((t) => ahora() - t < 60_000);
      if (recientes.length >= MAX_POR_MINUTO) throw falla('demasiados');
      if ([...pedidos.values()].some(vigente)) throw falla('demasiados');
      recientes.push(ahora());

      const id = randomBytes(16).toString('hex');
      const codigo = String(randomInt(0, 1_000_000)).padStart(6, '0');
      const p = { estado: 'pendiente', vence: ahora() + PLAZO_MS, entregada: false };
      pedidos.set(id, p);

      const series = await dispositivosAdb().catch(() => []);
      confirmar({ nombre, codigo, series, plazoS: PLAZO_MS / 1000 })
        .then((respuesta) => {
          actualizar(p);
          if (p.estado !== 'pendiente') return;         // vencido: un «permitir» tardío no vale
          if (respuesta !== 'permitir') { p.estado = 'rechazado'; return; }
          const credencial = nuevaCredencial();
          guardarDispositivo({
            id: randomUUID(), nombre, serie: series.length === 1 ? series[0] : null,
            tokenHash: hashCredencial(credencial), creado: new Date(ahora()).toISOString(), revocado: false
          });
          p.credencial = credencial; p.estado = 'aprobado';
        })
        .catch(() => { if (p.estado === 'pendiente') p.estado = 'rechazado'; });

      return { id, codigo, vence: p.vence };
    },

    consultar(id) {
      const p = pedidos.get(id);
      if (!p) return null;
      actualizar(p);
      if (p.estado === 'aprobado' && !p.entregada) {
        p.entregada = true;
        const credencial = p.credencial; delete p.credencial;   // se entrega una sola vez
        return { estado: 'aprobado', credencial };
      }
      return { estado: p.estado };
    }
  };
}
