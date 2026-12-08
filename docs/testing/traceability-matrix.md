# Matriz de trazabilidad (E5; resultados y evidencia se completan en E6)

| FR | US | BR | Pantalla | Componente | API | Unit / Integ. | Funcional | Seguridad | Resultado | Evidencia | Versión |
|---|---|---|---|---|---|---|---|---|---|---|---|
| FR-001 | US-001 | BR-002, BR-003 | SCR-001, VEN-001 | emparejamiento, dialogo-pc | #1, #2 | sí | TC-001..004 | SEC-05..10 | Pendiente | — | — |
| FR-002 | US-002 | BR-009 | SCR-002 | metricas, estado | #3, #4 | sí | TC-005, TC-006 | SEC-01..03 | Pendiente | — | — |
| FR-003 | US-003 | — | SCR-003 | hooks, sesiones | #4, #9 | sí | TC-007 | SEC-17/18 | Pendiente | — | — |
| FR-004 | US-004 | — | SCR-004 | hooks, sesiones | #4, #9 | sí | TC-008/009 | SEC-26 | Pendiente | — | — |
| FR-005 | US-005 | BR-004 | SCR-005 | atropos | #4, #9 | sí | TC-010, TC-011 | SEC-27/28 | Pendiente | — | — |
| FR-006 | US-006 | BR-004, BR-005 | SCR-005 | atropos, clasificador | #5, #9 | sí | TC-012..015 | SEC-19..23 | Pendiente | — | — |
| FR-007 | US-007 | BR-001 | SCR-002 | acciones | #6 | sí | TC-016, TC-017 | SEC-11..13 | Aprobado (AC-016 pendiente: la PC no tiene micrófono) | `registro.jsonl` 2026-12-08 19:01–19:02 UTC; Cloto 259/260, humo 38/38, JVM 36/36 | — |
| FR-008 | US-008 | BR-001, BR-006..008 | SCR-006, SCR-007 (página en Chrome) | `cloto/src/desarrollos/`, `GET/POST /api/v1/desarrollos` | `desarrollos.test.js`, `servidores-pc.test.js`, `desarrollos-http.test.js`, `ReglasDesarrollosTest` | sí | TC-018..021 (humo: lista, servidor real arrancando → listo, BR-008) | SEC-14..16, SEC-32 (nativo solo abre puertos «listo», en Chrome) | Aprobado por el Señor en el e22 (2026-12-08) | Cloto 326/327, humo 53/53, JVM 45/45 | — |
| FR-009 | US-009 | BR-009 | todas | Láquesis nativa | #4, #8 | sí | TC-022, TC-023 | SEC-29..31 | Pendiente | — | — |
