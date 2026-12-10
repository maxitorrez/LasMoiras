// FR-003 / FR-004: sesiones de Claude Code y subagentes a partir de los hooks.
// Contrato: los 11 fixtures reales (Claude Code 2.1.339) en test/fixtures/hooks/.
// El reloj es inyectado: ninguna prueba espera tiempo real.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { crearSesiones } from '../src/sesiones/sesiones.js';

const DIR = new URL('./fixtures/hooks/', import.meta.url);
const ARCHIVOS = readdirSync(DIR).filter((f) => f.endsWith('.json')).sort();
const fx = (n) => JSON.parse(readFileSync(new URL(ARCHIVOS.find((f) => f.startsWith(String(n).padStart(2, '0'))), DIR), 'utf8'));
const SID = '6d7dacbc-5dc8-44d3-aa75-ffbdaaf9fd3e';
const MIN = 60_000;

function nuevo(tope = {}) {
  const reloj = { t: Date.parse('2026-12-08T10:00:00Z') };
  const s = crearSesiones({ ahora: () => reloj.t, ...tope });
  const dar = (n, avance = 0) => { reloj.t += avance; const f = fx(n); return s.alHook(f.evento, f.cuerpo); };
  const hook = (evento, cuerpo, avance = 0) => { reloj.t += avance; return s.alHook(evento, cuerpo); };
  return { s, reloj, dar, hook };
}
const unica = (s) => { const l = s.lista(); assert.equal(l.length, 1); return l[0]; };

test('hay 11 fixtures reales', () => assert.equal(ARCHIVOS.length, 11));

// ---- Un contrato por fixture ----
test('fixture 01 post-tool-use: crea la sesión trabajando, proyecto = última carpeta del cwd', () => {
  const { s, dar } = nuevo();
  assert.equal(dar(1), null);
  const x = unica(s);
  assert.equal(x.id, SID);
  assert.equal(x.proyecto, 'e6-hooks');
  assert.equal(x.estado, 'trabajando');
  assert.equal(x.detalle, 'trabajando');
  assert.equal(x.tiempo, '0:00');
  assert.deepEqual(x.subagentes, []);
});

test('fixture 02 y 03 permission-request: la sesión pasa a espera y no se bloquea (null)', () => {
  const { s, dar } = nuevo();
  assert.equal(dar(2), null);
  assert.equal(unica(s).estado, 'espera');
  assert.equal(unica(s).detalle, 'te espera');
  assert.equal(dar(3), null);
  assert.equal(unica(s).estado, 'espera');
});

test('fixture 04 subagent-start: subagente corriendo; sin descripción se muestra el tipo', () => {
  const { s, dar } = nuevo();
  dar(4);
  const x = unica(s);
  assert.equal(x.estado, 'trabajando');
  assert.deepEqual(x.subagentes, [{ tipo: 'Explore', estado: 'corriendo', tarea: 'Explore', resumen: '', t: '0:00' }]);
});

test('fixture 05 post-tool-use (sesión principal): trabajando y levanta la espera de un permiso', () => {
  const { s, dar } = nuevo();
  dar(2); dar(3);
  assert.equal(unica(s).estado, 'espera');
  dar(5);
  assert.equal(unica(s).estado, 'trabajando');
});

test('fixtures 06 y 07 post-tool-use dentro de un subagente: cuentan como trabajo y no inventan subagentes', () => {
  const { s, dar } = nuevo();
  dar(6); dar(7);
  assert.equal(unica(s).estado, 'trabajando');
  assert.deepEqual(unica(s).subagentes, []);
});

test('fixture 08 subagent-stop: el subagente queda hecho con el resumen recortado a 300 caracteres', () => {
  const { s, dar } = nuevo();
  dar(4, 0); dar(8, 48_000);
  const sa = unica(s).subagentes[0];
  assert.equal(sa.estado, 'hecho');
  assert.equal(sa.tipo, 'Explore');
  assert.equal(sa.t, '0:48');
  assert.ok(sa.resumen.startsWith('The folder has 2 files, not counting'));
  assert.ok(sa.resumen.length <= 300);
});

