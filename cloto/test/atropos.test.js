// FR-005/FR-006, BR-004/BR-005, AC-012..015, SEC-23: ciclo de vida de un permiso con reloj y temporizador inyectados.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { crearAtropos, VIGENCIA_MS, CONFIRMACION_MS } from '../src/atropos/atropos.js';

const fx = (f) => JSON.parse(readFileSync(new URL('./fixtures/hooks/' + f, import.meta.url), 'utf8')).cuerpo;
const SESION = 's-1';
const CWD = 'P:\\Desarrollos\\LasMoiras';
const permiso = (tool_name, tool_input, extra = {}) => ({ session_id: SESION, cwd: CWD, hook_event_name: 'PermissionRequest', tool_name, tool_input, ...extra });
const NORMAL = () => permiso('Bash', { command: 'npm test' });
const ALTO = () => permiso('Bash', { command: 'git push origin main' });
const ALLOW = { hookSpecificOutput: { hookEventName: 'PermissionRequest', decision: { behavior: 'allow' } } };
const DENY = { hookSpecificOutput: { hookEventName: 'PermissionRequest', decision: { behavior: 'deny', message: 'Denegado desde el teléfono (Las Moiras)' } } };

/** Reloj y temporizador falsos: avanzar() dispara los vencimientos en orden. */
function banco(opciones = {}) {
  let t = 1_000_000;
  const tareas = [];
  const anotaciones = [];
  let n = 0;
  const atropos = crearAtropos({
    ahora: () => t,
    programar: (fn, ms) => { const tarea = { en: t + ms, fn, vivo: true }; tareas.push(tarea); return () => { tarea.vivo = false; }; },
    registro: { anotar: (x) => anotaciones.push(x) },
    aleatorio: () => 'id' + String(++n).padStart(20, '0'),
    ...opciones
  });
  const avanzar = (ms) => {
    const meta = t + ms;
    for (;;) {
      const sig = tareas.filter((x) => x.vivo && x.en <= meta).sort((a, b) => a.en - b.en)[0];
      if (!sig) break;
      sig.vivo = false; t = Math.max(t, sig.en); sig.fn();
    }
    t = meta;
  };
  return { atropos, avanzar, anotaciones, ahora: () => t };
}
const pendiente = (p) => { const o = { resuelto: false }; p.then((v) => { o.resuelto = true; o.valor = v; }); return o; };
const tick = () => new Promise((r) => setImmediate(r));

test('un permission-request abre un permiso con id de 128 bits, vence a 120 s y deja el hook abierto', async () => {
  const { atropos, ahora } = banco();
  const p = pendiente(atropos.alHook('permission-request', NORMAL()));
  await tick();
  assert.equal(p.resuelto, false, 'el hook queda abierto');
  const [x, ...resto] = atropos.pendientes();
  assert.equal(resto.length, 0);
  assert.deepEqual(Object.keys(x).sort(), ['creado', 'detalle', 'herramienta', 'id', 'motivos', 'proyecto', 'riesgo', 'sesion', 'vence']);
  assert.equal(x.sesion, SESION); assert.equal(x.proyecto, 'LasMoiras'); assert.equal(x.herramienta, 'Bash');
  assert.equal(x.detalle, 'npm test'); assert.equal(x.riesgo, 'normal'); assert.deepEqual(x.motivos, []);
  assert.equal(x.creado, ahora()); assert.equal(x.vence, ahora() + VIGENCIA_MS); assert.equal(VIGENCIA_MS, 120_000);
});

test('el id real es aleatorio (128 bits en base64url) y distinto por permiso', async () => {
  const { atropos } = banco({ aleatorio: undefined });
  atropos.alHook('permission-request', NORMAL());
  atropos.alHook('permission-request', NORMAL());
  const [a, b] = atropos.pendientes();
  assert.match(a.id, /^[A-Za-z0-9_-]{22}$/);
  assert.notEqual(a.id, b.id);
});

