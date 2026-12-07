// Administración desde la PC (AC-004): node src/cli.js dispositivos | revocar <id>
import { crearAlmacen } from './almacen/dispositivos.js';
import { crearRegistro } from './registro/registro.js';
import { RUTA_DISPOSITIVOS, RUTA_REGISTRO } from './config.js';

const [, , orden, arg] = process.argv;
const almacen = crearAlmacen(RUTA_DISPOSITIVOS);

if (orden === 'dispositivos') {
  const lista = almacen.listar();
  if (!lista.length) console.log('No hay dispositivos emparejados.');
  for (const d of lista) console.log(`${d.id}  ${d.nombre}  serie=${d.serie ?? '-'}  creado=${d.creado}  ${d.revocado ? 'REVOCADO' : 'activo'}`);
} else if (orden === 'revocar' && arg) {
  if (almacen.revocar(arg)) {
    crearRegistro(RUTA_REGISTRO).anotar({ tipo: 'revocacion', dispositivo: arg, detalle: 'desde la PC', resultado: 'revocado' });
    console.log(`Revocado: ${arg}`);
  } else { console.error(`No existe el dispositivo ${arg}.`); process.exitCode = 1; }
} else {
  console.log('Uso: node src/cli.js dispositivos | revocar <id>');
  process.exitCode = 2;
}
