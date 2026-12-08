# Acciones v1 — botonera (FR-007, paso 7)

Fecha: 2026-12-08 · Reglas: BR-001 · Amenazas: T-06 (Crítico), T-22 · Pruebas: AC-016, AC-017, TC-016, TC-017, SEC-11..13

## 1. Catálogo (`%LOCALAPPDATA%\LasMoiras\acciones.json`)

- Única fuente de acciones. Nunca se lee del repositorio ni del teléfono. Si no existe, Cloto lo crea con el catálogo inicial (§5) y la misma ACL que `dispositivos.json` (solo el usuario).
- Se relee cuando cambia la fecha de modificación (el Señor lo edita a mano en el MVP). Si el archivo nuevo es inválido, se sigue con el último catálogo válido y se registra el aviso; sin catálogo válido, la botonera queda vacía.
- Forma: `{ "version": 1, "acciones": [ Accion, … ] }`, como máximo 40 acciones.

| Campo | Regla |
|---|---|
| `id` | `^[a-z0-9][a-z0-9.-]{0,39}$`, único |
| `etiqueta` | texto 1–24 caracteres, sin controles ni Unicode Cf |
| `icono` | `^i-[a-z0-9-]{1,30}$` (el teléfono usa un ícono genérico si no lo conoce) |
| `tipo` | `tecla` \| `audio` \| `url` \| `programa` |
| `riesgo` | `normal` (por omisión) \| `alto` |
| `tecla` (tipo `tecla`) | uno de `media.play`, `media.siguiente`, `media.anterior`, `vol.mas`, `vol.menos`, `vol.silencio` (Cloto los traduce a códigos virtuales fijos) |
| `audio` (tipo `audio`) | `mic.alternar` (micrófono de grabación predeterminado; el botón muestra el estado) |
| `url` (tipo `url`) | `https://` o `http://`, ≤ 300 caracteres, sin espacios, comillas, `^`, `%00` ni controles; se abre con `C:\Windows\explorer.exe <url>` |
| `programa`, `argumentos` (tipo `programa`) | ruta absoluta a un `.exe` existente (no `.bat`, `.cmd`, `.ps1`, rutas UNC ni `..`); `argumentos` lista de ≤ 10 textos de ≤ 200 caracteres sin comillas ni controles |

Un campo de otro tipo presente, o un campo desconocido, invalida esa acción (no el catálogo entero) y se registra.

## 2. Ejecución (T-06)

- Del teléfono solo llega el `id` de la URL. El cuerpo admite exactamente `{}` o `{ "confirmacion": token }`; cualquier otro campo (`args`, `cmd`, …) → 400 sin ejecutar (SEC-12).
- `programa` y `url`: `spawn(ejecutable_absoluto, argumentos_del_catálogo, { shell: false, detached: true, stdio: 'ignore', windowsHide: false })` + `unref()`. Éxito = el proceso arrancó (evento `spawn`); `error` → `fallo` con motivo.
- `tecla` y `audio`: un proceso PowerShell permanente (`cloto/src/acciones/teclado-audio.ps1`, como el muestreador) recibe por stdin una de las órdenes fijas (`tecla 179`, `mic alternar`, `mic estado`) y contesta una línea JSON. La orden se arma en Cloto desde la tabla del código, nunca con texto del catálogo ni del teléfono. Si el proceso muere, se relanza en el pedido siguiente; sin respuesta en 3 s → `fallo`.
- Límite: 10 ejecuciones por segundo por dispositivo; el excedente → 429.

## 3. API del teléfono (firmada, protocolo v1)

- `GET /api/v1/estado` suma `acciones: [ { id, etiqueta, icono, tipo, riesgo, activo? } ]` en el orden del catálogo. `activo` solo en `audio` `mic.alternar`: `true` = micrófono silenciado; ausente si no se pudo leer.
- `POST /api/v1/acciones/{id}`:

| Caso | Respuesta |
|---|---|
| `id` con otro formato (`../`, `;`, `&&`, espacios, Unicode, > 40) o inexistente | `404 {"error":"accion-desconocida"}`, registrado, nada se ejecuta (AC-017, SEC-11) |
| cuerpo con campos extra o JSON inválido | `400` |
| riesgo normal | `200 {"resultado":"hecho","detalle":"…"}` o `200 {"resultado":"fallo","detalle":"<motivo>"}` |
| riesgo alto sin `confirmacion` | `200 {"resultado":"requiere-confirmacion","confirmacion":"<22 caracteres>","vence":<ms, +5 s>}` |
| riesgo alto con `confirmacion` válida en 5 s | ejecuta (token de un solo uso) |
| `confirmacion` inválida, usada o vencida | `409 {"error":"confirmacion-invalida"}` |
| más de 10/s | `429` |

- `detalle` de `mic.alternar`: `"silenciado"` o `"activo"` (el teléfono actualiza el botón sin esperar al sondeo).
- Todas las respuestas van firmadas (`X-Moiras-Firma`).

## 4. T-22 (repetición tras reiniciar Cloto)

Las rutas con efecto (`POST /api/v1/acciones/*` y `POST /api/v1/permisos/*/decision`) rechazan con 401 un pedido cuyo `ts` sea anterior al arranque de Cloto. Un pedido capturado antes de un reinicio no puede repetirse después; dentro de una misma ejecución ya lo impide la caché de nonces. Precio: si el reloj del teléfono atrasa respecto del de la PC, los toques de los primeros segundos tras un reinicio fallan una vez (el teléfono reintenta al toque siguiente).

## 5. Catálogo inicial (elegido por el Señor, 2026-12-08)

| id | etiqueta | tipo | valor |
|---|---|---|---|
| `media.play` | Play/pausa | tecla | `media.play` |
| `media.siguiente` | Siguiente | tecla | `media.siguiente` |
| `vol.menos` | Volumen − | tecla | `vol.menos` |
| `vol.mas` | Volumen + | tecla | `vol.mas` |
| `mic` | Silenciar mic | audio | `mic.alternar` |
| `web` | Navegador | url | `https://www.google.com` |

## 6. Registro

`tipo: "accion"`, `dispositivo`, `detalle: "<id> <tipo>"`, `resultado`: `hecho`, `fallo`, `desconocida`, `confirmacion-pedida`, `confirmacion-invalida`, `limite`. Nunca el cuerpo ni la ruta del programa con argumentos.

## 7. Láquesis

- La botonera se arma con `estado.acciones`; sin acciones, el panel muestra «Sin acciones: editá acciones.json en la PC».
- Toque → la parte nativa firma `POST /api/v1/acciones/{id}` con cuerpo `{}` (`ReglasPuente` admite solo `^/api/v1/acciones/[a-z0-9][a-z0-9.-]{0,39}$` con cuerpo `{}` o `{confirmacion}`).
- `hecho` → vibración corta + estado en el botón; `fallo` → «No se pudo: <motivo>»; `requiere-confirmacion` → el botón pide «Tocá de nuevo» por 5 s y el segundo toque manda la confirmación.
- `mic`: el botón muestra el estado con forma y texto («Mic silenciado»), no solo color.
