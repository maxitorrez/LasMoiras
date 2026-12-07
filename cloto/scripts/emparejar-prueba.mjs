// Prueba real de FR-001 con la ventana de Windows: arranca Cloto con datos temporales, pide un
// emparejamiento como lo haría el teléfono y espera la decisión del Señor (hasta 130 s).
// Apaga solo su proceso hijo. Uso: node scripts/emparejar-prueba.mjs
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PUERTO = 5330;
const datos = mkdtempSync(join(tmpdir(), 'moiras-emp-'));
const base = `http://127.0.0.1:${PUERTO}`;
const hijo = spawn(process.execPath, ['src/main.js'], {
  cwd: new URL('..', import.meta.url),
  env: { ...process.env, LASMOIRAS_DATOS: datos, LASMOIRAS_HOOK_TOKEN: 'prueba' },
  stdio: ['ignore', 'pipe', 'pipe']
});
let salida = ''; hijo.stdout.on('data', (c) => { salida += c; }); hijo.stderr.on('data', (c) => { salida += c; });
try {
  for (let i = 0; i < 30 && !salida.includes('escuchando'); i++) await new Promise((r) => setTimeout(r, 100));
  const p = await (await fetch(`${base}/api/v1/emparejamientos`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ nombre: 'moto e22 (prueba)' }) })).json();
  console.log(`Código en el «teléfono»: ${p.codigo.slice(0, 3)} ${p.codigo.slice(3)} — confirmalo en la ventana de la PC.`);
  let r;
  for (let i = 0; i < 130; i++) {
    r = await (await fetch(`${base}/api/v1/emparejamientos/${p.id}`)).json();
    if (r.estado !== 'pendiente') break;
    await new Promise((res) => setTimeout(res, 1000));
  }
  console.log('Resultado:', r.estado, r.credencial ? `(credencial de ${r.credencial.length} caracteres recibida)` : '');
  if (r.credencial) {
    const e = await fetch(`${base}/api/v1/estado`, { headers: { authorization: `Bearer ${r.credencial}` } });
    console.log('GET /estado con la credencial nueva →', e.status);
    const disp = readFileSync(join(datos, 'dispositivos.json'), 'utf8');
    console.log('dispositivos.json contiene la credencial:', disp.includes(r.credencial));
    console.log('dispositivos.json:', disp);
  }
} finally {
  hijo.kill(); await new Promise((r) => hijo.once('exit', r));
  if (existsSync(join(datos, 'registro.jsonl'))) console.log('registro:\n' + readFileSync(join(datos, 'registro.jsonl'), 'utf8').trim());
  rmSync(datos, { recursive: true, force: true });
}
