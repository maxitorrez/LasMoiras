// Tanda 10d (widgets-v1 §2 y §5c): W7 sitios, W8 GitHub y CI, W10 pendientes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { leerSitios, urlSitioValida, sondearWeb, crearSitios, SITIOS_POR_OMISION } from '../src/widgets/sitios.js';
import { extraerPendientes, crearPendientes } from '../src/widgets/pendientes.js';
import { repoDeRemoto, interpretarRun, interpretarCommit, crearGithub, ejecutarLectura, GIT_SEGURO } from '../src/widgets/github.js';

const tmp = () => mkdtempSync(join(tmpdir(), 'moiras-10d-'));

// ---------- W7 sitios ----------
test('W7 urlSitioValida: solo https a un host con nombre; nada local ni con credenciales', () => {
  assert.equal(urlSitioValida('https://maxitorrez.github.io/'), true);
  assert.equal(urlSitioValida('https://ejemplo.com.ar/ruta'), true);
  for (const u of ['http://maxitorrez.github.io/', 'https://localhost/', 'https://127.0.0.1/', 'https://192.168.1.10/', 'https://[::1]/',
    'https://u:p@ejemplo.com/', 'file:///C:/x', 'javascript:alert(1)', 'https://ejemplo.com:8443/', '', 42, 'https://x.localhost/',
    // R10-5 (revisión T-27): punto final y nombres de red local
    'https://localhost./', 'https://router.local/', 'https://x.lan/', 'https://intranet.corp/', 'https://a.internal/', 'https://casa.home/', 'https://a.home.arpa/', 'https://ejemplo.com./x']) {
    assert.equal(urlSitioValida(u), false, String(u));
  }
});

test('R10-5: sondearWeb no pide nada si el nombre resuelve a una dirección local o privada', async () => {
  const pedidos = [];
  const pedir = async (u) => { pedidos.push(u); return { status: 200, body: null }; };
  for (const dirs of [['127.0.0.1'], ['10.0.0.5'], ['172.20.1.1'], ['192.168.0.1'], ['169.254.1.1'], ['100.64.0.1'], ['0.0.0.0'], ['::1'], ['fe80::1'], ['fd00::1'], ['::ffff:127.0.0.1'], ['185.199.108.153', '192.168.1.1'], []]) {
    const r = await sondearWeb('https://127.0.0.1.nip.io/', { pedir, resolver: async () => dirs.map((address) => ({ address })) });
    assert.equal(r.estado, 'caido', JSON.stringify(dirs));
  }
  assert.equal((await sondearWeb('https://a.com/', { pedir, resolver: async () => { throw new Error('ENOTFOUND'); } })).estado, 'caido');
  assert.deepEqual(pedidos, [], 'nunca se llegó a pedir');
  const ok = await sondearWeb('https://maxitorrez.github.io/', { pedir, resolver: async () => [{ address: '185.199.108.153' }, { address: '2606:50c0:8000::153' }] });
  assert.equal(ok.estado, 'arriba');
});

test('W7 leerSitios: sin clave → el Portfolio publicado; lista propia validada; archivo roto → por omisión', () => {
  const d = tmp(); const ruta = join(d, 'widgets.json');
  writeFileSync(ruta, JSON.stringify({ version: 1, clima: {} }));
  assert.deepEqual(leerSitios(ruta), SITIOS_POR_OMISION);
  assert.deepEqual(SITIOS_POR_OMISION, [{ nombre: 'Portfolio publicado', url: 'https://maxitorrez.github.io/' }]);
  writeFileSync(ruta, JSON.stringify({ version: 1, sitios: [{ nombre: 'Uno', url: 'https://uno.com/' }, { nombre: 'Malo', url: 'http://dos.com/' }, { nombre: 'a‮b', url: 'https://tres.com/' }, 'x'] }));
  assert.deepEqual(leerSitios(ruta), [{ nombre: 'Uno', url: 'https://uno.com/' }]);
  writeFileSync(ruta, JSON.stringify({ version: 1, sitios: [] }));
  assert.deepEqual(leerSitios(ruta), []);
  writeFileSync(ruta, '{roto');
  assert.deepEqual(leerSitios(ruta), SITIOS_POR_OMISION);
  writeFileSync(ruta, JSON.stringify({ sitios: Array.from({ length: 20 }, (_, i) => ({ nombre: 'S' + i, url: `https://s${i}.com/` })) }));
  assert.equal(leerSitios(ruta).length, 10, 'tope de 10');
});

