# Arquitectura — Las Moiras (borrador E2, 2026-12-07)

Incluye componentes, modelo de datos, escalabilidad y recuperación (fusión anotada en `docs/README.md`). Contratos de API: `api-contracts.md`. Decisiones: `docs/decisions.md` (ADR-001..008).

## 1. Vista general

```mermaid
flowchart LR
  subgraph PC["PC Windows 11 (127.0.0.1)"]
    CC["Claude Code\n(hooks http)"]
    CL["Cloto\nNode 26, 127.0.0.1:5330"]
    CAT[("acciones.json\ndispositivos.json\nregistro.jsonl")]
    SO["Windows: contadores,\nwt.exe, code, audio"]
    ADB["adb server :5037"]
    CC -- "POST /hooks/v1/* (token de hooks)" --> CL
    CL --- CAT
    CL -- "solo acciones del catálogo\n(spawn sin shell)" --> SO
  end
  subgraph TEL["moto e22 (Android 12)"]
    LA["Láquesis\nAPK Kotlin + WebView\ninterfaz web empaquetada"]
  end
  LA -- "HTTP + flujo de eventos\n127.0.0.1:5330 vía adb reverse\nBearer token del dispositivo" --> ADB --> CL
```

- **Límite de confianza 1 — teléfono → PC:** todo pasa por el túnel USB de adb (`adb reverse tcp:5330 tcp:5330`). Para Cloto la conexión llega desde `127.0.0.1`, igual que cualquier programa local; por eso **toda** ruta exige credencial (BR-002), sin excepción por origen.
- **Límite de confianza 2 — Claude Code → Cloto:** hooks `http` con un token propio de hooks (variable de entorno de usuario), que solo sirve para `/hooks/v1/*`.
- **Límite de confianza 3 — Cloto → Windows:** Cloto ejecuta solo acciones del catálogo, con ejecutable y argumentos fijos, `spawn` sin shell (BR-001).
- **Síncrono:** acciones, decisiones, emparejamiento. **Asíncrono:** eventos de Claude Code y métricas → flujo de eventos hacia Láquesis.
- **Átropos** no es un proceso: es el módulo de decisiones de Cloto (permisos, acciones de riesgo) y su pantalla en Láquesis.

## 2. Componentes de Cloto (monolito modular)

```mermaid
flowchart TB
  HTTP["http/ (rutas, Host check, auth, límites)"] --> EMP["emparejamiento/"]
  HTTP --> EST["estado/ (instantánea + flujo de eventos)"]
  HTTP --> HK["hooks/ (eventos de Claude Code)"]
  HTTP --> AT["atropos/ (permisos pendientes, riesgo, decisiones)"]
  HTTP --> ACC["acciones/ (catálogo, ejecutor)"]
  HK --> SES["sesiones/ (sesiones y subagentes en memoria)"]
  HK --> AT
  EST --> MET["metricas/ (CPU, RAM, GPU, discos, red)"]
  EST --> DES["desarrollos/ (BR-006, lectura de RESUMEN.md)"]
  ACC --> DES
  EMP --> DLG["dialogo-pc/ (ventana de confirmación en Windows)"]
  todos["todos"] -.-> REG["registro/ (JSONL de auditoría)"]
```

| Módulo | Responsabilidad | Origen |
|---|---|---|
| `metricas` | Cálculos puros de CPU, RAM, discos | Portado de PanelAres `src/metricas.js` con sus pruebas |
| `desarrollos` | Lista de desarrollos en curso (BR-006) | Portado de PanelAres `src/resumen.js` + `src/proyectos.js`, con el filtro nuevo |
| `http` | Servidor `node:http`, chequeo de `Host` (421), tope de cuerpo, auth | Base PanelAres `src/servidor.js` |
| `emparejamiento` + `dialogo-pc` | Código de 6 dígitos; confirmación **solo** en una ventana que abre Cloto en la PC (no hay ruta HTTP para aprobar) | Nuevo |
| `hooks`, `sesiones` | Estado de sesiones y subagentes a partir de eventos | Nuevo |
| `atropos` | Cola de permisos, clasificación de riesgo (BR-005), espera de la decisión, vencimiento (BR-004) | Nuevo |
| `acciones` | Catálogo por ID, ejecutor sin shell, multimedia/volumen/micrófono | Nuevo |
| `registro` | Una línea JSON por emparejamiento, decisión y acción | Nuevo |

