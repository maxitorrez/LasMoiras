// Prueba real de FR-001 con la ventana de Windows (protocolo v1): arranca Cloto con datos temporales, pide un
// emparejamiento como lo haría el teléfono, imprime el id y espera el código que muestra la ventana de la PC.
// El código se toma de la variable MOIRAS_CODIGO o, si no está, de la entrada estándar (se pide por consola).
// Firma sus pedidos como el teléfono. Apaga solo su proceso hijo.
// Uso: HUMO_PUERTO=<puerto libre> node scripts/emparejar-prueba.mjs   (por defecto 5330)
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { claveCodigo, pruebaConfirmacion, firmaConfirmacion, cabeceraAutorizacion, nuevoNonce, firmaRespuesta } from '../src/auth/protocolo.js';

const PUERTO = Number(process.env.HUMO_PUERTO || 5330);
const datos = mkdtempSync(join(tmpdir(), 'moiras-emp-'));
const base = `http://127.0.0.1:${PUERTO}`;
const hijo = spawn(process.execPath, ['src/main.js'], {
  cwd: new URL('..', import.meta.url),
  env: { ...process.env, LASMOIRAS_DATOS: datos, LASMOIRAS_HOOK_TOKEN: 'prueba', LASMOIRAS_PUERTO: String(PUERTO), LASMOIRAS_SIN_MUESTREO: '1' },
  stdio: ['ignore', 'pipe', 'pipe']
});
let salida = ''; hijo.stdout.on('data', (c) => { salida += c; }); hijo.stderr.on('data', (c) => { salida += c; });

async function pedirCodigo() {
  if (process.env.MOIRAS_CODIGO) return process.env.MOIRAS_CODIGO.trim();
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const c = await rl.question('Escribí el código de 6 dígitos que muestra la ventana de la PC: ');
  rl.close();
  return c.trim();
}

try {
  for (let i = 0; i < 30 && !salida.includes('escuchando'); i++) await new Promise((r) => setTimeout(r, 100));
  const p = await (await fetch(`${base}/api/v1/emparejamientos`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ nombre: 'moto e22 (prueba)' }) })).json();
  console.log(`Emparejamiento pedido. id: ${p.id}`);
  console.log('La ventana de la PC muestra el código; escribilo acá como lo haría el teléfono.');
  const codigo = await pedirCodigo();
  const kc = claveCodigo(codigo, p.id);
  const resp = await fetch(`${base}/api/v1/emparejamientos/${p.id}/confirmar`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ prueba: pruebaConfirmacion(kc, p.id) }) });
  const texto = await resp.text();
  console.log('Confirmar →', resp.status, resp.status === 200 ? '(credencial recibida)' : texto);
  if (resp.status === 200) {
    const firmaOk = resp.headers.get('x-moiras-firma') === firmaConfirmacion(kc, p.id, 200, texto);
    console.log('Respuesta firmada con kc (verificada por el cliente):', firmaOk);
    const { dispositivo, credencial } = JSON.parse(texto);
    const ruta = '/api/v1/estado'; const nonce = nuevoNonce();
    const e = await fetch(`${base}${ruta}`, { headers: { authorization: cabeceraAutorizacion(dispositivo, credencial, { metodo: 'GET', ruta, ts: Date.now(), nonce }) } });
    const cuerpo = await e.text();
    console.log('GET /estado firmado con la credencial nueva →', e.status, '| respuesta firmada:', e.headers.get('x-moiras-firma') === firmaRespuesta(credencial, nonce, e.status, cuerpo));
    const disp = readFileSync(join(datos, 'dispositivos.json'), 'utf8');
    console.log('dispositivos.json guarda la credencial (clave de firma):', disp.includes(credencial));
  }
} finally {
  hijo.kill(); await new Promise((r) => hijo.once('exit', r));
  if (existsSync(join(datos, 'registro.jsonl'))) console.log('registro:\n' + readFileSync(join(datos, 'registro.jsonl'), 'utf8').trim());
  rmSync(datos, { recursive: true, force: true });
}