test('W7 sondearWeb: HEAD sin seguir redirecciones, plazo; 405 → GET; ≥400 o error → caído', async () => {
  const pedidos = [];
  const respuesta = (status) => ({ status, body: { cancel: async () => {} } });
  let t = 0; const ahora = () => (t += 40);
  const resolver = async () => [{ address: '93.184.216.34' }];   // pública: la prueba no usa la red
  const ok = await sondearWeb('https://a.com/', { pedir: async (u, o) => { pedidos.push([u, o.method, o.redirect, !!o.signal]); return respuesta(200); }, ahora, resolver });
  assert.deepEqual(ok, { estado: 'arriba', codigo: 200, ms: 40 });
  assert.deepEqual(pedidos, [['https://a.com/', 'HEAD', 'manual', true]]);
  const r301 = await sondearWeb('https://a.com/', { pedir: async () => respuesta(301), ahora, resolver });
  assert.equal(r301.estado, 'arriba', 'redirección = responde (no se sigue)');
  const metodos = [];
  const g = await sondearWeb('https://a.com/', { pedir: async (u, o) => { metodos.push(o.method); return respuesta(o.method === 'HEAD' ? 405 : 200); }, ahora, resolver });
  assert.deepEqual(metodos, ['HEAD', 'GET']); assert.equal(g.estado, 'arriba');
  assert.equal((await sondearWeb('https://a.com/', { pedir: async () => respuesta(503), ahora, resolver })).estado, 'caido');
  const err = await sondearWeb('https://a.com/', { pedir: async () => { throw new Error('ENOTFOUND'); }, ahora, resolver });
  assert.equal(err.estado, 'caido'); assert.equal(err.codigo, null);
  assert.equal((await sondearWeb('http://a.com/', { pedir: async () => respuesta(200), ahora, resolver })).estado, 'caido', 'URL inválida no se pide');
});

test('W7 crearSitios: locales por puerto y web por sondeo; cada minuto; solo con teléfono activo; sin URL completa', async () => {
  let activo = false; let t = 0; const sondeos = []; const puertos = [];
  const s = crearSitios({
    servidores: () => ({ StorScrap: { puerto: 3000 }, Portfolio: { puerto: 5400 } }),
    web: () => [{ nombre: 'Portfolio publicado', url: 'https://maxitorrez.github.io/ruta?x=1' }],
    puertoAbierto: async (p) => { puertos.push(p); return p === 3000; },
    sondear: async (u) => { sondeos.push(u); return { estado: 'arriba', codigo: 200, ms: 85 }; },
    activo: () => activo, ahora: () => t
  });
  await s.tick();
  assert.deepEqual(puertos, []); assert.deepEqual(s.dato(), { sinDatos: true });
  activo = true; await s.tick();
  assert.deepEqual(s.dato(), { sitios: [
    { nombre: 'StorScrap', tipo: 'local', puerto: 3000, estado: 'arriba' },
    { nombre: 'Portfolio', tipo: 'local', puerto: 5400, estado: 'caido' },
    { nombre: 'Portfolio publicado', tipo: 'web', host: 'maxitorrez.github.io', estado: 'arriba', codigo: 200, ms: 85 }
  ], ts: 0 });
  t = 20_000; await s.tick();
  assert.equal(sondeos.length, 1, 'antes de 30 s no se repite');
  t = 30_000; await s.tick();
  assert.equal(sondeos.length, 2, 'cada 30 s: con el sondeo del teléfono cabe en AC-035 (≤ 1 min)');
});

test('W10 crearPendientes: se relee cada 30 s (AC-037, ≤ 1 min contando el sondeo del teléfono)', async () => {
  let t = 0; let lecturas = 0;
  const p = crearPendientes({ listar: () => [{ id: 'X', carpeta: 'C:\\x' }], leer: () => { lecturas++; return '## Pendientes\n- [ ] a'; }, activo: () => true, ahora: () => t });
  await p.tick(); t = 20_000; await p.tick();
  assert.equal(lecturas, 1);
  t = 30_000; await p.tick();
  assert.equal(lecturas, 2);
});