## 3. Láquesis (APK)

- Actividad única a pantalla completa con un WebView; la interfaz (HTML/CSS/JS sin framework) va **dentro del APK** y se sirve con `WebViewAssetLoader` (`https://appassets.androidplatform.net`). Ninguna página de Cloto se carga en el WebView: la interfaz solo llama a la API con su credencial.
- Credencial guardada cifrada (Android Keystore).
- 24/7: `FLAG_KEEP_SCREEN_ON`; `onRenderProcessGone` → recrea el WebView (AC-023); vigilancia de memoria con recarga al superar el umbral (BR-009, a medir); la app se registra como **pantalla de inicio** (categoría HOME) para abrirse sola al reiniciar el teléfono (en Android 12 un receptor de arranque no puede abrir una actividad).
- Aviso de permiso (FR-005): enciende la pantalla, suena y vibra desde el lado nativo (canal de notificación de prioridad alta).
- Punto B: la misma interfaz web podrá servirse a la notebook de Hefesto más adelante; por eso la interfaz es web y no nativa.

## 4. Flujo de un permiso (FR-005/FR-006)

```mermaid
sequenceDiagram
  participant CC as Claude Code
  participant CL as Cloto (Átropos)
  participant LA as Láquesis
  CC->>CL: POST /hooks/v1/permission-request (espera abierta)
  CL->>LA: evento permiso.nuevo (proyecto, herramienta, comando/diff, riesgo)
  LA-->>CL: POST /api/v1/permisos/{id}/decision
  CL-->>CC: 200 {hookSpecificOutput.decision.behavior}
  Note over CL,CC: sin decisión antes del plazo → 200 vacío → la terminal decide (BR-004)
```

**Prueba `pruebas/e2-permiso/` (2026-12-07, Claude Code 2.1.337, `--permission-mode default`) [HECHO]:** el hook arrancó a las 15:11:51.790; el Señor vio el cuadro **enseguida**, lo aprobó y `whoami` respondió **al instante**; el hook siguió vivo hasta completar sus 20 s (fin 15:12:11.812). Otro hook iniciado a las 15:12:34 no registró fin: se cortó al cerrar la sesión.

Consecuencias de diseño:
- La terminal **no espera** al hook: el Señor contesta donde quiera, y gana el primero. → **Plazo de Átropos: 120 s** (no demora a nadie); al vencer, 200 vacío (BR-004).
- Contestar en la terminal **no cancela** la petición del hook: Cloto no puede enterarse por el corte de la conexión. → Átropos cierra la tarjeta («Ya respondido», AC-015) cuando llega `PostToolUse`/`PostToolUseFailure` de la misma sesión con la misma herramienta y entrada, o un `Stop` de esa sesión; se suman esos dos hooks a la lista.
- Una decisión del teléfono que llega tarde (la terminal ya decidió) se descarta sin efecto.

**[HECHO, 2026-12-07]** el Señor usa `defaultMode: auto` en `~/.claude/settings.json`: los comandos que el clasificador considera seguros se aprueban sin preguntar y **no** disparan `PermissionRequest` (intento 1 de la prueba: `whoami` corrió sin cuadro y el hook no se ejecutó). Consecuencia: FR-005/FR-006 cubren solo lo que el modo auto deriva al Señor; conviene sumar el evento `PermissionDenied` (denegaciones del modo auto) como aviso informativo en Láquesis [propuesta para E6, no cambia el MVP].

## 5. Modelo de datos (archivos, sin base de datos)

No hay organizaciones ni multiusuario (uso propio, un solo Señor): la regla multi-tenant no aplica; el aislamiento es **por dispositivo** (credencial propia, revocable).