test('AC-012: aprobar un permiso normal responde allow y nada más (sin updatedInput ni updatedPermissions)', async () => {
  const { atropos } = banco();
  const p = atropos.alHook('permission-request', NORMAL());
  const { id } = atropos.pendientes()[0];
  assert.deepEqual(atropos.decidir(id, { decision: 'aprobar' }, 'd1'), { status: 200, cuerpo: { resultado: 'aplicado' } });
  const r = await p;
  assert.deepEqual(r, ALLOW);
  const txt = JSON.stringify(r);
  assert.ok(!txt.includes('updatedInput') && !txt.includes('updatedPermissions') && !txt.includes('interrupt'));
  assert.deepEqual(atropos.pendientes(), []);
});

test('AC-013: denegar responde deny con mensaje y sin updatedInput', async () => {
  const { atropos } = banco();
  const p = atropos.alHook('permission-request', NORMAL());
  const { id } = atropos.pendientes()[0];
  assert.deepEqual(atropos.decidir(id, { decision: 'denegar' }, 'd1'), { status: 200, cuerpo: { resultado: 'aplicado' } });
  const r = await p;
  assert.deepEqual(r, DENY);
  assert.ok(!JSON.stringify(r).includes('updatedInput'));
});

test('AC-014: riesgo alto, un solo toque no aprueba; entrega un token de 5 s; el segundo toque aprueba', async () => {
  const { atropos, ahora } = banco();
  const p = pendiente(atropos.alHook('permission-request', ALTO()));
  const x = atropos.pendientes()[0];
  assert.equal(x.riesgo, 'alto'); assert.ok(x.motivos.includes('publica cambios'));
  const r1 = atropos.decidir(x.id, { decision: 'aprobar' }, 'd1');
  assert.equal(r1.status, 200); assert.equal(r1.cuerpo.resultado, 'requiere-confirmacion');
  assert.equal(r1.cuerpo.vence, ahora() + CONFIRMACION_MS); assert.equal(CONFIRMACION_MS, 5000);
  assert.match(r1.cuerpo.confirmacion, /^[A-Za-z0-9_-]{22,}$/);
  await tick(); assert.equal(p.resuelto, false, 'un toque no aprueba');
  assert.equal(atropos.pendientes().length, 1);
  assert.deepEqual(atropos.decidir(x.id, { decision: 'aprobar', confirmacion: r1.cuerpo.confirmacion }, 'd1'), { status: 200, cuerpo: { resultado: 'aplicado' } });
  await tick(); assert.deepEqual(p.valor, ALLOW);
});

test('el token de confirmación es de un solo uso: reusarlo, o usar uno reemplazado, da 409 y el permiso sigue pendiente', async () => {
  const { atropos } = banco();
  const p = pendiente(atropos.alHook('permission-request', ALTO()));
  const { id } = atropos.pendientes()[0];
  const a = atropos.decidir(id, { decision: 'aprobar' }, 'd1').cuerpo.confirmacion;
  const b = atropos.decidir(id, { decision: 'aprobar' }, 'd1').cuerpo.confirmacion;
  assert.notEqual(a, b);
  assert.deepEqual(atropos.decidir(id, { decision: 'aprobar', confirmacion: a }, 'd1'), { status: 409, cuerpo: { error: 'confirmacion-invalida' } });
  assert.deepEqual(atropos.decidir(id, { decision: 'aprobar', confirmacion: 'x'.repeat(22) }, 'd1'), { status: 409, cuerpo: { error: 'confirmacion-invalida' } });
  assert.deepEqual(atropos.decidir(id, { decision: 'aprobar', confirmacion: '' }, 'd1').status, 409);
  await tick(); assert.equal(p.resuelto, false);
  assert.equal(atropos.decidir(id, { decision: 'aprobar', confirmacion: b }, 'd1').cuerpo.resultado, 'aplicado');
  await tick(); assert.deepEqual(p.valor, ALLOW);
});

