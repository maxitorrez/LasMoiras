# Estrategia de pruebas — Las Moiras (E5, 2026-12-07)

Skill: `tdd-testing-validation`. Todo comportamiento nuevo entra por RED → GREEN → REFACTOR → REGRESSION → DOCUMENTATION; el rojo se ve antes de escribir el código (la prueba y el código nunca en el mismo lote).

## Niveles y herramientas

| Nivel | Cloto (Node 26) | Láquesis (APK) | Qué cubre |
|---|---|---|---|
| Unitarias | `node:test` (sin dependencias, como PanelAres) | JUnit 5 (lógica Kotlin) + `node:test` sobre los módulos JS de la interfaz | Reglas BR-001..009, clasificador de riesgo (BR-005), enmascarado de secretos, métricas, `desarrollos` |
| Integración | Servidor real levantado en un puerto efímero, con `fetch` | Instrumentadas en el e22 (`connectedAndroidTest`) | Rutas HTTP con auth, flujo de eventos, hooks → Átropos → respuesta |
| Contrato | Fixtures **reales** de los hooks de Claude Code 2.1.337 capturados de una sesión (no inventados) | — | `/hooks/v1/*` acepta los JSON que Claude manda y responde el formato que Claude lee |
| Ataque (seguridad) | SEC-01..34 en `node:test` + guion `curl` + página web hostil local | WebView: CSP, `textContent`, navegación bloqueada | Cada amenaza T-01..T-18 con ≥1 prueba |
| E2E real | Claude Code real con los hooks instalados en una carpeta de prueba (como `pruebas/e2e-permiso/`) | El e22 real por USB | Permiso pedido por Claude → suena el e22 → aprobar → el comando corre; responder en la terminal cierra la tarjeta |
| No funcionales | Arranque < 2 s; CPU de Cloto en reposo < 2 % de un hilo | Memoria del WebView medida 8 h + 31,6 h previas (define el umbral de BR-009); reinicio del renderizador < 10 s (AC-023); 6 h sin intervención (AC-022, cambiado de 24 h a 8 h y luego a 6 h el 2026-12-14; dispensado por el Señor el 2026-12-22) | |
| Accesibilidad | — | Contraste medido con herramienta; TalkBack anuncia estados | WCAG 2.2 AA |

## Reglas para este proyecto
- **Ataque antes de declarar validado** el ejecutor de acciones (T-06) y el clasificador de riesgo (T-09): escapes, comillas anidadas, `;`, `&&`, `|`, `` ` ``, `$()`, Unicode homoglifos, mayúsculas/minúsculas, rutas con `..`, enlaces simbólicos, comandos largos y codificados. Cada evasión encontrada queda como prueba permanente.
- **Las pruebas en proceso no alcanzan:** antes de validar cada hito se arranca Cloto real (`node cloto/src/main.js`) y se le pega por el túnel adb desde el e22.
- **Puerto 5330:** antes de arrancar Cloto se comprueba que esté libre y que 5320 (PanelAres) y 5190 (HADES) sigan respondiendo como antes (regresión del sistema).
- **Hooks en `~/.claude/settings.json`:** se instalan con un script con `-Quitar`, se prueba primero en una carpeta de prueba con `settings.local.json`, y una prueba confirma que si Cloto está apagado Claude Code sigue preguntando en la terminal sin demora.
- **Conteo de suites:** cada corrida informa cantidad de suites y pruebas; el total no baja sin motivo escrito.
- Sin datos reales en las pruebas salvo los fixtures de hooks capturados de una sesión de prueba (sin secretos).

## Backlog priorizado (E6, una funcionalidad por vez)
| Orden | Funcionalidad | Por qué en este orden |
|---|---|---|
| 1 | Cloto base: servidor, Host/Origin, auth, registro (T-01, T-02, T-11, T-13) | Toda otra pieza se apoya en esto |
| 2 | FR-001 Emparejar (ventana de la PC) | Sin credencial no hay cliente |
| 3 | Láquesis APK mínima: WebView + interfaz del prototipo + conexión + FR-009 recuperación | Primer valor en el e22 |
| 4 | FR-002 Estado de la PC (porta métricas de PanelAres) | Primer valor visible |
| 5 | FR-003/FR-004 Sesiones y subagentes por hooks | Diferencial |
| 6 | FR-005/FR-006 Átropos + clasificador de riesgo | Diferencial principal; el más crítico (T-09) |
| 7 | FR-007 Botonera (catálogo) | T-06 crítico |
| 8 | FR-008 Desarrollos en curso | Depende del catálogo (BR-007) |
| 9 | Medición 24 h + umbral BR-009 + pentest manual | Compuerta de uso diario |
