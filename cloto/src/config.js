// Configuración compartida por main.js y cli.js (variables de entorno, nunca secretos en el repo).
import { existsSync } from 'node:fs';
import { join } from 'node:path';

export const PUERTO = Number(process.env.LASMOIRAS_PUERTO || 5330);
export const DATOS = process.env.LASMOIRAS_DATOS || join(process.env.LOCALAPPDATA || '.', 'LasMoiras');
export const RUTA_DISPOSITIVOS = join(DATOS, 'dispositivos.json');
export const RUTA_REGISTRO = join(DATOS, 'registro.jsonl');
export const RUTA_ACCIONES = join(DATOS, 'acciones.json');
export const RUTA_PANEL = join(DATOS, 'panel.json');
// Desarrollos en curso (FR-008, desarrollos-v1)
export const RAIZ_DESARROLLOS = process.env.LASMOIRAS_DESARROLLOS || 'P:\\Desarrollos';
export const RUTA_SERVIDORES = join(DATOS, 'servidores.json');
export const RUTA_CONFIRMADOS = join(DATOS, 'servidores-confirmados.json');
// Integridad (integridad-v1, M-1): clave cifrada con DPAPI y huellas de atajos confirmados en la PC
export const RUTA_CLAVE = join(DATOS, 'clave-integridad.bin');
export const RUTA_ACCIONES_CONFIRMADAS = join(DATOS, 'acciones-confirmadas.json');
// Widgets (widgets-v1): coordenadas del clima con ACL del usuario
export const RUTA_WIDGETS = join(DATOS, 'widgets.json');
export const RUTA_CUOTAS = join(DATOS, 'cuotas.json');   // W1: lo escribe la línea de estado de Claude Code
export const CARPETA_LOGS_SERVIDORES = join(DATOS, 'servidores');
export const EXPLORER = join(process.env.SystemRoot || 'C:\\Windows', 'explorer.exe');

/** adb: variable propia → ANDROID_HOME → SDK estándar de Windows → «adb» del PATH. */
export function rutaAdb(env = process.env, existe = existsSync) {
  if (env.LASMOIRAS_ADB) return env.LASMOIRAS_ADB;
  const candidatos = [
    env.ANDROID_HOME && join(env.ANDROID_HOME, 'platform-tools', 'adb.exe'),
    env.LOCALAPPDATA && join(env.LOCALAPPDATA, 'Android', 'Sdk', 'platform-tools', 'adb.exe')
  ].filter(Boolean);
  return candidatos.find((r) => existe(r)) ?? 'adb';
}