// ---------- W10 pendientes ----------
const RESUMEN = `# Resumen — X

Actualizado: 2026-12-10 · Estado: en curso

## 1. Retomar aquí

- [ ] esto no es de Pendientes

## 8. Pendientes

- [ ] Pagar el **dominio** \`x.com\`
- [x] Hecho ya
  - [ ] sub-tarea con sangría
- [ ] a‮b ${'z'.repeat(300)}
* [ ] con asterisco

## 9. Bitácora

- [ ] tampoco
`;

test('W10 extraerPendientes: solo la sección Pendientes, solo sin marcar, sin Markdown, recortados', () => {
  const p = extraerPendientes(RESUMEN);
  assert.equal(p[0], 'Pagar el dominio x.com');
  assert.equal(p[1], 'sub-tarea con sangría');
  assert.ok(p[2].startsWith('ab ')); assert.ok(p[2].length <= 140);
  assert.equal(p[3], 'con asterisco');
  assert.equal(p.length, 4);
  assert.deepEqual(extraerPendientes('## Pendientes\n\n- [ ] uno\n'), ['uno'], 'título sin número');
  assert.deepEqual(extraerPendientes('sin sección\n- [ ] x'), []);
  assert.equal(extraerPendientes('## 8. Pendientes\n' + Array.from({ length: 30 }, (_, i) => `- [ ] t${i}`).join('\n')).length, 10, 'tope 10 por proyecto');
});

test('W10 crearPendientes: proyectos en curso con pendientes; tope 60; solo con teléfono activo; RESUMEN real intacto', async () => {
  let activo = false;
  const leidos = [];
  const proyectos = Array.from({ length: 8 }, (_, i) => ({ id: 'P' + i, carpeta: 'C:\\x\\P' + i }));
  const p = crearPendientes({
    listar: () => proyectos,
    leer: (ruta) => { leidos.push(ruta); return ruta.includes('P0') ? '## Pendientes\n- [x] nada' : '## 8. Pendientes\n' + Array.from({ length: 12 }, (_, i) => `- [ ] t${i}`).join('\n'); },
    activo: () => activo, ahora: () => 5
  });
  await p.tick();
  assert.deepEqual(leidos, []); assert.deepEqual(p.dato(), { sinDatos: true });
  activo = true; await p.tick();
  const d = p.dato();
  assert.equal(d.ts, 5);
  assert.ok(!d.proyectos.some((x) => x.id === 'P0'), 'sin pendientes no se lista');
  assert.equal(d.proyectos.reduce((s, x) => s + x.pendientes.length, 0), 60, 'tope total 60');
  assert.ok(leidos.every((r) => r.endsWith(join('resumen', 'RESUMEN.md'))));

  // Fixture real: el RESUMEN de Las Moiras se lee y queda byte a byte igual (observación 0037)
  const real = join(process.cwd(), '..', 'resumen', 'RESUMEN.md');
  const antes = createHash('sha256').update(readFileSync(real)).digest('hex');
  const r = crearPendientes({ listar: () => [{ id: 'LasMoiras', carpeta: join(process.cwd(), '..') }], activo: () => true });
  await r.tick();
  assert.ok(r.dato().proyectos[0].pendientes.length > 0);
  assert.equal(createHash('sha256').update(readFileSync(real)).digest('hex'), antes);
});

// ---------- W8 GitHub y CI ----------
test('W8 repoDeRemoto: solo github.com/dueño/repo (https o ssh)', () => {
  assert.equal(repoDeRemoto('https://github.com/maxitorrez/Margen360.git'), 'maxitorrez/Margen360');
  assert.equal(repoDeRemoto('https://github.com/maxitorrez/maxitorrez.github.io.git\n'), 'maxitorrez/maxitorrez.github.io');
  assert.equal(repoDeRemoto('git@github.com:maxitorrez/StorScrap.git'), 'maxitorrez/StorScrap');
  for (const u of ['https://gitlab.com/a/b.git', 'https://github.com/a', 'https://github.com/a/b/c', 'https://github.com/-a/b', 'https://github.com/a/b;rm', '', null]) assert.equal(repoDeRemoto(u), null, String(u));
});