test('el token de confirmación vence a los 5 s: 409 y se puede pedir otro', async () => {
  const { atropos, avanzar } = banco();
  const p = pendiente(atropos.alHook('permission-request', ALTO()));
  const { id } = atropos.pendientes()[0];
  const t = atropos.decidir(id, { decision: 'aprobar' }, 'd1').cuerpo.confirmacion;
  avanzar(CONFIRMACION_MS + 1);
  assert.deepEqual(atropos.decidir(id, { decision: 'aprobar', confirmacion: t }, 'd1'), { status: 409, cuerpo: { error: 'confirmacion-invalida' } });
  await tick(); assert.equal(p.resuelto, false);
  const t2 = atropos.decidir(id, { decision: 'aprobar' }, 'd1');
  assert.equal(t2.cuerpo.resultado, 'requiere-confirmacion');
  assert.equal(atropos.decidir(id, { decision: 'aprobar', confirmacion: t2.cuerpo.confirmacion }, 'd1').cuerpo.resultado, 'aplicado');
});

test('un token de un permiso no sirve en otro', async () => {
  const { atropos } = banco();
  atropos.alHook('permission-request', ALTO());
  atropos.alHook('permission-request', permiso('Bash', { command: 'npm publish' }));
  const [p1, p2] = atropos.pendientes();
  const t1 = atropos.decidir(p1.id, { decision: 'aprobar' }, 'd1').cuerpo.confirmacion;
  atropos.decidir(p2.id, { decision: 'aprobar' }, 'd1');
  assert.equal(atropos.decidir(p2.id, { decision: 'aprobar', confirmacion: t1 }, 'd1').status, 409);
});

test('denegar un permiso de riesgo alto no pide confirmación; un token sobre un permiso normal se ignora', async () => {
  const { atropos } = banco();
  const p = atropos.alHook('permission-request', ALTO());
  const { id } = atropos.pendientes()[0];
  assert.equal(atropos.decidir(id, { decision: 'denegar' }, 'd1').cuerpo.resultado, 'aplicado');
  assert.deepEqual(await p, DENY);
  const q = atropos.alHook('permission-request', NORMAL());
  const { id: id2 } = atropos.pendientes()[0];
  assert.equal(atropos.decidir(id2, { decision: 'aprobar', confirmacion: 'cualquiera' }, 'd1').cuerpo.resultado, 'aplicado');
  assert.deepEqual(await q, ALLOW);
});

test('SEC-23: decisión doble → ya-respondido (idempotente) y no cambia lo que se devolvió al hook', async () => {
  const { atropos } = banco();
  const p = atropos.alHook('permission-request', NORMAL());
  const { id } = atropos.pendientes()[0];
  atropos.decidir(id, { decision: 'aprobar' }, 'd1');
  for (const d of ['aprobar', 'denegar']) assert.deepEqual(atropos.decidir(id, { decision: d }, 'd2'), { status: 200, cuerpo: { resultado: 'ya-respondido' } });
  assert.deepEqual(await p, ALLOW);
});

test('SEC-23 / AC-012: vencido a los 120 s → el hook recibe respuesta vacía, la decisión tardía da 409 vencido y se registra', async () => {
  const { atropos, avanzar, anotaciones } = banco();
  const p = pendiente(atropos.alHook('permission-request', NORMAL()));
  const { id } = atropos.pendientes()[0];
  avanzar(VIGENCIA_MS - 1);
  await tick(); assert.equal(p.resuelto, false);
  avanzar(1);
  await tick(); assert.equal(p.resuelto, true); assert.equal(p.valor, null, 'decide la terminal');
  assert.deepEqual(atropos.pendientes(), []);
  assert.deepEqual(atropos.decidir(id, { decision: 'aprobar' }, 'd1'), { status: 409, cuerpo: { error: 'vencido' } });
  assert.ok(anotaciones.some((a) => a.tipo === 'permiso' && a.resultado === 'vencido' && a.detalle.includes(id)));
});

