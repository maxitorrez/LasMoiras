// Defecto real (2026-12-07): con ANDROID_HOME ausente en el entorno del proceso, Cloto no encontraba adb
// y la ventana de emparejamiento advertía «no hay teléfono conectado» con el e22 enchufado.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rutaAdb } from '../src/config.js';

const existe = (rutas) => (r) => rutas.includes(r);

test('LASMOIRAS_ADB manda', () => {
  assert.equal(rutaAdb({ LASMOIRAS_ADB: 'X:\\adb.exe' }, existe([])), 'X:\\adb.exe');
});

test('ANDROID_HOME si existe el adb', () => {
  assert.equal(rutaAdb({ ANDROID_HOME: 'C:\\Sdk' }, existe(['C:\\Sdk\\platform-tools\\adb.exe'])), 'C:\\Sdk\\platform-tools\\adb.exe');
});

test('sin ANDROID_HOME: SDK estándar en LOCALAPPDATA', () => {
  const r = 'C:\\Users\\u\\AppData\\Local\\Android\\Sdk\\platform-tools\\adb.exe';
  assert.equal(rutaAdb({ LOCALAPPDATA: 'C:\\Users\\u\\AppData\\Local' }, existe([r])), r);
});

test('nada encontrado: «adb» del PATH', () => {
  assert.equal(rutaAdb({ LOCALAPPDATA: 'C:\\x' }, existe([])), 'adb');
});
