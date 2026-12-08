# Átropos v1 — contrato del paso 6 (FR-005/FR-006)

Estado: borrador de Ares (2026-12-08) para la construcción del paso 6. Fuentes: FR-005/FR-006 (`docs/functional/requirements.md`), BR-004/BR-005, AC-010..AC-015, `docs/security/threat-model.md` (T-09, T-10, T-11, T-12, T-22 y § Riesgo alto), `api-contracts.md` filas 3, 5 y 9, `architecture.md` § 4, `protocolo-v1.md`.

## 1. Clasificador de riesgo (Cloto, dominio puro)

`cloto/src/atropos/riesgo.js` → `clasificar({ tool_name, tool_input, cwd }) → { riesgo: 'normal' | 'alto', motivos: [texto llano] }`.

- Reglas: exactamente las 4 de § Riesgo alto del modelo de amenazas (OR).
- Antes de comparar, normalizar el comando: minúsculas, espacios múltiples → uno, quitar `\` de escape entre letras, quitar comillas vacías. Cualquier `$(`, acento grave, `eval`, `iex`/`Invoke-Expression`, `-EncodedCommand`/`-enc`, `base64 -d` o más de 2.000 caracteres → alto («no se puede analizar»).
- Motivos en lenguaje llano: «borra archivos», «publica cambios», «reescribe la historia de git», «descarga y ejecuta», «cambia el sistema», «pide elevación», «toca un secreto», «escribe fuera del proyecto», «toca la configuración de Claude o de git», «herramienta externa con efecto», «no se puede analizar».
- Ante la duda, alto. Nunca lanza excepción: entrada rara → alto.

## 2. Ciclo de un permiso (Cloto)

`cloto/src/atropos/atropos.js`, en memoria (no se persiste; al reiniciar Cloto los permisos mueren y la terminal decide, BR-004).

1. `POST /hooks/v1/permission-request` (token de hooks, como hoy) → se crea un permiso `{ id, sesion, proyecto, herramienta, detalle, riesgo, motivos, creado, vence }` con `id` aleatorio de 128 bits (base64url) y `vence = creado + 120 s`. La conexión del hook queda abierta.
2. Respuesta al hook:
   - aprobado → `200 {"hookSpecificOutput":{"hookEventName":"PermissionRequest","decision":{"behavior":"allow"}}}`
   - denegado → `200 {"hookSpecificOutput":{"hookEventName":"PermissionRequest","decision":{"behavior":"deny","message":"Denegado desde el teléfono (Las Moiras)"}}}`
   - vencido, cerrado por la terminal o Cloto apagándose → `200` vacío (decide la terminal).
   - **Nunca** `updatedInput` ni `updatedPermissions` (ADR-005). Verificar la forma exacta contra la documentación oficial de hooks de Claude Code y los fixtures `cloto/test/fixtures/hooks/02-*.json` y `03-*.json`.
3. Cierre por la terminal (AC-015): un `post-tool-use` / `post-tool-use-failure` de la misma `session_id` con el mismo `tool_name` y `tool_input` (comparación canónica), o un `stop` / `session-end` de esa sesión, marca el permiso `ya-respondido` y responde vacío al hook pendiente.
4. Varios a la vez: cola por `creado`, el más viejo primero (FR-005 A1).
5. Tamaño: las rutas `/hooks/v1/*` aceptan hasta 1 MiB (un `Write` grande no debe dar 413, porque eso le quita el aviso al Señor); las rutas del teléfono quedan en 64 KiB.

## 3. Detalle que ve el teléfono

- `Bash`/`PowerShell`: el comando **completo**, sin truncar (T-09), enmascarado (T-12, el mismo enmascarado del registro).
- `Write`/`Edit`/`MultiEdit`/`NotebookEdit`: ruta + cambio (para `Edit`, `old_string` → `new_string`; para `Write`, el contenido), enmascarado y recortado a 4.000 caracteres con la marca `… (recortado: N caracteres más)`. La ruta nunca se recorta.
- MCP y otras: nombre de la herramienta + `tool_input` en JSON compacto, enmascarado, recortado igual.
- `proyecto`: la última carpeta del `cwd` de la sesión.

## 4. API del teléfono (firmada, protocolo v1)

- `GET /api/v1/estado` suma `permisos: [ { id, sesion, proyecto, herramienta, detalle, riesgo, motivos, creado, vence } ]`, solo los pendientes, el más viejo primero.
- `POST /api/v1/permisos/{id}/decision`, cuerpo `{ "decision": "aprobar" | "denegar", "confirmacion"?: string }`:
  | Caso | Respuesta |
  |---|---|
  | `denegar` vigente | `200 {"resultado":"aplicado"}` |
  | `aprobar` vigente, riesgo normal | `200 {"resultado":"aplicado"}` |
  | `aprobar` vigente, riesgo alto, sin `confirmacion` | `200 {"resultado":"requiere-confirmacion","confirmacion":"<token de un solo uso, 128 bits>","vence":<ms, +5 s>}` |
  | `aprobar` con `confirmacion` válida y dentro de 5 s | `200 {"resultado":"aplicado"}` (el token se consume) |
  | `confirmacion` inválida, ya usada o vencida | `409 {"error":"confirmacion-invalida"}` (el permiso sigue pendiente) |
  | permiso ya decidido o cerrado por la terminal | `200 {"resultado":"ya-respondido"}` (idempotente) |
  | permiso vencido (pasados los 120 s) | `409 {"error":"vencido"}` |
  | `id` desconocido (también tras reiniciar Cloto) | `404` |
  | `decision` fuera de los dos valores o con otros campos | `400` |
- Cada decisión, vencimiento y cierre por terminal se registra en `registro.jsonl`: hora, dispositivo, `id`, herramienta, riesgo, resultado y el detalle enmascarado (T-11). Nunca credenciales.
- T-22: como los `id` y los tokens de confirmación viven solo en memoria y son de un solo uso, un pedido de decisión repetido tras reiniciar Cloto da 404; queda probado.

## 5. Láquesis (teléfono)

- Modo real: los permisos salen de `/estado` (nada de demostración). La tarjeta (`#atropos` en `laquesis/web/`) muestra proyecto, herramienta, `detalle` completo con desplazamiento, y si es alto, «Riesgo alto: » + motivos. Todo con `textContent`.
- El doble toque lo decide **Cloto**: «Aprobar» manda `aprobar`; si vuelve `requiere-confirmacion`, el botón pasa a «Confirmar (5 s)» y el segundo toque manda `aprobar` + `confirmacion`; a los 5 s vuelve a «Aprobar».
- La cuenta de 120 s sale de `vence` (no de un reloj local que arranca en 120).
- Respuestas `ya-respondido`, `404` o `409 vencido` cierran la tarjeta con «Ya respondido» / «Decidí en la terminal».
- Aviso nativo (AC-010, ≤ 2 s): cuando aparece un `id` nuevo, la parte nativa enciende la pantalla a pleno brillo, suena y vibra (canal de notificación de prioridad alta + `setTurnScreenOn`/`setShowWhenLocked` o equivalente). El JS solo avisa al nativo por el puente; el nativo no confía en el JS para nada más que «hay un permiso nuevo».
- Mientras haya permisos pendientes, `/estado` se consulta cada ≤ 1 s.

## 6. Precisiones de Láquesis (T-07)

1. **Puente, regla nativa.** `ReglasPuente.permitida` deja pasar de `/api/v1/permisos…` solo `POST /api/v1/permisos/{id}/decision` con `id` base64url de exactamente 22 caracteres (mayúsculas y minúsculas). `solicitudPermitida` exige además que el cuerpo sea exactamente `{decision: "aprobar"|"denegar"}` o `{decision: "aprobar", confirmacion: <16–64 caracteres base64url>}`; cualquier otro campo, tipo o valor se rechaza en nativo (respuesta `status 0 / ruta-no-permitida`) sin llegar a Cloto. `confirmacion` con `denegar` también se rechaza. Se firma y envía el cuerpo re-serializado por el nativo, no el texto de la interfaz. Cloto sigue siendo quien decide si hace falta confirmación (el nativo no la exige ni la omite).
2. **`id`s.** El nativo exige 22 caracteres para `id` y la interfaz descarta permisos de `/estado` cuyo `id` no cumpla. Si Cloto cambiara el largo del `id`, hay que cambiar `DECISION` en `ReglasPuente.kt` y `ID_PERMISO` en `app.js`.
3. **Cuenta regresiva.** `restante = ceil((vence − (reloj local + desfase)) / 1000)`, acotada a `(vence − creado)`. `desfase` se calcula solo si `/estado` trae un campo numérico opcional `ahora` (ms, hora de Cloto); sin él se usa el reloj del teléfono, que debe estar dentro de la tolerancia de ±30 s del protocolo. Pedido a Cloto (T-06): conviene devolver `ahora` en `/estado`. Al llegar a 0 la tarjeta se cierra con «Decidí en la terminal».
4. **Riesgo.** La interfaz muestra «Riesgo alto: » + motivos cuando `riesgo` no es exactamente `"normal"` (ante la duda, alto). Es solo informativo: el doble toque lo impone Cloto con `requiere-confirmacion`. El botón «Confirmar (5 s)» vuelve a «Aprobar» a los 5 s locales desde que llega el token.
5. **Cierres.** `200 aplicado` → «Aprobado»/«Denegado»; `200 ya-respondido` → «Ya respondido»; `404` o `409 vencido` → «Decidí en la terminal»; `409 confirmacion-invalida` → vuelve a «Aprobar» con aviso en el pie; sin conexión, respuesta sin firma válida o error → el permiso sigue abierto con aviso en el pie. Un permiso que desaparece de `/estado` mientras está abierto se cierra con «Decidí en la terminal». Los ya cerrados localmente no se reabren aunque `/estado` aún los liste.
6. **Aviso nativo.** La interfaz envía por el puente solo `{tipo:"permiso-nuevo"}` (cuando aparece un `id` nunca visto) y `{tipo:"permiso-fin"}` (al quedar sin permisos); sin datos. `AvisoNativo` publica en el canal `permisos` (importancia alta, sonido de notificación por defecto, vibración, visibilidad privada: ni el comando ni el proyecto aparecen en el bloqueo), con `setFullScreenIntent`, `setShowWhenLocked`/`setTurnScreenOn` y brillo de ventana al 100 % hasta `permiso-fin`. Si las notificaciones están desactivadas, vibra directo.
7. **Sondeo.** `/estado` se consulta cada 1 s siempre (antes 2 s), para cumplir el aviso en ≤ 2 s (AC-010) sin depender de un estado previo.
8. **Manifiesto.** Se agregan `POST_NOTIFICATIONS` (Android 13+, se pide una vez al abrir) y `USE_FULL_SCREEN_INTENT` (permiso normal; permite encender la pantalla bloqueada). `VIBRATE` ya estaba.