test('decisión tardía aunque el temporizador no haya corrido (reloj adelantado) → 409 vencido, sin aplicar', async () => {
  const { atropos, ahora } = banco();
  let t = ahora();
  const b = banco({ ahora: () => t, programar: () => () => {} });
  const p = pendiente(b.atropos.alHook('permission-request', NORMAL()));
  const { id } = b.atropos.pendientes()[0];
  t += VIGENCIA_MS;
  assert.deepEqual(b.atropos.decidir(id, { decision: 'aprobar' }, 'd1'), { status: 409, cuerpo: { error: 'vencido' } });
  await tick(); assert.equal(p.valor, null);
  assert.equal(atropos.pendientes().length, 0);
});

test('404: id desconocido, y tras un «reinicio» (instancia nueva) el id viejo no existe (T-22)', async () => {
  const a = banco().atropos;
  a.alHook('permission-request', ALTO());
  const { id } = a.pendientes()[0];
  const token = a.decidir(id, { decision: 'aprobar' }, 'd1').cuerpo.confirmacion;
  const nueva = banco().atropos;
  assert.equal(nueva.decidir(id, { decision: 'aprobar', confirmacion: token }, 'd1').status, 404);
  assert.equal(nueva.decidir('no-existe', { decision: 'denegar' }, 'd1').status, 404);
  assert.deepEqual(nueva.pendientes(), []);
});

test('400: decisión fuera de los dos valores, campos de más o cuerpo que no es objeto', async () => {
  const { atropos } = banco();
  atropos.alHook('permission-request', NORMAL());
  const { id } = atropos.pendientes()[0];
  for (const c of [{ decision: 'allow' }, { decision: 'siempre' }, {}, { decision: 'aprobar', updatedInput: { command: 'x' } }, { decision: 'aprobar', updatedPermissions: [] },
    { decision: 'aprobar', confirmacion: 5 }, { decision: 'aprobar', extra: 1 }, null, 'aprobar', [], 5, undefined])
    assert.equal(atropos.decidir(id, c, 'd1').status, 400, JSON.stringify(c));
  assert.equal(atropos.pendientes().length, 1, 'ninguna decisión mal formada aplicó');
});

test('AC-015: un post-tool-use con la misma herramienta y entrada cierra el permiso (orden de claves irrelevante) y responde vacío al hook', async () => {
  const { atropos, anotaciones } = banco();
  const p = pendiente(atropos.alHook('permission-request', permiso('Bash', { command: 'npm test', description: 'prueba' })));
  const { id } = atropos.pendientes()[0];
  await atropos.alHook('post-tool-use', permiso('Bash', { description: 'prueba', command: 'npm test' }, { hook_event_name: 'PostToolUse', tool_response: {} }));
  await tick(); assert.equal(p.valor, null);
  assert.deepEqual(atropos.pendientes(), []);
  assert.deepEqual(atropos.decidir(id, { decision: 'aprobar' }, 'd1'), { status: 200, cuerpo: { resultado: 'ya-respondido' } });
  assert.ok(anotaciones.some((a) => a.resultado === 'cerrado-por-terminal' && a.detalle.includes(id)));
});

test('AC-015: post-tool-use-failure también cierra; otra herramienta, otra entrada u otra sesión no cierran', async () => {
  const { atropos } = banco();
  const p = pendiente(atropos.alHook('permission-request', permiso('Bash', { command: 'npm test' })));
  await atropos.alHook('post-tool-use', permiso('Bash', { command: 'npm run build' }));
  await atropos.alHook('post-tool-use', permiso('PowerShell', { command: 'npm test' }));
  await atropos.alHook('post-tool-use', { ...permiso('Bash', { command: 'npm test' }), session_id: 'otra' });
  await atropos.alHook('pre-tool-use', permiso('Bash', { command: 'npm test' }));
  await atropos.alHook('stop', { session_id: 'otra', cwd: CWD });
  await tick(); assert.equal(p.resuelto, false); assert.equal(atropos.pendientes().length, 1);
  await atropos.alHook('post-tool-use-failure', permiso('Bash', { command: 'npm test' }));
  await tick(); assert.equal(p.valor, null); assert.equal(atropos.pendientes().length, 0);
});

