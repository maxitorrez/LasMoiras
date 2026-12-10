// Las Moiras — línea de estado de Claude Code (W1, widgets-v1). Claude Code le pasa un JSON por stdin;
// imprime «modelo · 5h N% · 7d N% · contexto Nk» y guarda SOLO las cuotas en %LOCALAPPDATA%\LasMoiras\cuotas.json
// para que Cloto las muestre en el teléfono. Nunca falla hacia afuera: ante cualquier error imprime algo y sale 0.
import { join } from 'node:path';
import { extraerCuotas, textoLinea, guardarCuotas } from '../cloto/src/widgets/cuotas.js';

let entrada = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => { if (entrada.length < 1024 * 1024) entrada += c; });
process.stdin.on('end', () => {
  let j = null;
  try { j = JSON.parse(entrada); } catch { j = null; }
  try {
    const datos = process.env.LASMOIRAS_DATOS || join(process.env.LOCALAPPDATA || '.', 'LasMoiras');
    guardarCuotas(join(datos, 'cuotas.json'), extraerCuotas(j));
  } catch { /* la línea se muestra igual */ }
  process.stdout.write(textoLinea(j) + '\n');
});