test('fixture 08 sin subagent-start previo: aparece igualmente como hecho (el arranque se perdió)', () => {
  const { s, dar } = nuevo();
  dar(8);
  assert.equal(unica(s).subagentes[0].estado, 'hecho');
});

test('fixture 09 post-tool-use Agent: aporta la descripción de la tarea del subagente ya conocido (tool_response.agentId)', () => {
  const { s, dar } = nuevo();
  dar(4); dar(9);
  assert.equal(unica(s).subagentes[0].tarea, 'List files in folder');
});

test('fixture 10 stop: la sesión termina y levanta la espera', () => {
  const { s, dar } = nuevo();
  dar(2); dar(10);
  assert.equal(unica(s).estado, 'termino');
  assert.equal(unica(s).detalle, 'terminó');
});

test('fixture 11 session-end: la sesión queda cerrada', () => {
  const { s, dar } = nuevo();
  dar(1); dar(11);
  assert.equal(unica(s).estado, 'cerrada');
  assert.equal(unica(s).detalle, 'cerrada');
});

// ---- Secuencia completa ----
test('secuencia real 01..11 en orden: sesión cerrada y subagente Explore hecho con resumen y tarea', () => {
  const { s, dar } = nuevo();
  const esperado = [
    [1, 'trabajando'], [2, 'espera'], [3, 'espera'], [4, 'espera'], [5, 'trabajando'],
    [6, 'trabajando'], [7, 'trabajando'], [8, 'trabajando'], [9, 'trabajando'], [10, 'termino'], [11, 'cerrada']
  ];
  for (const [n, estado] of esperado) { dar(n, 2000); assert.equal(unica(s).estado, estado, `tras el fixture ${n}`); }
  const x = unica(s);
  assert.equal(x.subagentes.length, 1);
  assert.equal(x.subagentes[0].tipo, 'Explore');
  assert.equal(x.subagentes[0].estado, 'hecho');
  assert.equal(x.subagentes[0].tarea, 'List files in folder');
  assert.ok(x.subagentes[0].resumen.length > 0);
  assert.equal(x.subagentes[0].t, '0:08');     // start en 04, stop en 08: 4 pasos de 2 s
  assert.equal(x.tiempo, '0:20');              // 10 pasos de 2 s hasta el cierre
});

// ---- Reglas de estado ----
test('stop → termino; el próximo evento de herramienta vuelve a trabajando', () => {
  const { s, dar } = nuevo();
  dar(10);
  assert.equal(unica(s).estado, 'termino');
  dar(5);
  assert.equal(unica(s).estado, 'trabajando');
});

test('permission-request sigue en espera con subagent-start/pre-tool-use y se levanta con post-tool-use-failure', () => {
  const { s, dar, hook } = nuevo();
  dar(2);
  dar(4);
  hook('pre-tool-use', { session_id: SID, cwd: 'C:\\x\\p', tool_name: 'Bash', tool_input: {} });
  assert.equal(unica(s).estado, 'espera');
  hook('post-tool-use-failure', { session_id: SID, cwd: 'C:\\x\\p', tool_name: 'Bash' });
  assert.equal(unica(s).estado, 'trabajando');
});

test('notification permission_prompt e idle_prompt ponen la sesión en espera (según documentación, sin fixture)', () => {
  for (const tipo of ['permission_prompt', 'idle_prompt']) {
    const { s, dar, hook } = nuevo();
    dar(1);
    assert.equal(hook('notification', { session_id: SID, cwd: 'C:\\x\\p', hook_event_name: 'Notification', message: 'Claude needs your permission', notification_type: tipo }), null);
    assert.equal(unica(s).estado, 'espera', tipo);
  }
});

test('notification de otro tipo no cambia el estado (según documentación, sin fixture)', () => {
  const { s, dar, hook } = nuevo();
  dar(1);
  hook('notification', { session_id: SID, cwd: 'C:\\x\\p', message: 'ok', notification_type: 'auth_success' });
  assert.equal(unica(s).estado, 'trabajando');
});

