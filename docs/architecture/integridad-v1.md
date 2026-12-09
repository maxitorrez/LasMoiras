# Integridad v1 — cierre de M-1 y B-1 (revisión de seguridad 7+8)

Fecha: 2026-12-09 · Decisión: D-010 · Amenazas: T-26 (nueva), T-06, T-07 · Aprobado por el Señor («sí, avanzá con todo incluido B-1»)

## 1. Problema

M-1: lo que la PC ejecuta sale de `acciones.json` y `servidores.json`. Cualquier proceso con la sesión del Señor (incluido el asistente de código en modo automático) puede reescribirlos; la «confirmación» de servidores era un SHA-256 sin clave (recalculable) y el logo podía no corresponder al programa.
B-1: el túnel `adb reverse` de un servidor queda abierto hasta apagar Cloto, aunque el servidor ya no corra.

## 2. Clave de integridad

- 32 bytes aleatorios, creados en el primer arranque, guardados en `%LOCALAPPDATA%\LasMoiras\clave-integridad.bin` **cifrados con DPAPI (usuario actual)** y con ACL solo del usuario. En memoria solo mientras corre Cloto; nunca se registra ni sale por la API.
- Cifrar y descifrar: PowerShell `System.Security.Cryptography.ProtectedData`, datos por stdin (nunca en la línea de comandos).
- Si no se puede descifrar (otro usuario, archivo roto): se crea una clave nueva y todas las confirmaciones anteriores dejan de valer (se vuelven a pedir). Nunca se sigue sin clave.
- Huella = `HMAC-SHA256(clave, JSON canónico de lo que se ejecuta)`.

## 3. Qué se confirma en la PC

| Qué | Contenido de la huella | Archivo de huellas |
|---|---|---|
| Acción `programa` | `["accion", id, "programa", programa, argumentos, logo ?? null]` | `acciones-confirmadas.json` |
| Acción `url` | `["accion", id, "url", url]` | `acciones-confirmadas.json` |
| Servidor de un desarrollo | `["servidor", id, carpeta, programa, argumentos, puerto]` | `servidores-confirmados.json` (versión 2; las huellas v1 sin clave se descartan) |

- Acciones `tecla` y `audio` no se confirman: lo que hacen sale de una tabla fija del código.
- Los botones Claude Code / VS Code de Desarrollos no se confirman: sus programas los resuelve el código, no un archivo editable.
- Archivos de huellas: `{ "version": 2, "huellas": [hex64…] }`, ACL solo del usuario, reemplazo atómico.

## 4. Flujo

- Acción sin confirmar: el toque responde `200 {"resultado":"confirmar-en-pc"}` y abre en la PC la ventana VEN-003 (una por acción a la vez): etiqueta, programa completo con argumentos (o la URL) y la ruta del logo. «Cancelar» predeterminado (Enter y Esc cancelan), se cierra sola a los 120 s. «Permitir» solo guarda la huella: se ejecuta en el próximo toque.
- La confirmación en la PC va antes del doble toque de riesgo alto.
- `GET /api/v1/estado`: cada acción `programa`/`url` sin confirmar lleva `confirmada: false`.
- Láquesis: con `confirmar-en-pc` muestra «Confirmá en la PC» en el botón; con `confirmada: false`, una marca discreta.
- Logo: si cambia el `logo` o el programa del que sale, cambia la huella y se vuelve a pedir.

## 5. B-1

- Al ver un servidor apagado (lista o toque), Cloto quita su túnel (`adb reverse --remove tcp:P`) y deja de vigilarlo. Si vuelve a estar listo, el túnel se pone de nuevo.

## 6. Defensa en el asistente

- Regla `deny` en la configuración de usuario de Claude Code para `Edit`/`Write` sobre `%LOCALAPPDATA%\LasMoiras\**`. No cubre escrituras por terminal (las frena en parte el hook `bloquear-escritura-shell`).

## 7. Límite (riesgo residual, aceptado)

Un programa malicioso que ya corre con la sesión del Señor puede usar DPAPI igual que Cloto y forjar huellas. Este cambio garantiza que **ningún cambio de lo que se ejecuta pase sin que el Señor lo vea y lo permita en la PC** frente a ediciones accidentales, herramientas y el asistente; no frena malware con la sesión del usuario (eso queda fuera del alcance del producto: T-16 / supuesto de PC confiable).

## 8. Criterios de aceptación

- AC-038: editar el programa de un atajo en `acciones.json` → el próximo toque abre la ventana en la PC y no ejecuta nada hasta «Permitir» y un nuevo toque.
- AC-039: un `servidores-confirmados.json` con la huella SHA-256 recalculada a mano no habilita el servidor.
- AC-040: apagar un servidor listo quita su túnel adb en ≤ 1 consulta de Desarrollos.
