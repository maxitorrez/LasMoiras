# Arquitectura de información

Tres pestañas fijas en el **travesaño** (barra superior de 48 dp) + una capa que interrumpe. Cambio del 2026-12-07: el Señor eligió el teléfono **horizontal** (914×411 dp) y el mundo visual **«Telar de urdimbre»**; las pestañas pasaron de abajo a arriba y cada sesión de Claude se dibuja como un hilo vertical (prototipo: `laquesis/web/`).

| Pestaña | Nombre visible | Contenido (de más a menos importante) | FR |
|---|---|---|---|
| 1 | **Inicio** | Estado de Claude en una línea («2 trabajando · 1 te espera») · CPU · RAM · GPU · red · discos · botonera | FR-002, FR-003 (resumen), FR-007 |
| 2 | **Claude** | Sesiones (proyecto, estado, tiempo) → detalle con subagentes | FR-003, FR-004 |
| 3 | **Desarrollos** | Proyectos en curso, ordenados por última actualización, con sus 3 botones | FR-008 |
| capa | **Átropos** (tarjeta de permiso) | Encima de todo; no es pestaña | FR-005, FR-006 |

- Cabecera fija: marca «Las Moiras» · hora · estado de conexión (punto + texto).
- Indicador de atención: punto en la pestaña «Claude» cuando hay una sesión esperando al Señor.
- Vocabulario visible (sin jerga): «trabajando», «te espera», «terminó», «falló»; «Aprobar» / «Denegar»; «Abrir en Claude Code», «Abrir en VS Code», «Levantar servidor».
- Los nombres mitológicos (Cloto, Láquesis, Átropos) son internos: en pantalla solo aparece «Las Moiras» [propuesta].