test('session-start crea la sesión en reposo (termino) sin inventar trabajo', () => {
  const { s, hook } = nuevo();
  hook('session-start', { session_id: SID, cwd: 'P:\\Desarrollos\\Hefesto' });
  assert.equal(unica(s).estado, 'termino');
  assert.equal(unica(s).proyecto, 'Hefesto');
});

test('un evento tras session-end reabre la sesión', () => {
  const { s, dar } = nuevo();
  dar(11); dar(5);
  assert.equal(unica(s).estado, 'trabajando');
});

test('proyecto: última carpeta con barras de Windows, de Unix, con barra final y sin cwd', () => {
  const { s, hook } = nuevo();
  hook('stop', { session_id: 'a', cwd: 'P:\\Desarrollos\\LasMoiras\\' });
  hook('stop', { session_id: 'b', cwd: '/home/u/proy/' });
  hook('stop', { session_id: 'c' });
  const p = Object.fromEntries(s.lista().map((x) => [x.id, x.proyecto]));
  assert.equal(p.a, 'LasMoiras');
  assert.equal(p.b, 'proy');
  assert.equal(p.c, '(sin carpeta)');
});

test('cuerpos sin session_id o no objeto se ignoran sin lanzar', () => {
  const { s, hook } = nuevo();
  for (const c of [null, undefined, 5, 'x', [], {}, { session_id: 7 }, { session_id: '' }]) assert.equal(hook('stop', c), null);
  assert.equal(s.lista().length, 0);
});

test('evento desconocido: se ignora', () => {
  const { s, hook } = nuevo();
  assert.equal(hook('inventado', { session_id: 'a' }), null);
  assert.equal(s.lista().length, 0);
});

// ---- Descripción por pre-tool-use ----
const pre = (desc, tipo = 'Explore', sid = SID) => ({ session_id: sid, cwd: 'C:\\x\\p', tool_name: 'Agent', tool_input: { description: desc, subagent_type: tipo, prompt: 'SECRETO-DEL-PROMPT' } });

test('pre-tool-use Agent + subagent-start del mismo tipo: la tarea es la descripción', () => {
  const { s, dar, hook } = nuevo();
  hook('pre-tool-use', pre('Buscar dónde se arma el guardián'));
  dar(4);
  assert.equal(unica(s).subagentes[0].tarea, 'Buscar dónde se arma el guardián');
  assert.ok(!JSON.stringify(s.lista()).includes('SECRETO-DEL-PROMPT'));
});

test('pre-tool-use de otro tipo no se correlaciona: se muestra el tipo', () => {
  const { s, dar, hook } = nuevo();
  hook('pre-tool-use', pre('Plan para G5', 'Plan'));
  dar(4);
  assert.equal(unica(s).subagentes[0].tarea, 'Explore');
});

test('pre-tool-use de otra sesión no se correlaciona', () => {
  const { s, dar, hook } = nuevo();
  hook('pre-tool-use', pre('de otra sesión', 'Explore', 'otra'));
  dar(4);
  assert.equal(s.lista().find((x) => x.id === SID).subagentes[0].tarea, 'Explore');
});

test('dos pre-tool-use del mismo tipo se consumen en orden', () => {
  const { s, hook } = nuevo();
  hook('pre-tool-use', pre('uno'));
  hook('pre-tool-use', pre('dos'));
  const base = { session_id: SID, cwd: 'C:\\x\\p', agent_type: 'Explore' };
  hook('subagent-start', { ...base, agent_id: 'A1' });
  hook('subagent-start', { ...base, agent_id: 'A2' });
  assert.deepEqual(unica(s).subagentes.map((x) => x.tarea), ['uno', 'dos']);
});

test('pre-tool-use sin descripción, o vencido (más de 2 min), no se correlaciona', () => {
  const { s, dar, hook } = nuevo();
  hook('pre-tool-use', { session_id: SID, cwd: 'C:\\x\\p', tool_name: 'Agent', tool_input: { subagent_type: 'Explore' } });
  hook('pre-tool-use', pre('viejo'), 0);
  dar(4, 3 * MIN);
  assert.equal(unica(s).subagentes[0].tarea, 'Explore');
});

