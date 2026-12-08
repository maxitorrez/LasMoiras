# Registro de compuertas

| Fecha | Etapa | Resultado | Motivo | Aprobó |
|---|---|---|---|---|
| 2026-12-07 | E0 Descubrimiento | Pendiente | Borrador entregado; falta la revisión del Señor (MVP y preguntas abiertas en `business/product-definition.md` §7) | — |
| 2026-12-07 | E0 Descubrimiento | Aprobado | Preguntas §7 respondidas; MVP ampliado (D-004). Queda para E1: qué hace «abrir» un desarrollo en la PC | el Señor («ok») |
| 2026-12-07 | E1 Definición funcional | Pendiente | Fichas FR-001..009, BR-001..009, AC-001..023 entregadas; faltan las confirmaciones de las BR «Propuesta» y los [PENDIENTE] | — |
| 2026-12-07 | E1 Definición funcional | Aprobado | BR-001..009 confirmadas; Windows Terminal confirmado; hooks de Claude Code verificados en la documentación oficial. Quedan para medir en E2 (no son reglas sin definir): umbral de memoria (BR-009), minutos de «inactiva» (FR-003), espera extra de AC-011; patrones de riesgo alto (BR-005) en E4 | el Señor («confirmo») |
| 2026-12-07 | E2 Arquitectura | Pendiente | Borrador + ADR-001..008 entregados; faltan la prueba del permiso, mediciones (GPU/red, memoria del WebView, batería) y aprobación de los ADR | — |
| 2026-12-07 | E2 Arquitectura | Pendiente (casi) | ADR aprobados, herramientas instaladas, GPU/red/batería medidas. Falta solo la prueba del permiso (`pruebas/e2-permiso/`); la memoria del WebView se mide en E6 | el Señor aprobó los ADR |
| 2026-12-07 | E2 Arquitectura | Aprobado | Prueba real del permiso hecha: la terminal no espera al hook → plazo de Átropos 120 s y cierre de tarjeta por `PostToolUse`. Memoria del WebView: se mide en E6 (BR-009) | el Señor (ADR) + prueba ejecutada |
| 2026-12-07 | E3 UX/UI | Pendiente | Flujos F-1..F-6, arquitectura de información, wireframes SCR-001..007 + VEN-001 entregados. Faltan: aprobación de flujos, orientación, dirección visual; luego prototipo navegable y design system | — |
| 2026-12-07 | E3 UX/UI | Pendiente (aprobación del Señor) | Horizontal + mundo «Telar de urdimbre» elegidos por el Señor; prototipo navegable `laquesis/web/` revisado por impeccable (3 rondas, veredicto ship sobre los arreglos); `DESIGN.md` + `.impeccable/design.json` escritos. Sin captura revisada: vistas Claude, Detalle, Desarrollos, permiso normal; pulso de «tensión» sin revisión de movimiento | — |
| 2026-12-07 | E3 UX/UI | Aprobado | Prototipo, DESIGN.md y docs/ux-ui aprobados | el Señor («aprobado») |
| 2026-12-07 | E4 Amenazas | Pendiente | `docs/security/threat-model.md`: T-01..T-18 con riesgo, control y prueba; define riesgo alto (BR-005). Pide aprobación: cambio de BR-007 (servidor registrado en la PC), solo allow/deny desde el teléfono, aceptación de T-16 | — |
| 2026-12-07 | E4 Amenazas | Aprobado | Los tres puntos aprobados: BR-007 cambiada, teléfono solo allow/deny, T-16 aceptada formalmente | el Señor («ok») |
| 2026-12-07 | E5 Testing y backlog | Entregado | `docs/testing/`: estrategia por niveles, TC-001..023, SEC-01..34, REG-01..03, matriz de trazabilidad y backlog de 9 pasos | — |
| 2026-12-07 | **Revisión de alcance y arquitectura** | Pendiente | Aprobación explícita del Señor antes de escribir código de producto (E6) | — |
| 2026-12-07 | Revisión de alcance y arquitectura | Aprobado | Inicio de E6 | el Señor («si») |
| 2026-12-08 | E6 paso 4c (seguridad) | Aprobado por verificación | Revisión security T-04: M-1, M-2, B-3 (tras arreglo), B-4, B-5, I-1, I-2, I-3 cerrados; sin Críticos/Altos/Medios nuevos; N-1 (T-22) queda para T-06. Cloto 115/116 (1 saltada), humo 18/18, JVM 27/27, emparejamiento real en el e22 | Ares (verificación) — falta el visto bueno del Señor |
| 2026-12-08 | E6 paso 4c (seguridad) | Aprobado | Visto bueno del Señor sobre la verificación T-04 | el Señor («cerrá el 4c») |
| 2026-12-08 | E6 paso 5 (sesiones y subagentes) | Aprobado | Prueba real en el e22: «PC conectada» tras reconectar USB; una sesión de Claude Code con subagente apareció en el telar. Cloto 156/157 (1 saltada), humo 20/20 | el Señor («el subagente aparece en el telar») |
| 2026-12-08 | E6 paso 6 (Átropos: permisos desde el teléfono) | Aprobado | Prueba real en el e22, confirmada en `registro.jsonl`: denegar; doble toque en riesgo alto; un toque en riesgo normal; contestar en la terminal cierra la tarjeta (`cerrado-por-terminal`); con la pantalla atenuada se enciende y suena (lo comprobó el Señor). `conexion-cerrada` de las 16:28 UTC explicado (Esc en la terminal corta el hook). Cloto 223/224 (1 saltada), humo 32/32, JVM 32/32. Riesgos abiertos en `atropos-v1.md` §7 | el Señor («cerrá el paso 6») |
