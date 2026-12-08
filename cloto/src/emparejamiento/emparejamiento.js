// FR-001 / BR-003 nueva (protocolo v1 §4): el código solo se ve en la ventana de la PC y se escribe en el
// teléfono; el teléfono prueba que lo conoce con un HMAC. No hay ruta HTTP que apruebe ni que entregue el código.
import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import { nuevaCredencial } from '../auth/credenciales.js';
import { claveCodigo, pruebaConfirmacion, firmaConfirmacion, igualesHex } from '../auth/protocolo.js';

const PLAZO_MS = 120_000;
const MAX_POR_MINUTO = 5;
const MAX_INTENTOS = 3;

const falla = (codigo) => Object.assign(new Error(codigo), { codigo });
// Imprimibles; 1 a 40 caracteres; sin controles ASCII ni Unicode Cc, Cf (bidi, ancho cero), Zl, Zp (B-5)
const nombreValido = (n) => typeof n === 'string' && n.trim().length > 0 && n.length <= 40 && !/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(n);
const respuesta = (status, cuerpo, firma) => ({ status, cuerpo: JSON.stringify(cuerpo), ...(firma ? { firma } : {}) });

/**
 * @param {object} o
 * @param {() => number} [o.ahora]
 * @param {() => Promise<string[]>} o.dispositivosAdb   series adb conectadas (para mostrar en la ventana)
 * @param {(datos: object) => {termino: Promise<string>, cerrar: () => void}} o.abrirVentana  ventana de la PC
 * @param {(d: object) => void} o.guardarDispositivo
 */
export function crearEmparejador({ ahora = Date.now, dispositivosAdb, abrirVentana, guardarDispositivo }) {
  const pedidos = new Map();     // id → { estado, vence, codigo, nombre, serie, intentos, ventana }
  let recientes = [];             // marcas de tiempo de pedidos del último minuto

  const actualizar = (p) => { if (p.estado === 'pendiente' && ahora() > p.vence) { p.estado = 'vencido'; p.ventana?.cerrar(); } return p; };
  const vigente = (p) => actualizar(p).estado === 'pendiente';

  return {
    async pedir(nombre) {
      if (!nombreValido(nombre)) throw falla('nombre-invalido');
      recientes = recientes.filter((t) => ahora() - t < 60_000);
      if (recientes.length >= MAX_POR_MINUTO) throw falla('demasiados');
      if ([...pedidos.values()].some(vigente)) throw falla('demasiados');
      recientes.push(ahora());

      const id = randomBytes(16).toString('hex');
      const codigo = String(randomInt(0, 1_000_000)).padStart(6, '0');
      const p = { estado: 'pendiente', vence: ahora() + PLAZO_MS, codigo, nombre, serie: null, intentos: 0, ventana: null };
      pedidos.set(id, p);

      const series = await dispositivosAdb().catch(() => []);
      p.serie = series.length === 1 ? series[0] : null;
      p.ventana = abrirVentana({ nombre, codigo, series, plazoS: PLAZO_MS / 1000 });
      p.ventana.termino.then((motivo) => {
        if (p.estado !== 'pendiente') return;              // ya confirmado, cancelado o vencido
        p.estado = motivo === 'vencido' ? 'vencido' : 'cancelado';
      }).catch(() => { if (p.estado === 'pendiente') p.estado = 'cancelado'; });

      return { id, vence: p.vence };
    },

    /** Devuelve null si el id no existe; si no, {status, cuerpo (JSON ya serializado), firma?}. */
    confirmar(id, prueba) {
      const p = pedidos.get(id);
      if (!p) return null;
      actualizar(p);
      if (p.estado === 'aprobado') return respuesta(409, { estado: 'cerrado' });
      if (p.estado !== 'pendiente') return respuesta(409, { estado: p.estado });

      const kc = claveCodigo(p.codigo, id);
      if (!igualesHex(typeof prueba === 'string' ? prueba : '', pruebaConfirmacion(kc, id))) {
        p.intentos++;
        if (p.intentos >= MAX_INTENTOS) {
          p.estado = 'cancelado'; p.ventana?.cerrar();
          return respuesta(409, { estado: 'cancelado' });
        }
        return respuesta(403, { estado: 'codigo-incorrecto', intentos: MAX_INTENTOS - p.intentos });
      }

      const credencial = nuevaCredencial();
      const dispositivo = randomUUID();
      guardarDispositivo({ id: dispositivo, nombre: p.nombre, serie: p.serie, credencial, creado: new Date(ahora()).toISOString(), revocado: false });
      p.estado = 'aprobado'; p.ventana?.cerrar();
      const cuerpo = JSON.stringify({ estado: 'aprobado', dispositivo, credencial });
      return { status: 200, cuerpo, firma: firmaConfirmacion(kc, id, 200, cuerpo) };
    }
  };
}