test('AC-015: stop y session-end cierran todos los permisos de esa sesión', async () => {
  for (const evento of ['stop', 'session-end']) {
    const { atropos } = banco();
    const a = pendiente(atropos.alHook('permission-request', NORMAL()));
    const b = pendiente(atropos.alHook('permission-request', ALTO()));
    const otra = pendiente(atropos.alHook('permission-request', { ...NORMAL(), session_id: 'otra' }));
    await atropos.alHook(evento, { session_id: SESION });
    await tick();
    assert.equal(a.valor, null); assert.equal(b.valor, null); assert.equal(otra.resuelto, false, evento);
    assert.equal(atropos.pendientes().length, 1);
  }
});

test('cierre con los fixtures reales: 05 (post-tool-use), 10 (stop) y 11 (session-end) cierran permisos con la forma real de Claude Code', async () => {
  const post = fx('05-post-tool-use.json');
  const peticion = { ...fx('02-permission-request.json'), tool_name: post.tool_name, tool_input: post.tool_input };   // misma sesión y herramienta que el post real
  let b = banco();
  let p = pendiente(b.atropos.alHook('permission-request', peticion));
  await b.atropos.alHook('post-tool-use', post);
  await tick(); assert.equal(p.valor, null); assert.equal(b.atropos.pendientes().length, 0);
  for (const f of ['10-stop.json', '11-session-end.json']) {
    b = banco();
    p = pendiente(b.atropos.alHook('permission-request', fx('03-permission-request.json')));
    assert.equal(b.atropos.pendientes().length, 1);
    await b.atropos.alHook(f.includes('stop') ? 'stop' : 'session-end', fx(f));
    await tick(); assert.equal(p.valor, null, f);
  }
});

test('con los fixtures reales 02 y 03, el permiso lleva el comando completo y el proyecto', async () => {
  const { atropos } = banco();
  atropos.alHook('permission-request', fx('03-permission-request.json'));
  atropos.alHook('permission-request', fx('02-permission-request.json'));
  const [a, b] = atropos.pendientes();
  assert.equal(a.proyecto, 'e6-hooks');
  assert.equal(a.detalle, fx('03-permission-request.json').tool_input.command);
  assert.equal(b.detalle, fx('02-permission-request.json').tool_input.command, 'completo, con saltos de línea');
  assert.equal(b.riesgo, 'alto');
});

test('FR-005 A1: varios a la vez, el más viejo primero', async () => {
  const { atropos, avanzar } = banco();
  atropos.alHook('permission-request', permiso('Bash', { command: 'uno' }));
  avanzar(10);
  atropos.alHook('permission-request', permiso('Bash', { command: 'dos' }));
  avanzar(10);
  atropos.alHook('permission-request', permiso('Bash', { command: 'tres' }));
  assert.deepEqual(atropos.pendientes().map((p) => p.detalle), ['uno', 'dos', 'tres']);
});

test('si el hook cierra la conexión antes de que se decida (terminal respondió o timeout del hook), el permiso se cierra', async () => {
  const { atropos } = banco();
  let cerrar;
  const p = pendiente(atropos.alHook('permission-request', NORMAL(), { alCerrar: (fn) => { cerrar = fn; } }));
  const { id } = atropos.pendientes()[0];
  cerrar();
  await tick(); assert.equal(p.valor, null); assert.equal(atropos.pendientes().length, 0);
  assert.deepEqual(atropos.decidir(id, { decision: 'aprobar' }, 'd1'), { status: 200, cuerpo: { resultado: 'ya-respondido' } });
});

