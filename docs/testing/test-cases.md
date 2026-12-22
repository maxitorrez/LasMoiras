# Casos de prueba (diseñados en E5; resultado se completa en E6)

Formato: ID · requerimiento · objetivo · entrada/acción · esperado. Estado inicial de todos: **Pendiente**.

## Funcionales (uno o más por criterio de aceptación)
| TC | AC / FR | Acción | Esperado |
|---|---|---|---|
| TC-001 | AC-001 / FR-001 | Emparejar con código coincidente, «Permitir» en la PC | Teléfono recibe credencial; `dispositivos.json` guarda solo el hash |
| TC-002 | AC-002 | Emparejar y no confirmar 120 s | `vencido`; sin credencial |
| TC-003 | AC-003 | `GET /api/v1/estado` sin credencial | 401 `no-autorizado`, cuerpo sin datos |
| TC-004 | AC-004 | Revocar y repetir pedido | 401; Láquesis vuelve a SCR-001 |
| TC-005 | AC-005 | CPU bajo carga vs. Administrador de tareas | Diferencia ≤ 10 puntos, atraso ≤ 3 s |
| TC-006 | AC-006 | Detener Cloto | «Sin conexión» ≤ 10 s; reconexión sola |
| TC-007 | AC-007 | Dos sesiones reales de Claude | Ambas con carpeta y estado |
| TC-008/009 | AC-008/009 | Sesión con 2 subagentes | Filas «corriendo» → «terminó» con duración y resumen |
| TC-010 | AC-010 | Permiso `Bash` con pantalla atenuada | Suena y muestra la tarjeta ≤ 2 s |
| TC-011 | AC-011 | Teléfono desconectado + permiso | La terminal pregunta sin demora medible (≤ 1 s extra) |
| TC-012/013 | AC-012/013 | Aprobar / denegar | Claude ejecuta / no ejecuta |
| TC-014 | AC-014 | Riesgo alto, un solo toque | No aprueba; 5 s → vuelve a «Aprobar» |
| TC-015 | AC-015 | Responder en la terminal | Tarjeta cierra «Ya respondido» (vía `PostToolUse`) |
| TC-016 | AC-016 | «Silenciar mic» | Micrófono predeterminado silenciado |
| TC-017 | AC-017 | ID de acción inexistente | 404, registrado, nada ejecutado |
| TC-018..021 | AC-018..021 | Desarrollos: orden, Claude Code, sin servidor registrado, servidor ya corriendo | Según AC |
| TC-022/023 | AC-022/023 | 6 h con `node pc/medir.mjs` (por omisión 6 h); matar el renderizador | `ac022.aprobado: true` en el resumen JSON (cobertura ≥ 98 %, 0 reinicios, memoria ≤ 1 MB/h, CPU p95 < 2 %); vuelve ≤ 10 s. **TC-022 dispensado por el Señor (2026-12-22), no se repite** |

## Seguridad (SEC, de `docs/security/threat-model.md`)
| SEC | T | Prueba |
|---|---|---|
| SEC-01 | T-01 | `Host: evil.example` → 421 |
| SEC-02 | T-01 | `Origin: http://evil.example` → 403, sin `Access-Control-*` en la respuesta |
| SEC-03 | T-01 | Preflight `OPTIONS` → 405 sin cabeceras CORS |
| SEC-04 | T-01 | Página web hostil local intenta `fetch` y `<form>` a todas las rutas → ninguna surte efecto (manual + registro) |
| SEC-05 | T-02 | Credencial mala, vacía, revocada y de longitud distinta → 401 idéntico; comparación en tiempo constante (`timingSafeEqual`) |
| SEC-06..08 | T-03 | No existe ruta HTTP de aprobación (barrido de rutas); 2.º emparejamiento simultáneo → 429; ventana muestra serie adb |
| SEC-09 | T-04 | `dispositivos.json` no contiene la credencial; ACL solo del usuario |
| SEC-10 | T-05 | `allowBackup=false` en el manifiesto; credencial no legible en `/data` sin Keystore |
| SEC-11 | T-06 | IDs con `../`, `;`, `&&`, `|`, `` ` ``, `$()`, espacios, Unicode, > 40 caracteres → 404 sin ejecutar |
| SEC-12 | T-06 | El cuerpo con campos extra (`args`, `cmd`) se ignora: el proceso recibe solo los argumentos del catálogo |
| SEC-13 | T-06 | `spawn` con `shell:false` verificado (doble de proceso registra la llamada) |
| SEC-14..16 | T-07 | Ruta fuera de `P:\Desarrollos`, enlace simbólico que sale, servidor no registrado → rechazo |
| SEC-17/18 | T-08 | Hook sin token o con token de dispositivo → 401; credencial de dispositivo no sirve en `/hooks` ni viceversa |
| SEC-19..22 | T-09 | Batería del clasificador: cada patrón de § Riesgo alto → alto; variantes de evasión (`git  push`, `GIT PUSH`, `g\it push`, `$(echo git) push`, `iwr|iex`, base64) → alto; comandos inocuos (`npm test`, `git status`) → normal; la respuesta nunca lleva `updatedInput`/`updatedPermissions` |
| SEC-23 | T-10 | Decisión doble / tardía → `ya-respondido` / 409 |
| SEC-24/25 | T-11 | Registro solo agrega; enmascara `Bearer x`, `token=x`, claves largas |
| SEC-26 | T-12 | El flujo de eventos aplica el mismo enmascarado |
| SEC-27/28 | T-13 | Cuerpo de 1 MiB → 413; Cloto caído → Claude Code sigue (hook `onFailure: continue`) |
| SEC-29..31 | T-14 | Proyecto llamado `<img src=x onerror=alert(1)>` se muestra como texto; CSP presente; navegación externa bloqueada |
| SEC-32 | T-15 | La página de servidor no ve la credencial |
| SEC-33/34 | T-17 | `verification-metadata.xml` activo; `package.json` de Cloto sin dependencias |

## Regresión del sistema
| TC | Prueba |
|---|---|
| REG-01 | Antes y después de instalar Cloto: 5320 (PanelAres) y 5190 (HADES) responden igual |
| REG-02 | Antes y después de instalar los hooks: los hooks existentes de `~/.claude/settings.json` (SessionStart de Ares, `bloquear-escritura-shell`, `revisar-*`, impeccable) siguen presentes y corren |
| REG-03 | `-Quitar` del instalador de hooks deja `settings.json` byte a byte como antes |