test('pre-tool-use de una herramienta que no es Agent cuenta como trabajo pero no deja descripción pendiente', () => {
  const { s, dar, hook } = nuevo();
  hook('pre-tool-use', { session_id: SID, cwd: 'C:\\x\\p', tool_name: 'Bash', tool_input: { description: 'ls', subagent_type: 'Explore' } });
  dar(4);
  assert.equal(unica(s).estado, 'trabajando');
  assert.equal(unica(s).subagentes[0].tarea, 'Explore');
});

// ---- Enmascarado y minimización ----
test('el resumen del subagente sale enmascarado (T-11/T-12)', () => {
  const { s, hook } = nuevo();
  const secreto = 'q7Zx3pW9mN2vB8kL4hJ6tR1yU5oI0eA3sD7fG2cX9bQ';
  hook('subagent-stop', { session_id: SID, cwd: 'C:\\x\\p', agent_id: 'A1', agent_type: 'Explore', last_assistant_message: `Hecho. Authorization: Bearer ${secreto} y token=abc123 y ${secreto}` });
  const r = unica(s).subagentes[0].resumen;
  assert.ok(!r.includes(secreto));
  assert.ok(!r.includes('abc123'));
  assert.ok(r.includes('***'));
});

test('se enmascara antes de recortar: un secreto que cruza el límite de 300 no queda a medias', () => {
  const { s, hook } = nuevo();
  const secreto = 'q7Zx3pW9mN2vB8kL4hJ6tR1yU5oI0eA3sD7fG2cX9bQ';
  hook('subagent-stop', { session_id: SID, cwd: 'x\\p', agent_id: 'A1', agent_type: 'Explore', last_assistant_message: 'a'.repeat(280) + ' ' + secreto });
  assert.ok(!unica(s).subagentes[0].resumen.includes(secreto.slice(0, 20)));
  assert.ok(unica(s).subagentes[0].resumen.length <= 300);
});

test('descripción de tarea y tipo también salen enmascarados y acotados', () => {
  const { s, hook } = nuevo();
  hook('pre-tool-use', pre('Usar token=SUPERSECRETO en la prueba ' + 'x'.repeat(300), 'Explore'));
  hook('subagent-start', { session_id: SID, cwd: 'C:\\x\\p', agent_id: 'A1', agent_type: 'Explore' });
  const t = unica(s).subagentes[0].tarea;
  assert.ok(!t.includes('SUPERSECRETO'));
  assert.ok(t.length <= 120);
});

test('nada del cuerpo se guarda completo: ni rutas, ni transcript, ni herramientas, ni respuestas', () => {
  const { s, dar } = nuevo();
  for (let n = 1; n <= 10; n++) dar(n);
  const texto = JSON.stringify(s.lista());
  for (const prohibido of ['transcript', 'maxit', 'P:\\\\', 'whoami', 'tool_response', 'permission_suggestions', 'task-observer', 'prompt_id']) {
    assert.ok(!texto.includes(prohibido), 'no debe contener ' + prohibido);
  }
});

// ---- Inactividad, cierre y topes ----
test('15 min sin eventos: inactiva; un evento nuevo la vuelve a trabajando', () => {
  const { s, reloj, dar } = nuevo();
  dar(5);
  reloj.t += 14 * MIN + 59_000;
  assert.equal(unica(s).estado, 'trabajando');
  reloj.t += 1000;
  assert.equal(unica(s).estado, 'inactiva');
  assert.equal(unica(s).detalle, 'inactiva');
  dar(5);
  assert.equal(unica(s).estado, 'trabajando');
});

test('una sesión que terminó también pasa a inactiva a los 15 min', () => {
  const { s, reloj, dar } = nuevo();
  dar(10); reloj.t += 15 * MIN;
  assert.equal(unica(s).estado, 'inactiva');
});

