// Prueba de humo del artefacto real: arranca src/main.js como proceso hijo con datos temporales,
// le pega por HTTP y apaga SOLO ese hijo. Uso: node scripts/humo.mjs
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { request } from 'node:http';

const PUERTO = Number(process.env.HUMO_PUERTO || 5330);
const TOKEN = 'humo-token-de-prueba';
const datos = mkdtempSync(join(tmpdir(), 'moiras-humo-'));

function pedir({ puerto = PUERTO, metodo = 'GET', ruta, cabeceras = {}, cuerpo }) {
  return new Promise((resolve) => {
    const req = request({ host: '127.0.0.1', port: puerto, method: metodo, path: ruta, headers: { host: `127.0.0.1:${puerto}`, ...cabeceras }, timeout: 2000 }, (res) => {
      let d = ''; res.on('data', (c) => { d += c; }); res.on('end', () => resolve({ status: res.statusCode, cuerpo: d }));
    });
    req.on('error', (e) => resolve({ status: 'sin respuesta (' + e.code + ')' }));
    req.on('timeout', () => { req.destroy(); });
    if (cuerpo) req.write(cuerpo);
    req.end();
  });
}

const hijo = spawn(process.execPath, ['src/main.js'], {
  cwd: new URL('..', import.meta.url),
  env: { ...process.env, LASMOIRAS_DATOS: datos, LASMOIRAS_HOOK_TOKEN: TOKEN, LASMOIRAS_PUERTO: String(PUERTO), LASMOIRAS_SIN_ADB: '1', LASMOIRAS_SIN_MUESTREO: '1' },
  stdio: ['ignore', 'pipe', 'pipe']
});
let salida = ''; hijo.stdout.on('data', (c) => { salida += c; }); hijo.stderr.on('data', (c) => { salida += c; });

const resultados = [];
const anotar = (nombre, real, esperado) => resultados.push({ nombre, real, esperado, ok: real === esperado });
try {
  for (let i = 0; i < 30 && !salida.includes('escuchando'); i++) await new Promise((r) => setTimeout(r, 100));
  const s = await pedir({ ruta: '/api/v1/salud' });
  anotar('salud', s.status, 200);
  anotar('estado sin credencial', (await pedir({ ruta: '/api/v1/estado' })).status, 401);
  anotar('Host falso', (await pedir({ ruta: '/api/v1/salud', cabeceras: { host: 'evil.example' } })).status, 421);
  anotar('Origin web', (await pedir({ ruta: '/api/v1/salud', cabeceras: { origin: 'http://evil.example' } })).status, 403);
  anotar('hook con token', (await pedir({ metodo: 'POST', ruta: '/hooks/v1/stop', cabeceras: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' }, cuerpo: '{"session_id":"x"}' })).status, 200);
  console.log('salud:', s.cuerpo);
} finally {
  hijo.kill();
  await new Promise((r) => hijo.once('exit', r));
}
console.log('salida de Cloto:', salida.trim());
const registro = readFileSync(join(datos, 'registro.jsonl'), 'utf8').trim();
console.log('registro:\n' + registro);
anotar('registro sin el token', registro.includes(TOKEN), false);
anotar('puerto liberado', (await pedir({ ruta: '/api/v1/salud' })).status !== 200, true);
rmSync(datos, { recursive: true, force: true });
for (const r of resultados) console.log(`${r.ok ? 'OK ' : 'MAL'} ${r.nombre}: ${r.real} (esperado ${r.esperado})`);
process.exitCode = resultados.every((r) => r.ok) ? 0 : 1;