test('cerrarTodo (Cloto apagándose) responde vacío a todos los hooks abiertos', async () => {
  const { atropos } = banco();
  const a = pendiente(atropos.alHook('permission-request', NORMAL()));
  const b = pendiente(atropos.alHook('permission-request', ALTO()));
  atropos.cerrarTodo();
  await tick(); assert.equal(a.valor, null); assert.equal(b.valor, null); assert.deepEqual(atropos.pendientes(), []);
});

test('pedidos inválidos o sin sesión no abren permiso: se responde vacío para que decida la terminal', async () => {
  const { atropos } = banco();
  for (const c of [null, 'x', [], {}, { session_id: 'a' }, { tool_name: 'Bash', tool_input: {} }, { session_id: 5, tool_name: 'Bash' }]) assert.equal(await atropos.alHook('permission-request', c), null);
  assert.deepEqual(atropos.pendientes(), []);
  assert.equal(await atropos.alHook('evento-raro', NORMAL()), null);
});

test('tope de permisos abiertos: pasado el tope el hook recibe respuesta vacía (decide la terminal)', async () => {
  const { atropos } = banco();
  for (let i = 0; i < 20; i++) atropos.alHook('permission-request', permiso('Bash', { command: 'c' + i }));
  assert.equal(atropos.pendientes().length, 20);
  assert.equal(await atropos.alHook('permission-request', permiso('Bash', { command: 'extra' })), null);
  assert.equal(atropos.pendientes().length, 20);
});

test('los permisos cerrados se olvidan a los 10 minutos (después de eso el id da 404)', async () => {
  const { atropos, avanzar } = banco();
  atropos.alHook('permission-request', NORMAL());
  const { id } = atropos.pendientes()[0];
  atropos.decidir(id, { decision: 'denegar' }, 'd1');
  avanzar(9 * 60_000);
  assert.equal(atropos.decidir(id, { decision: 'denegar' }, 'd1').cuerpo.resultado, 'ya-respondido');
  avanzar(2 * 60_000);
  assert.equal(atropos.decidir(id, { decision: 'denegar' }, 'd1').status, 404);
});

// ---- Detalle que ve el teléfono (§3) ----
test('T-09: el comando de Bash llega completo, sin truncar, aunque pase de 4.000 caracteres', () => {
  const { atropos } = banco();
  const cmd = 'echo ' + 'x'.repeat(9000) + ' && git push';
  atropos.alHook('permission-request', permiso('Bash', { command: cmd }));
  assert.equal(atropos.pendientes()[0].detalle, cmd);
});

test('T-12: el detalle sale enmascarado (Bearer, token=, claves largas) y se enmascara antes de recortar', () => {
  const { atropos } = banco();
  atropos.alHook('permission-request', permiso('Bash', { command: 'curl -H "Authorization: Bearer abc123SECRETO" https://x && export TOKEN=hunter2valor' }));
  const d = atropos.pendientes()[0].detalle;
  assert.ok(!d.includes('abc123SECRETO') && !d.includes('hunter2valor'), d);
  assert.ok(d.includes('Bearer ***') && d.includes('TOKEN=***'));
  const clave = 'AKIA' + 'ABCDEFGHIJKLMNOP';
  atropos.alHook('permission-request', permiso('Write', { file_path: CWD + '\\a.txt', content: 'x'.repeat(3990) + ' ' + clave }));
  const w = atropos.pendientes()[1].detalle;
  assert.ok(!w.includes(clave) && !w.includes('AKIA'), 'una clave cortada por el recorte no se filtra');
});