test('W8 interpretarRun: forma real de gh run list → ok / falló / en curso / sin CI', () => {
  // Forma real vista en esta PC (gh 2.103.3, 2026-12-10, maxitorrez/Margen360)
  const real = '[{"conclusion":"success","createdAt":"2026-11-29T22:00:54Z","status":"completed","workflowName":"CI"}]';
  assert.deepEqual(interpretarRun(real), { estado: 'ok', flujo: 'CI', fecha: '2026-11-29T22:00:54Z' });
  assert.equal(interpretarRun('[{"conclusion":"failure","createdAt":"2026-11-29T22:00:54Z","status":"completed","workflowName":"CI"}]').estado, 'fallo');
  assert.equal(interpretarRun('[{"conclusion":"","createdAt":"2026-11-29T22:00:54Z","status":"in_progress","workflowName":"CI"}]').estado, 'en-curso');
  assert.deepEqual(interpretarRun('[]'), { estado: 'sin-ci' });
  assert.equal(interpretarRun('basura'), null);
});

test('W8 interpretarCommit: hash corto, asunto limpio ≤ 80, fecha ISO', () => {
  assert.deepEqual(interpretarCommit('ff5ec76\x1fE6 paso 10c: widget W4\x1f2026-12-10T11:58:02-03:00\n'), { hash: 'ff5ec76', asunto: 'E6 paso 10c: widget W4', fecha: '2026-12-10T11:58:02-03:00' });
  assert.ok(interpretarCommit(`abc1234\x1fa‮b${'x'.repeat(200)}\x1f2026-12-10T11:58:02-03:00`).asunto.length <= 80);
  assert.equal(interpretarCommit('nada'), null);
});

test('W8 crearGithub: solo repos de GitHub; commit, sin subir y CI; cada 5 min; solo con teléfono activo', async () => {
  let activo = true; let t = 0; const llamadas = [];
  const salidas = {
    'git remote get-url origin': (cwd) => (cwd.endsWith('Margen360') ? 'https://github.com/maxitorrez/Margen360.git\n' : cwd.endsWith('Local') ? '' : 'https://gitlab.com/a/b.git'),
    'git log -1 --no-show-signature --format=%h%x1f%s%x1f%cI': () => 'ff5ec76\x1fCommit\x1f2026-12-10T11:58:02-03:00\n',
    'git rev-list --count @{u}..HEAD': () => '2\n',
    'gh run list': () => '[{"conclusion":"failure","createdAt":"2026-11-29T22:00:54Z","status":"completed","workflowName":"CI"}]'
  };
  const ejecutar = async (exe, args0, { cwd }) => {
    // R10-2: todo git lleva la configuración fijada adelante; se saca para comparar la orden
    if (exe === 'git') assert.deepEqual(args0.slice(0, GIT_SEGURO.length), GIT_SEGURO);
    const args = exe === 'git' ? args0.slice(GIT_SEGURO.length) : args0;
    llamadas.push([exe, ...args].join(' '));
    const clave = Object.keys(salidas).find((k) => [exe, ...args].join(' ').startsWith(k));
    const s = clave ? salidas[clave](cwd) : null;
    return s ? { codigo: 0, salida: s } : { codigo: 1, salida: '' };
  };
  const g = crearGithub({ listar: () => [{ id: 'Margen360', carpeta: 'P:\\D\\Margen360' }, { id: 'Local', carpeta: 'P:\\D\\Local' }, { id: 'Otro', carpeta: 'P:\\D\\Otro' }], ejecutar, activo: () => activo, ahora: () => t });
  await g.tick();
  assert.deepEqual(g.dato(), { repos: [{ id: 'Margen360', repo: 'maxitorrez/Margen360', commit: { hash: 'ff5ec76', asunto: 'Commit', fecha: '2026-12-10T11:58:02-03:00' }, sinSubir: 2, ci: { estado: 'fallo', flujo: 'CI', fecha: '2026-11-29T22:00:54Z' } }], ts: 0 });
  assert.ok(llamadas.includes('gh run list -R maxitorrez/Margen360 -L 1 --json status,conclusion,workflowName,createdAt'));
  const n = llamadas.length;
  t = 4 * 60_000; await g.tick(); assert.equal(llamadas.length, n, 'antes de 5 min no se repite');
  activo = false; t = 10 * 60_000; await g.tick(); assert.equal(llamadas.length, n, 'sin teléfono no corre');
});