test('sesión cerrada: se quita a los 10 min', () => {
  const { s, reloj, dar } = nuevo();
  dar(11);
  reloj.t += 10 * MIN - 1;
  assert.equal(s.lista().length, 1);
  reloj.t += 1;
  assert.equal(s.lista().length, 0);
});

test('tiempo: m:ss bajo una hora y «h hh» desde la hora', () => {
  const { s, reloj, dar } = nuevo();
  dar(5);
  reloj.t += 65_000; assert.equal(unica(s).tiempo, '1:05');
  reloj.t += 24 * MIN;
  assert.equal(unica(s).tiempo, '25:05');
  const { s: s2, reloj: r2, dar: d2 } = nuevo();
  d2(5); r2.t += 65 * MIN;
  assert.equal(unica(s2).tiempo, '1 h 05');
});

test('tope de 50 sesiones: se descartan las más viejas por último evento', () => {
  const { s, reloj, hook } = nuevo();
  for (let i = 0; i < 51; i++) { hook('stop', { session_id: 's' + i, cwd: 'C:\\p' + i }); reloj.t += 1000; }
  const ids = s.lista().map((x) => x.id);
  assert.equal(ids.length, 50);
  assert.ok(!ids.includes('s0'));
  assert.ok(ids.includes('s50'));
});

test('tope de 200 subagentes: se descartan los más viejos', () => {
  const { s, reloj, hook } = nuevo();
  for (let i = 0; i < 201; i++) { hook('subagent-start', { session_id: 's' + (i % 3), cwd: 'C:\\p', agent_id: 'a' + i, agent_type: 'T' + i }); reloj.t += 10; }
  const tipos = s.lista().flatMap((x) => x.subagentes.map((sa) => sa.tipo));
  assert.equal(tipos.length, 200);
  assert.ok(!tipos.includes('T0'));
  assert.ok(tipos.includes('T200'));
});

test('orden de la lista: las que esperan primero, luego por antigüedad', () => {
  const { s, reloj, hook } = nuevo();
  hook('post-tool-use', { session_id: 'a', cwd: 'C:\\A' }); reloj.t += 1000;
  hook('post-tool-use', { session_id: 'b', cwd: 'C:\\B' }); reloj.t += 1000;
  hook('permission-request', { session_id: 'b', cwd: 'C:\\B' });
  assert.deepEqual(s.lista().map((x) => x.id), ['b', 'a']);
});

// W2 (T-24): la sesión recuerda su transcript solo si la ruta es válida; la lista nunca lo expone.
test('transcriptDe: guarda la ruta validada del hook; inválida → null; la lista no la muestra', () => {
  const vistas = [];
  const reloj = { t: 1 };
  const s = crearSesiones({ ahora: () => reloj.t, validarRuta: (r) => { vistas.push(r); return r === 'C:\\ok.jsonl' ? r : null; } });
  s.alHook('post-tool-use', { session_id: 'a', cwd: 'C:\\A', transcript_path: 'C:\\ok.jsonl' });
  s.alHook('post-tool-use', { session_id: 'b', cwd: 'C:\\B', transcript_path: 'C:\\..\\malo.jsonl' });
  assert.equal(s.transcriptDe('a'), 'C:\\ok.jsonl');
  assert.equal(s.transcriptDe('b'), null);
  assert.equal(s.transcriptDe('no-existe'), null);
  assert.ok(!JSON.stringify(s.lista()).includes('jsonl'));
  s.alHook('stop', { session_id: 'a', transcript_path: 'C:\\ok.jsonl' });
  assert.equal(vistas.filter((r) => r === 'C:\\ok.jsonl').length, 1, 'la ruta se valida una vez por sesión');
});

test('fixture real 10 stop: trae transcript_path y la sesión lo toma (con validador que acepta)', () => {
  const f = fx(10);
  assert.equal(typeof f.cuerpo.transcript_path, 'string');
  const s = crearSesiones({ validarRuta: (r) => r });
  s.alHook(f.evento, f.cuerpo);
  assert.equal(s.transcriptDe(SID), f.cuerpo.transcript_path);
});