test('§3 Write: ruta + contenido; el contenido se recorta a 4.000 con la marca; la ruta nunca', () => {
  const { atropos } = banco();
  const ruta = CWD + '\\' + 'carpeta\\'.repeat(60) + 'a.txt';
  atropos.alHook('permission-request', permiso('Write', { file_path: ruta, content: 'z'.repeat(5000) }));
  const d = atropos.pendientes()[0].detalle;
  assert.ok(d.startsWith(ruta + '\n'), 'ruta íntegra');
  assert.match(d, /… \(recortado: 1000 caracteres más\)$/);
  assert.equal(d.slice(ruta.length + 1).replace(/… \(recortado: 1000 caracteres más\)$/, '').length, 4000);
  atropos.alHook('permission-request', permiso('Write', { file_path: CWD + '\\b.txt', content: 'corto' }));
  assert.equal(atropos.pendientes()[1].detalle, CWD + '\\b.txt\ncorto');
});

test('§3 Edit: old_string → new_string; MultiEdit lista cada cambio', () => {
  const { atropos } = banco();
  atropos.alHook('permission-request', permiso('Edit', { file_path: CWD + '\\a.js', old_string: 'viejo', new_string: 'nuevo' }));
  assert.equal(atropos.pendientes()[0].detalle, CWD + '\\a.js\nviejo\n→\nnuevo');
  atropos.alHook('permission-request', permiso('MultiEdit', { file_path: CWD + '\\a.js', edits: [{ old_string: 'a', new_string: 'b' }, { old_string: 'c', new_string: 'd' }] }));
  assert.equal(atropos.pendientes()[1].detalle, CWD + '\\a.js\na\n→\nb\n---\nc\n→\nd');
});

test('§3 MCP y otras: nombre + tool_input en JSON compacto, enmascarado y recortado a 4.000', () => {
  const { atropos } = banco();
  atropos.alHook('permission-request', permiso('mcp__slack__send_message', { canal: 'x', texto: 'hola', token: 'abcdefSECRETO' }));
  const d = atropos.pendientes()[0].detalle;
  assert.ok(d.startsWith('mcp__slack__send_message {"canal":"x","texto":"hola"'), d);
  assert.ok(!d.includes('abcdefSECRETO'));
  atropos.alHook('permission-request', permiso('mcp__x__leer', { t: 'y'.repeat(6000) }));
  assert.match(atropos.pendientes()[1].detalle, /… \(recortado: \d+ caracteres más\)$/);
});

test('el proyecto es la última carpeta del cwd (también con barras normales o sin cwd)', () => {
  const { atropos } = banco();
  atropos.alHook('permission-request', { ...NORMAL(), cwd: 'C:/a/b/Proyecto/' });
  atropos.alHook('permission-request', { ...NORMAL(), cwd: undefined });
  assert.deepEqual(atropos.pendientes().map((p) => p.proyecto), ['Proyecto', '(sin carpeta)']);
});

// ---- Registro (T-11) ----
test('T-11: cada decisión y cada pedido de confirmación se registran con dispositivo, id, herramienta, riesgo y resultado; sin credenciales', async () => {
  const { atropos, anotaciones } = banco();
  atropos.alHook('permission-request', permiso('Bash', { command: 'git push --force TOKEN=zzz9999' }));
  const { id } = atropos.pendientes()[0];
  const t = atropos.decidir(id, { decision: 'aprobar' }, 'disp-7').cuerpo.confirmacion;
  atropos.decidir(id, { decision: 'aprobar', confirmacion: t }, 'disp-7');
  const reg = anotaciones.filter((a) => a.tipo === 'permiso');
  assert.deepEqual(reg.map((a) => a.resultado), ['confirmacion-pedida', 'aprobado']);
  for (const a of reg) {
    assert.equal(a.dispositivo, 'disp-7');
    assert.ok(a.detalle.includes(id) && a.detalle.includes('Bash') && a.detalle.includes('alto'), a.detalle);
    assert.ok(!a.detalle.includes(t), 'el token de confirmación no se registra');
  }
});

test('un permiso denegado se registra como denegado', () => {
  const { atropos, anotaciones } = banco();
  atropos.alHook('permission-request', NORMAL());
  atropos.decidir(atropos.pendientes()[0].id, { decision: 'denegar' }, 'd1');
  assert.equal(anotaciones.at(-1).resultado, 'denegado');
});