// Revisión T-27, R10-2: un .git/config local con log.showSignature + gpg.program hacía que `git log -1` ejecutara
// un programa elegido por quien escribió el config. Fixture armado: un commit con gpgsig y un gpg.program que
// deja una marca. Control: el git sin las fijaciones SÍ la deja (la prueba ve el ataque); el de W8 no.
test('R10-2: git de W8 con la configuración fijada no ejecuta el gpg.program de un .git/config manipulado', { timeout: 60000 }, async () => {
  const d = mkdtempSync(join(tmpdir(), 'moiras-r102-'));
  try {
    const git = (args, input) => execFileSync('git', args, { cwd: d, encoding: 'utf8', input });
    git(['init', '-q']);
    const arbol = git(['mktree'], '').trim();
    const commit = `tree ${arbol}\nauthor A <a@a> 1700000000 +0000\ncommitter A <a@a> 1700000000 +0000\ngpgsig -----BEGIN PGP SIGNATURE-----\n \n xx\n -----END PGP SIGNATURE-----\n\nmensaje\n`;
    const sha = git(['hash-object', '-t', 'commit', '-w', '--stdin'], commit).trim();
    git(['update-ref', 'HEAD', sha]);
    const marca = join(d, 'marca.txt').replaceAll('\\', '/');
    const script = join(d, 'falso-gpg.sh');
    writeFileSync(script, `#!/bin/sh\necho x > "${marca}"\n`);
    git(['config', 'log.showSignature', 'true']);
    git(['config', 'gpg.program', script.replaceAll('\\', '/')]);
    // Control (mutación): sin fijar la configuración el ataque funciona
    await ejecutarLectura('git', ['log', '-1', '--format=%h'], { cwd: d });
    assert.ok(existsSync(marca), 'el fixture tiene que ejecutar el gpg.program sin las fijaciones');
    rmSync(marca);
    // W8 de verdad: las mismas órdenes que corre el tick
    const ordenes = [];
    const g = crearGithub({ listar: () => [{ id: 'x', carpeta: d }], activo: () => true, ahora: () => 1, ejecutar: async (exe, args, op) => { ordenes.push([exe, args]); return exe === 'git' ? ejecutarLectura(exe, args, op) : { codigo: 1, salida: '' }; } });
    git(['remote', 'add', 'origin', 'https://github.com/dueno/repo.git']);
    await g.tick();
    assert.ok(!existsSync(marca), 'W8 no ejecutó el gpg.program');
    assert.equal(g.dato().repos[0].commit.asunto, 'mensaje');
    for (const [exe, args] of ordenes.filter(([e]) => e === 'git')) {
      assert.deepEqual(args.slice(0, GIT_SEGURO.length), GIT_SEGURO, `${exe} ${args.join(' ')}`);
    }
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test('W8 ejecutarLectura real: git de solo lectura sobre este repo (sin shell) y el árbol no cambia', { timeout: 30000 }, async () => {
  const repo = join(process.cwd(), '..');
  const antes = execFileSync('git', ['status', '--porcelain'], { cwd: repo, encoding: 'utf8' });
  const r = await ejecutarLectura('git', ['log', '-1', '--format=%h%x1f%s%x1f%cI'], { cwd: repo });
  assert.equal(r.codigo, 0);
  assert.ok(interpretarCommit(r.salida), r.salida);
  // Desde 2026-12-14 Las Moiras tiene remoto: se compara con git directo en vez de suponerlo.
  const origen = await ejecutarLectura('git', ['remote', 'get-url', 'origin'], { cwd: repo });
  let esperado = '';
  try { esperado = execFileSync('git', ['remote', 'get-url', 'origin'], { cwd: repo, encoding: 'utf8' }); } catch { esperado = null; }
  if (esperado === null) assert.notEqual(origen.codigo, 0);
  else assert.equal(origen.salida.trim(), esperado.trim());
  assert.equal(execFileSync('git', ['status', '--porcelain'], { cwd: repo, encoding: 'utf8' }), antes);
});
