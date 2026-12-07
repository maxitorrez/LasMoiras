# Contratos de API v1 — Cloto (borrador E2)

Base: `http://127.0.0.1:5330`. Todas las rutas: `Host` debe ser `127.0.0.1:5330` o `localhost:5330` (si no, 421); cuerpo JSON ≤ 64 KiB (si no, 413); errores con cuerpo `{ "error": "<codigo>", "mensaje": "<texto>" }`. Un 200 es éxito técnico; el resultado de negocio va en el cuerpo.

Autenticación: **D** = `Authorization: Bearer <credencial del dispositivo>` (BR-002). **H** = `Authorization: Bearer <token de hooks>`. Sin credencial válida → 401 `no-autorizado` (respuesta idéntica para credencial ausente, mala o revocada).

| # | Método y ruta | Auth | Propósito | Entrada | Salida | Errores | Idempotencia | Límite |
|---|---|---|---|---|---|---|---|---|
| 1 | `POST /api/v1/emparejamientos` | ninguna | Pedir emparejar (FR-001) | `{nombre ≤40}` | `201 {id, codigo(6 díg.), vence}`; Cloto abre la ventana en la PC | 429 `demasiados` | no aplica: cada pedido es nuevo | 1 pendiente a la vez; 5/min |
| 2 | `GET /api/v1/emparejamientos/{id}` | ninguna (el `id` es aleatorio de 128 bits) | Consultar resultado | — | `{estado: pendiente\|aprobado\|rechazado\|vencido, credencial?}`; la credencial se entrega **una sola vez** | 404 | sí | 1/s |
| 3 | `GET /api/v1/estado` | D | Instantánea: pc, sesiones, subagentes, permisos, acciones | — | objeto | 401 | sí | — |
| 4 | `GET /api/v1/eventos` | D | Flujo de eventos (NDJSON por `fetch` en streaming; EventSource no admite encabezados) | — | líneas `{tipo, datos}`; latido cada 5 s | 401 | sí | 2 conexiones por dispositivo |
| 5 | `POST /api/v1/permisos/{id}/decision` | D | Aprobar o denegar (FR-006) | `{decision: aprobar\|denegar, confirmacion?: token de 2.º toque}` | `{resultado: aplicado\|requiere-confirmacion\|ya-respondido}` | 404, 409 `vencido` | sí, por `{id}` | — |
| 6 | `POST /api/v1/acciones/{id}` | D | Ejecutar acción del catálogo (FR-007/FR-008) | `{confirmacion?}` | `{resultado: hecho\|requiere-confirmacion\|fallo, detalle}` | 404 `accion-desconocida` (se registra) | no: cada toque ejecuta | 10/s |
| 7 | `GET /api/v1/desarrollos` | D | Lista BR-006 con sus acciones | — | `[{id, nombre, estado, actualizado, acciones[]}]` | 401 | sí | — |
| 8 | `GET /api/v1/salud` | ninguna | Vigilante | — | `{ok, version}` sin datos | — | sí | — |
| 9 | `POST /hooks/v1/{evento}` | H | Eventos de Claude Code: `session-start`, `session-end`, `notification`, `stop`, `subagent-start`, `subagent-stop`, `permission-request` (espera hasta 120 s), `post-tool-use`, `post-tool-use-failure` (cierran la tarjeta si la terminal respondió primero) | JSON del hook (documentación oficial) | `200` vacío; en `permission-request`, `200 {hookSpecificOutput:{hookEventName:"PermissionRequest", decision:{behavior}}}` o vacío al vencer | 401, 404 | `permission-request` se correlaciona por `session_id` + `tool_name` + `tool_input` | — |

Aprobar un emparejamiento **no** tiene ruta HTTP: se hace solo en la ventana que Cloto abre en la PC.
