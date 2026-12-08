// Servidor de captura de hooks (paso 5): guarda cada POST como fixture JSON y responde vacío
// (sin decisión: en un permiso, Claude Code sigue su flujo normal). Uso: node captura.mjs <puerto> <carpeta>
import { createServer } from 'node:http';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const [puerto, carpeta] = [Number(process.argv[2]), process.argv[3]];
mkdirSync(carpeta, { recursive: true });
let n = 0;
createServer((req, res) => {
  let cuerpo = '';
  req.on('data', (c) => { cuerpo += c; });
  req.on('end', () => {
    n++;
    const evento = req.url.split('/').pop();
    const auth = req.headers.authorization ? 'Bearer <presente>' : '<ausente>';
    writeFileSync(join(carpeta, `${String(n).padStart(2, '0')}-${evento}.json`), JSON.stringify({ evento, auth, cuerpo: JSON.parse(cuerpo || '{}') }, null, 2));
    console.log(n, evento);
    res.end();
  });
}).listen(puerto, '127.0.0.1', () => console.log('captura en', puerto));
