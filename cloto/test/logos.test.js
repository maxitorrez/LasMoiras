// Logos a color de los atajos (panel-v1 §5): extracción de iconos en Node, solo lectura, sin fallar ante datos malformados.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deflateSync, inflateSync, crc32 } from 'node:zlib';
import { mkdtempSync, writeFileSync, rmSync, existsSync, statSync, copyFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pngDeDib, pngDeIco, pngDePe, pngDeArchivo, fuenteDelLogo, crearLogos } from '../src/acciones/logos.js';

const FIRMA = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** PNG válido de lado×lado RGBA (para fixtures sintéticas). */
function png(lado) {
  const chunk = (tipo, datos) => {
    const t = Buffer.from(tipo, 'latin1'); const l = Buffer.alloc(4); l.writeUInt32BE(datos.length);
    const c = Buffer.alloc(4); c.writeUInt32BE(crc32(Buffer.concat([t, datos])) >>> 0);
    return Buffer.concat([l, t, datos, c]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(lado, 0); ihdr.writeUInt32BE(lado, 4); ihdr[8] = 8; ihdr[9] = 6;
  const crudo = Buffer.alloc((lado * 4 + 1) * lado);
  return Buffer.concat([FIRMA, chunk('IHDR', ihdr), chunk('IDAT', deflateSync(crudo)), chunk('IEND', Buffer.alloc(0))]);
}

/** DIB de icono 32 bits: BITMAPINFOHEADER + píxeles BGRA de abajo hacia arriba + máscara AND. */
function dib(lado, bpp = 32, pixel = (x, y) => [x * 10, y * 10, 200, 255]) {
  const h = Buffer.alloc(40);
  h.writeUInt32LE(40, 0); h.writeInt32LE(lado, 4); h.writeInt32LE(lado * 2, 8); h.writeUInt16LE(1, 12); h.writeUInt16LE(bpp, 14);
  if (bpp !== 32) return Buffer.concat([h, Buffer.alloc(lado * lado)]);
  const px = Buffer.alloc(lado * lado * 4);
  for (let y = 0; y < lado; y++) for (let x = 0; x < lado; x++) {
    const [r, g, b, a] = pixel(x, y); const o = ((lado - 1 - y) * lado + x) * 4;   // fila de abajo primero
    px[o] = b; px[o + 1] = g; px[o + 2] = r; px[o + 3] = a;
  }
  const mascara = Buffer.alloc(Math.ceil(lado / 32) * 4 * lado);
  return Buffer.concat([h, px, mascara]);
}

/** .ico con las imágenes dadas: [{ lado, datos, bpp }]. */
function ico(imagenes) {
  const cab = Buffer.alloc(6); cab.writeUInt16LE(1, 2); cab.writeUInt16LE(imagenes.length, 4);
  let pos = 6 + 16 * imagenes.length; const dir = [];
  for (const im of imagenes) {
    const e = Buffer.alloc(16);
    e[0] = im.lado >= 256 ? 0 : im.lado; e[1] = im.lado >= 256 ? 0 : im.lado;
    e.writeUInt16LE(1, 4); e.writeUInt16LE(im.bpp ?? 32, 6); e.writeUInt32LE(im.datos.length, 8); e.writeUInt32LE(pos, 12);
    dir.push(e); pos += im.datos.length;
  }
  return Buffer.concat([cab, ...dir, ...imagenes.map((i) => i.datos)]);
}

/** Lee ancho, alto y píxeles RGBA (solo filtro 0, como los que genera pngDeDib). */
function leerPng(b) {
  assert.ok(b.subarray(0, 8).equals(FIRMA), 'firma PNG');
  const ancho = b.readUInt32BE(16), alto = b.readUInt32BE(20);
  let pos = 8; const idat = [];
  while (pos < b.length) {
    const l = b.readUInt32BE(pos); const t = b.toString('latin1', pos + 4, pos + 8);
    const datos = b.subarray(pos + 8, pos + 8 + l);
    assert.equal(b.readUInt32BE(pos + 8 + l), crc32(b.subarray(pos + 4, pos + 8 + l)) >>> 0, 'CRC de ' + t);
    if (t === 'IDAT') idat.push(datos);
    pos += 12 + l;
  }
  return { ancho, alto, crudo: inflateSync(Buffer.concat(idat)) };
}

test('pngDeDib: un icono de 32 bits sale PNG RGBA con las filas de arriba hacia abajo y el alfa intacto', () => {
  const p = pngDeDib(dib(2, 32, (x, y) => [x === 0 ? 255 : 0, y === 0 ? 255 : 0, 7, x + y === 2 ? 0 : 255]));
  const { ancho, alto, crudo } = leerPng(p);
  assert.equal(ancho, 2); assert.equal(alto, 2);
  assert.equal(p[24], 8); assert.equal(p[25], 6);   // 8 bits, RGBA
  // fila 0: filtro 0, (255,255,7,255) (0,255,7,255); fila 1: (255,0,7,255) (0,0,7,0)
  assert.deepEqual([...crudo], [0, 255, 255, 7, 255, 0, 255, 7, 255, 0, 255, 0, 7, 255, 0, 0, 7, 0]);
});

test('pngDeDib: un mapa de bits que no es de 32 bits, o truncado, no da logo', () => {
  assert.equal(pngDeDib(dib(16, 8)), null);
  assert.equal(pngDeDib(dib(16).subarray(0, 100)), null);
  assert.equal(pngDeDib(Buffer.alloc(0)), null);
});

test('pngDeIco: elige la entrada más chica de ≥ 96 px', () => {
  const p128 = png(128);
  const r = pngDeIco(ico([{ lado: 32, datos: dib(32) }, { lado: 256, datos: png(256) }, { lado: 128, datos: p128 }]));
  assert.ok(r.equals(p128));
});

test('pngDeIco: si ninguna llega a 96 px, la más grande; los mapas de bits de menos de 32 bits no cuentan', () => {
  const r = pngDeIco(ico([{ lado: 16, datos: dib(16) }, { lado: 255, datos: dib(255, 8), bpp: 8 }, { lado: 48, datos: dib(48) }]));
  assert.equal(leerPng(r).ancho, 48);
});

test('pngDeIco: datos malformados nunca tiran error y no dan logo (500 mutaciones al azar)', () => {
  const bueno = ico([{ lado: 32, datos: dib(32) }, { lado: 128, datos: png(128) }]);
  assert.equal(pngDeIco(Buffer.alloc(0)), null);
  assert.equal(pngDeIco(Buffer.from('no es un icono')), null);
  assert.equal(pngDeIco(bueno.subarray(0, 30)), null);
  const fuera = Buffer.from(bueno); fuera.writeUInt32LE(0x7fffffff, 6 + 16 + 12);   // desplazamiento fuera del archivo
  assert.ok(pngDeIco(fuera) === null || Buffer.isBuffer(pngDeIco(fuera)));
  let semilla = 7; const azar = () => (semilla = (semilla * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let i = 0; i < 500; i++) {
    const m = Buffer.from(bueno);
    for (let k = 0; k < 4; k++) m[Math.floor(azar() * 120)] = Math.floor(azar() * 256);
    const r = pngDeIco(m);
    assert.ok(r === null || (Buffer.isBuffer(r) && r.subarray(0, 8).equals(FIRMA)));
  }
});

test('pngDePe: un archivo que no es PE, o un PE con cabeceras rotas, no da logo ni tira error', () => {
  const leerDe = (b) => (pos, largo) => b.subarray(pos, pos + largo);
  assert.equal(pngDePe(leerDe(Buffer.from('MZ'))), null);
  const mz = Buffer.alloc(256); mz.write('MZ'); mz.writeUInt32LE(0x7ffffff0, 0x3c);
  assert.equal(pngDePe(leerDe(mz)), null);
  const pe = Buffer.alloc(512); pe.write('MZ'); pe.writeUInt32LE(64, 0x3c); pe.write('PE\0\0', 64, 'latin1'); pe.writeUInt16LE(200, 64 + 6);
  assert.equal(pngDePe(leerDe(pe)), null);
});

test('pngDeArchivo: .png pasa tal cual si es PNG ≤ 512 px; otro contenido o más grande no', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'moiras-logos-')); t.after(() => rmSync(dir, { recursive: true, force: true }));
  const bien = join(dir, 'a.png'); writeFileSync(bien, png(64));
  const grande = join(dir, 'b.png'); writeFileSync(grande, png(600));
  const falso = join(dir, 'c.png'); writeFileSync(falso, '<svg onload=alert(1)>');
  const icoF = join(dir, 'd.ico'); writeFileSync(icoF, ico([{ lado: 128, datos: png(128) }]));
  const txt = join(dir, 'e.txt'); writeFileSync(txt, png(64));
  assert.ok(pngDeArchivo(bien).equals(png(64)));
  assert.equal(pngDeArchivo(grande), null);
  assert.equal(pngDeArchivo(falso), null);
  assert.equal(leerPng(pngDeArchivo(icoF)).ancho, 128);
  assert.equal(pngDeArchivo(txt), null);
  assert.equal(pngDeArchivo(join(dir, 'no-existe.exe')), null);
});

