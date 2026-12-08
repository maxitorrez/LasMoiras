// Instalador de hooks de Las Moiras en ~/.claude/settings.json (paso 5; REG-02, REG-03)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { instalarEn, quitarDe, esNuestro, EVENTOS } from '../hooks.mjs';

// Forma real de los hooks del Señor (2026-12-08): SessionStart 1, PreToolUse 1, PostToolUse 2 grupos
const actual = {
  permissions: { defaultMode: 'auto' },
  hooks: {
    SessionStart: [{ hooks: [{ type: 'command', command: 'node ~/.claude/hooks/ares-inicio.mjs' }] }],
    PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: 'node ~/.claude/hooks/bloquear-escritura-shell.mjs' }] }],
    PostToolUse: [
      { matcher: 'Edit|Write', hooks: [{ type: 'command', command: 'node ~/.claude/hooks/revisar-orden-ids.mjs' }] },
      { matcher: 'Bash', hooks: [{ type: 'command', command: 'node ~/.claude/hooks/revisar-escritura.mjs' }] }
    ]
  },
  theme: 'dark'
};
const copia = (x) => JSON.parse(JSON.stringify(x));

test('los 10 eventos de Las Moiras', () => {
  assert.deepEqual(EVENTOS.map(([e]) => e).sort(), ['Notification', 'PermissionRequest', 'PostToolUse', 'PostToolUseFailure', 'PreToolUse',
    'SessionEnd', 'SessionStart', 'Stop', 'SubagentStart', 'SubagentStop']);
});

test('instalar agrega un grupo http por evento, sin tocar los hooks existentes (REG-02)', () => {
  const r = instalarEn(copia(actual));
  assert.notDeepEqual(r, actual, 'instalar tiene que cambiar algo');
  for (const [evento] of EVENTOS) assert.ok(r.hooks[evento].some((g) => g.hooks.every(esNuestro)), evento);
  assert.deepEqual(r.hooks.SessionStart[0], actual.hooks.SessionStart[0]);
  assert.deepEqual(r.hooks.PreToolUse[0], actual.hooks.PreToolUse[0]);
  assert.deepEqual(r.hooks.PostToolUse.slice(0, 2), actual.hooks.PostToolUse);
  assert.deepEqual(r.permissions, actual.permissions);
  assert.equal(r.theme, 'dark');
});

test('cada hook nuestro: http a 127.0.0.1:5330, token por variable permitida, sin decisión forzada', () => {
  const r = instalarEn(copia(actual));
  const nuestros = Object.values(r.hooks).flat().flatMap((g) => g.hooks).filter(esNuestro);
  assert.equal(nuestros.length, 10);
  for (const h of nuestros) {
    assert.equal(h.type, 'http');
    assert.match(h.url, /^http:\/\/127\.0\.0\.1:5330\/hooks\/v1\/[a-z-]+$/);
    assert.deepEqual(h.headers, { Authorization: 'Bearer $LASMOIRAS_HOOK_TOKEN' });
    assert.deepEqual(h.allowedEnvVars, ['LASMOIRAS_HOOK_TOKEN']);
    assert.equal(h.onFailure, undefined, 'si Cloto no está, Claude Code sigue (continue por defecto)');
    assert.ok(Number.isInteger(h.timeout) && h.timeout > 0);
  }
});

test('PreToolUse solo para la herramienta Agent; PermissionRequest con plazo largo (Átropos, 120 s + margen)', () => {
  const r = instalarEn(copia(actual));
  const pre = r.hooks.PreToolUse.find((g) => g.hooks.every(esNuestro));
  assert.equal(pre.matcher, 'Agent');
  const perm = r.hooks.PermissionRequest.find((g) => g.hooks.every(esNuestro));
  assert.equal(perm.hooks[0].timeout, 130);
});

test('instalar dos veces no duplica (idempotente)', () => {
  const una = instalarEn(copia(actual));
  assert.deepEqual(instalarEn(copia(una)), una);
});

test('quitar deja exactamente lo que había (REG-03, comparación estructural)', () => {
  assert.deepEqual(quitarDe(instalarEn(copia(actual))), actual);
});

test('quitar no borra hooks ajenos aunque compartan evento, y elimina eventos que quedaron vacíos', () => {
  const r = quitarDe(instalarEn(copia(actual)));
  assert.equal(r.hooks.Stop, undefined);
  assert.equal(r.hooks.PostToolUse.length, 2);
});

test('settings sin bloque hooks: instalar lo crea; quitar lo saca', () => {
  const sin = { theme: 'dark' };
  const r = instalarEn(copia(sin));
  assert.ok(r.hooks);
  assert.deepEqual(quitarDe(r), sin);
});

test('esNuestro: solo reconoce la URL exacta de Cloto', () => {
  assert.equal(esNuestro({ type: 'http', url: 'http://127.0.0.1:5330/hooks/v1/stop' }), true);
  assert.equal(esNuestro({ type: 'http', url: 'http://127.0.0.1:5331/hooks/v1/stop' }), false);
  assert.equal(esNuestro({ type: 'command', command: 'curl http://127.0.0.1:5330/hooks/v1/stop' }), false);
  assert.equal(esNuestro({ type: 'http', url: 'http://evil.example/127.0.0.1:5330/hooks/v1/stop' }), false);
});