| Entidad | Campo | Tipo | Nulo | Restricción | Descripción | Sensible |
|---|---|---|---|---|---|---|
| Dispositivo (`dispositivos.json`) | `id` | texto (uuid) | no | único | Identificador | no |
| | `nombre` | texto | no | ≤ 40 | «moto e22» | no |
| | `serie` | texto | sí | | Serie adb | no |
| | `tokenHash` | texto (SHA-256 hex) | no | único | Huella de la credencial; la credencial nunca se guarda en la PC | sí (derivado) |
| | `creado`, `ultimoUso` | fecha ISO | no / sí | | | no |
| | `revocado` | booleano | no | | BR-002 | no |
| Acción (`acciones.json`) | `id` | texto | no | único, `[a-z0-9.-]+` | ID que manda el teléfono | no |
| | `etiqueta`, `icono` | texto | no | | Botón | no |
| | `tipo` | enum `programa`\|`url`\|`tecla`\|`audio` | no | | Ejecutor | no |
| | `programa`, `argumentos` | texto, lista | sí | ruta absoluta | Fijos; nunca vienen del teléfono | no |
| | `riesgo` | enum `normal`\|`alto` | no | | `alto` pide doble toque | no |
| Servidor de proyecto (`<proyecto>/.moiras.json`) | `comando`, `argumentos`, `puerto` | texto, lista, entero | no | puerto 1024–65535 | Habilita el botón «Servidor» (BR-007) | no |
| Sesión (memoria) | `sessionId`, `cwd`, `estado`, `ultimoEvento` | | | | Se rearma con los eventos | no |
| Subagente (memoria) | `agentId`, `agentType`, `sesion`, `estado`, `inicio`, `fin`, `resumen` | | | | FR-004 | puede contener código |
| Permiso (memoria) | `id`, `sesion`, `herramienta`, `entrada`, `riesgo`, `vence`, `estado` | | | | FR-006 | puede contener rutas o comandos |
| Registro (`registro.jsonl`) | `hora`, `tipo`, `dispositivo`, `detalle`, `resultado` | | | solo agregar | Auditoría | no guarda tokens |

Ubicación: `%LOCALAPPDATA%\LasMoiras\` (fuera del vault; sin secretos en el repositorio).

## 6. Versionado, escalabilidad, recuperación

- **Versionado:** API con `/v1` en la ruta; Láquesis manda su versión y Cloto rechaza con 426 una versión incompatible. Releases con semver; Cloto y Láquesis se publican juntos.
- **Escalabilidad:** un usuario, ≤ 5 dispositivos, ≤ 50 sesiones, ≤ 200 subagentes en memoria (los más viejos se descartan). Flujo de eventos con ≤ 1 mensaje de métricas cada 2 s.
- **Recuperación:** RTO de Cloto ≤ 10 s (vigilante en el Inicio de Windows, como Hefesto); RPO: no hay datos de negocio; `dispositivos.json` perdido = volver a emparejar (1 min). Si Cloto cae, los hooks fallan sin bloquear (`onFailure` por defecto `continue`) y Claude Code pregunta en la terminal como siempre. Si cae adb, Cloto reintenta `adb reverse` cada 5 s mientras el teléfono esté conectado.
- **Observabilidad:** registro JSONL con nivel, módulo y duración; `/api/v1/salud` para el vigilante.

## 7. Pendientes de E2

- Momento del permiso (prueba `pruebas/e2-permiso/`) → plazo de espera de Átropos.
- ~~GPU y red~~ (medido 2026-12-07): GPU **AMD Radeon RX 560** (sin `nvidia-smi`) → contadores de Windows `\GPU Engine(*)\Utilization Percentage`; red Ethernet Realtek 1 Gbps + Wi-Fi TP-Link USB → contadores `\Network Interface(*)\Bytes Total/sec`. Ambos leídos por un ayudante PowerShell fijo.
- Umbral de memoria del WebView en el e22 → medir con el prototipo en E6.
- ~~Batería~~ (medido 2026-12-07): el e22 carga por USB a 500 mA y no expone límite de carga (`dumpsys battery`, `settings global`). Mitigación R-05 en Láquesis: pantalla atenuada cuando no hay actividad; el Señor puede considerar un cargador con corte o un temporizador.
- ~~Herramientas de Android~~: instaladas (SDK platform 36, build-tools 36.0.0, Gradle 9.9.2).
