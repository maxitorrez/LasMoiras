// W6 (FR-016, widgets-v1): lo que suena en la PC, leído por el ayudante PowerShell (orden fija «media»).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { normalizarMedia, crearMultimedia, TOPE_TAPA } from '../src/widgets/multimedia.js';
import { SCRIPT_AYUDANTE } from '../src/acciones/ayudante.js';

const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
const JPG = Buffer.from('ffd8ffe000104a464946', 'hex');
// Forma real vista en esta PC (sonda 2026-12-09): Chrome, YouTube en pausa
const REAL = { ok: true, sesion: true, app: 'Chrome', titulo: 'Introduction to Git Recap | Learn with Dr G', artista: 'Microsoft Developer', estado: 'Paused', pos: 45.8, fin: 1121.84, tapa: PNG.toString('base64') };

test('normalizarMedia: forma real → campos en español, estado traducido, tapa con tipo', () => {
  assert.deepEqual(normalizarMedia(REAL, 7), {
    app: 'Chrome', titulo: 'Introduction to Git Recap | Learn with Dr G', artista: 'Microsoft Developer',
    estado: 'pausa', pos: 45.8, fin: 1121.84, tapa: { tipo: 'image/png', datos: PNG.toString('base64') }, ts: 7
  });
  assert.equal(normalizarMedia({ ...REAL, estado: 'Playing' }, 1).estado, 'reproduciendo');
  assert.equal(normalizarMedia({ ...REAL, estado: 'Stopped' }, 1).estado, 'detenido');
  assert.equal(normalizarMedia({ ...REAL, tapa: JPG.toString('base64') }, 1).tapa.tipo, 'image/jpeg');
});

test('normalizarMedia: nombre de app legible desde un AUMID o un .exe', () => {
  assert.equal(normalizarMedia({ ...REAL, app: 'SpotifyAB.SpotifyMusic_zpdnekdrzrea0!Spotify' }, 1).app, 'Spotify');
  assert.equal(normalizarMedia({ ...REAL, app: 'vlc.exe' }, 1).app, 'vlc');
  assert.equal(normalizarMedia({ ...REAL, app: 'Microsoft.ZuneMusic_8wekyb3d8bbwe!Microsoft.ZuneMusic' }, 1).app, 'Microsoft.ZuneMusic');
});

test('normalizarMedia: sin sesión, error o basura → sinDatos; textos sin control y recortados', () => {
  for (const malo of [null, {}, { ok: false, error: 'fallo-pc' }, { ok: true, sesion: false }, 'x', { ok: true, sesion: true, titulo: 42 }]) {
    assert.deepEqual(normalizarMedia(malo, 1), { sinDatos: true }, JSON.stringify(malo));
  }
  const r = normalizarMedia({ ...REAL, titulo: 'A‮B\u0007' + 'x'.repeat(500), artista: '' }, 1);
  assert.ok(r.titulo.startsWith('AB')); assert.ok(r.titulo.length <= 120); assert.equal(r.artista, '');
});

test('normalizarMedia: tapa que no es PNG/JPEG, base64 roto o mayor a 256 KiB → sin tapa; tiempos raros → null', () => {
  assert.equal(normalizarMedia({ ...REAL, tapa: Buffer.from('GIF89a').toString('base64') }, 1).tapa, null);
  assert.equal(normalizarMedia({ ...REAL, tapa: '***' }, 1).tapa, null);
  assert.equal(normalizarMedia({ ...REAL, tapa: Buffer.concat([PNG, Buffer.alloc(TOPE_TAPA)]).toString('base64') }, 1).tapa, null);
  assert.equal(TOPE_TAPA, 256 * 1024);
  const t = normalizarMedia({ ...REAL, pos: -1, fin: 'mucho' }, 1);
  assert.equal(t.pos, null); assert.equal(t.fin, null);
});

test('crearMultimedia: pregunta al ayudante solo con teléfono activo; guarda el último dato', async () => {
  const ordenes = []; let activo = false;
  const m = crearMultimedia({ ayudante: { orden: async (o) => { ordenes.push(o); return REAL; } }, activo: () => activo, ahora: () => 9 });
  await m.tick();
  assert.deepEqual(ordenes, []); assert.deepEqual(m.dato(), { sinDatos: true });
  activo = true; await m.tick();
  assert.deepEqual(ordenes, ['media']); assert.equal(m.dato().titulo, REAL.titulo); assert.equal(m.dato().ts, 9);
});

test('crearMultimedia: el ayudante falla (null) → sinDatos, sin tirar error', async () => {
  const m = crearMultimedia({ ayudante: { orden: async () => null }, activo: () => true });
  await m.tick();
  assert.deepEqual(m.dato(), { sinDatos: true });
});

// El ayudante real: la orden «media» contesta una línea JSON ASCII con la forma esperada (haya o no algo sonando).
test('ayudante real: «media» contesta {ok:true, sesion:bool} en ASCII', { timeout: 30000, skip: process.platform !== 'win32' && 'solo Windows' }, () => {
  const p = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', SCRIPT_AYUDANTE], { input: 'media\n', encoding: 'utf8', timeout: 25000 });
  const linea = p.stdout.trim().split(/\r?\n/)[0];
  assert.match(linea, /^[\x20-\x7e]+$/, 'solo ASCII: los acentos van como \\uXXXX');
  const r = JSON.parse(linea);
  assert.equal(r.ok, true); assert.equal(typeof r.sesion, 'boolean');
  if (r.sesion) { assert.equal(typeof r.titulo, 'string'); assert.notDeepEqual(normalizarMedia(r, 1), { sinDatos: true }); }
});