// Fixtures reales (obs. 0036): los programas de los atajos de esta PC. Se saltan si el programa no está.
const L = process.env.LOCALAPPDATA ?? '';
const REALES = [
  ['VS Code', join(L, 'Programs', 'Microsoft VS Code', 'Code.exe')],
  ['Obsidian', join(L, 'Programs', 'Obsidian', 'Obsidian.exe')],
  ['Ollama (app.ico)', join(L, 'Programs', 'Ollama', 'app.ico')],
  ['Chrome', join(process.env.ProgramFiles ?? 'C:\\Program Files', 'Google', 'Chrome', 'Application', 'chrome.exe')],
  ['PowerShell', join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')]
];
for (const [nombre, ruta] of REALES) {
  test(`real: ${nombre} da un PNG válido de ≥ 32 px y ≤ 256 KiB`, { skip: !existsSync(ruta) && 'no instalado', timeout: 30000 }, () => {
    const p = pngDeArchivo(ruta);
    assert.ok(p, 'sin logo');
    assert.ok(p.length <= 256 * 1024, `pesa ${p.length}`);
    const { ancho, alto } = leerPng(p);
    assert.ok(ancho >= 32 && ancho === alto, `${ancho}×${alto}`);
  });
}

test('real: ollama app.exe no trae iconos embebidos → sin logo y sin error (por eso su atajo usa app.ico)', { skip: !existsSync(join(L, 'Programs', 'Ollama', 'ollama app.exe')) && 'no instalado' }, () => {
  assert.equal(pngDeArchivo(join(L, 'Programs', 'Ollama', 'ollama app.exe')), null);
});

test('fuenteDelLogo: logo explícito; si no, el programa; con alias de WindowsApps, el último argumento .exe que exista', () => {
  const env = { LOCALAPPDATA: 'C:\\U\\AppData\\Local' };
  const existe = (r) => r !== 'C:\\no\\esta.exe';
  const wt = 'C:\\U\\AppData\\Local\\Microsoft\\WindowsApps\\wt.exe';
  assert.equal(fuenteDelLogo({ tipo: 'programa', programa: 'C:\\a\\Code.exe', argumentos: [] }, { env, existe }), 'C:\\a\\Code.exe');
  assert.equal(fuenteDelLogo({ tipo: 'programa', programa: 'C:\\a\\Code.exe', argumentos: [], logo: 'C:\\b\\x.ico' }, { env, existe }), 'C:\\b\\x.ico');
  assert.equal(fuenteDelLogo({ tipo: 'programa', programa: wt, argumentos: ['-d', 'P:\\Desarrollos', 'C:\\U\\.local\\bin\\claude.exe'] }, { env, existe }), 'C:\\U\\.local\\bin\\claude.exe');
  assert.equal(fuenteDelLogo({ tipo: 'programa', programa: wt, argumentos: ['-d', 'P:\\Desarrollos', 'C:\\no\\esta.exe'] }, { env, existe }), wt);
  assert.equal(fuenteDelLogo({ tipo: 'tecla', tecla: 'media.play' }, { env, existe }), null);
});

test('crearLogos: data URI por id, sin entrada si no hay logo, y caché por ruta + fecha + tamaño', () => {
  const p = png(96); let llamadas = 0; let marca = 1;
  const catalogo = [
    { id: 'vscode', tipo: 'programa', programa: 'C:\\a\\Code.exe', argumentos: [] },
    { id: 'roto', tipo: 'programa', programa: 'C:\\a\\Roto.exe', argumentos: [] },
    { id: 'media.play', tipo: 'tecla', tecla: 'media.play' }
  ];
  const logos = crearLogos({
    catalogo: () => catalogo,
    extraer: (r) => { llamadas++; return r.endsWith('Code.exe') ? p : null; },
    estadoDe: () => ({ mtimeMs: marca, size: 10 }),
    env: {}, existe: () => true
  });
  const a = logos.todos();
  assert.deepEqual(Object.keys(a), ['vscode']);
  assert.equal(a.vscode, 'data:image/png;base64,' + p.toString('base64'));
  logos.todos(); assert.equal(llamadas, 2, 'la segunda vuelta sale de la caché');
  marca = 2; logos.todos(); assert.equal(llamadas, 4, 'el archivo cambió: se vuelve a extraer');
});

test('crearLogos: un archivo que desaparece no rompe nada (sin logo)', () => {
  const logos = crearLogos({ catalogo: () => [{ id: 'x', tipo: 'programa', programa: 'C:\\a\\x.exe', argumentos: [] }], extraer: () => { throw new Error('no debería llamarse'); }, estadoDe: () => { throw new Error('ENOENT'); }, env: {}, existe: () => true });
  assert.deepEqual(logos.todos(), {});
});

test('catálogo real de esta PC: Claude Code y PowerShell no comparten el logo de la terminal', { timeout: 60000 }, (t) => {
  const real = join(L, 'LasMoiras', 'acciones.json');
  if (!existsSync(real) || !statSync(real).isFile()) return t.skip('sin acciones.json');
  // Sobre una COPIA: crearCatalogo migra y reescribe; nunca debe tocar el archivo real del Señor (pasó el 2026-12-08).
  const dir = mkdtempSync(join(tmpdir(), 'moiras-logos-real-')); t.after(() => rmSync(dir, { recursive: true, force: true }));
  const ruta = join(dir, 'acciones.json'); copyFileSync(real, ruta);
  const antes = readFileSync(real);
  return import('../src/acciones/catalogo.js').then(({ crearCatalogo }) => {
    const cat = crearCatalogo({ ruta, proteger: () => true });
    t.after(() => assert.ok(readFileSync(real).equals(antes), 'la prueba modificó el acciones.json real'));
    const todos = crearLogos({ catalogo: cat.lista }).todos();
    if (todos.powershell && todos.claude) assert.notEqual(todos.powershell, todos.claude);
    if (todos.powershell) assert.ok(todos.powershell.startsWith('data:image/png;base64,'));
  });
});
