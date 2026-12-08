# Fichas de funcionalidad — MVP

Piezas: **Cloto** (agente en la PC), **Láquesis** (panel en el e22), **Átropos** (control/decisiones). Actor único: el Señor (P1). Permisos: el Señor tiene todos; un dispositivo solo actúa con credencial válida (BR-002). Casos de prueba (TC): se asignan en E5. Los casos de uso se describen en el flujo de cada ficha (fusión anotada en `docs/README.md`).

Mecanismo de Claude Code **[HECHO, verificado en https://code.claude.com/docs/en/hooks el 2026-12-07]**: hooks `PermissionRequest` (responde `hookSpecificOutput.decision.behavior` = allow/deny; sin respuesta = sin decisión), `SubagentStart` / `SubagentStop` (`agent_id`, `agent_type`, `last_assistant_message`), `Notification` (`permission_prompt`, `idle_prompt`, `agent_needs_input`…), `Stop`, `SessionStart`/`SessionEnd`; todos con `session_id` y `cwd`. Pueden ser de tipo `http` (POST a una URL, con encabezados desde variables de entorno). A verificar en E2: si la terminal muestra el aviso mientras el hook `PermissionRequest` espera o recién cuando termina (afecta AC-011).

---

### FR-001 — Emparejar y conectar el teléfono
1. Identificador: FR-001
2. Nombre: Emparejamiento y conexión por USB
3. Objetivo: que solo el e22 del Señor pueda hablar con Cloto.
4. Descripción: con el teléfono por USB, Cloto abre el canal (`adb reverse`), muestra un código en la PC y en el teléfono; el Señor confirma en la PC y el teléfono recibe su credencial.
5. Actor: el Señor.
6. Precondiciones: depuración USB autorizada en el e22; Cloto corriendo; Láquesis instalada.
7. Flujo principal: 1) conectar USB 2) Cloto detecta el dispositivo 3) Láquesis pide emparejar 4) ambos muestran el mismo código 5) el Señor confirma en la PC 6) Láquesis guarda la credencial y muestra el tablero.
8. Alternativos: A1 ya emparejado → conecta directo. A2 desenchufe/reinicio → reconexión sola al volver (BR-009).
9. Excepciones: E1 no confirma en 120 s → «Emparejamiento cancelado». E2 credencial revocada → vuelve a pedir emparejar. E3 adb no disponible → Cloto avisa en la PC «adb no encontrado».
10. Reglas: BR-002, BR-003, BR-009.
11. Validaciones: código de 6 dígitos igual en ambos lados.
12. Entrada: serie del dispositivo (adb), confirmación del Señor.
13. Salida: credencial del dispositivo (guardada en el teléfono y su huella en la PC).
14. Dependencias: adb (Platform Tools).
15. Permisos: emparejar y revocar solo desde la PC.
16. Criterios: AC-001..AC-004.
17. Casos de prueba: [E5].
Estado: En análisis

### FR-002 — Estado de la PC
1. FR-002 2. Monitoreo de la PC
3. Objetivo: ver la salud de la PC sin cambiar de ventana.
4. Descripción: CPU, RAM, GPU, discos y red, actualizados cada 2 s [Propuesta].
5. Actor: el Señor. 6. Precondiciones: FR-001.
7. Flujo: 1) Láquesis abre el tablero 2) recibe datos de Cloto 3) muestra cifras y barras.
8. Alternativos: A1 sin GPU legible → la tarjeta muestra «no disponible».
9. Excepciones: E1 sin datos 10 s → «Sin conexión» (BR-009).
10. Reglas: BR-009. 11. Validaciones: porcentajes 0–100.
12. Entrada: contadores del sistema (Cloto). Fuente reutilizable: PanelAres `localhost:5320` [decidir en E2].
13. Salida: tarjetas en pantalla. 14. Dependencias: FR-001; PanelAres (opcional).
15. Permisos: solo lectura. 16. AC-005, AC-006. 17. [E5].
Estado: En análisis

### FR-003 — Sesiones de Claude Code
1. FR-003 2. Sesiones activas
3. Objetivo: saber qué sesión trabaja, cuál espera y cuál terminó.
4. Descripción: lista de sesiones con proyecto (carpeta), estado (trabajando / esperando permiso / esperando al Señor / terminada) y última actividad.
5. Actor: el Señor. 6. Precondiciones: FR-001; hooks de Cloto instalados en Claude Code.
7. Flujo: 1) un hook avisa a Cloto de un evento 2) Cloto actualiza la sesión 3) Láquesis refresca la lista.
8. Alternativos: A1 Cloto se reinicia → las sesiones reaparecen con el próximo evento.
9. Excepciones: E1 sesión sin eventos por más de [PENDIENTE] min → «inactiva».
10. Reglas: —. 11. Validaciones: —.
12. Entrada: eventos de hooks (id de sesión, carpeta, evento). 13. Salida: lista de sesiones.
14. Dependencias: supuesto de hooks (arriba). 15. Permisos: lectura.
16. AC-007. 17. [E5].
Estado: En análisis

### FR-004 — Panel de subagentes
1. FR-004 2. Subagentes de trabajo
3. Objetivo: seguir el trabajo de los subagentes mientras se desarrolla con ellos (pedido del Señor).
4. Descripción: por sesión, los subagentes lanzados: tipo, descripción de la tarea, estado (corriendo / terminado / falló), duración y el resumen que devolvieron.
5. Actor: el Señor. 6. Precondiciones: FR-003.
7. Flujo: 1) hook de inicio de subagente → Cloto crea la fila 2) hook de fin → estado y resumen 3) Láquesis lo muestra bajo su sesión.
8. Alternativos: A1 el mecanismo no informa el inicio → la fila aparece al terminar.
9. Excepciones: E1 resumen muy largo → se muestra recortado con «ver más».
10. Reglas: —. 11. Validaciones: —.
12. Entrada: eventos de subagente [PENDIENTE DE VERIFICAR qué datos traen]. 13. Salida: lista por sesión.
14. Dependencias: FR-003. 15. Permisos: lectura.
16. AC-008, AC-009. 17. [E5].
Estado: En análisis

### FR-005 — Aviso de permiso pendiente
1. FR-005 2. Aviso en el teléfono
3. Objetivo: enterarse sin mirar la terminal (hoy lo detecta a ojo).
4. Descripción: cuando una sesión pide permiso, Láquesis suena, se enciende la pantalla y muestra la tarjeta del permiso arriba de todo.
5. Actor: el Señor. 6. Precondiciones: FR-001, FR-003.
7. Flujo: 1) Claude pide permiso 2) hook → Cloto 3) Láquesis: sonido + tarjeta.
8. Alternativos: A1 varios a la vez → cola, el más viejo primero.
9. Excepciones: E1 teléfono desconectado → solo queda la terminal (BR-004).
10. Reglas: BR-004. 11. Validaciones: —.
12. Entrada: evento de permiso (sesión, herramienta, detalle). 13. Salida: aviso.
14. Dependencias: supuesto de hooks. 15. Permisos: lectura.
16. AC-010, AC-011. 17. [E5].
Estado: En análisis

### FR-006 — Aprobar o denegar con contexto (Átropos)
1. FR-006 2. Decidir un permiso
3. Objetivo: aprobar sabiendo qué se aprueba.
4. Descripción: la tarjeta muestra proyecto, herramienta, comando completo o archivo y cambio, y el nivel de riesgo; botones «Aprobar» y «Denegar».
5. Actor: el Señor. 6. Precondiciones: FR-005.
7. Flujo: 1) el Señor lee 2) toca «Aprobar» o «Denegar» 3) Cloto responde a Claude Code 4) la tarjeta se cierra y la sesión sigue.
8. Alternativos: A1 riesgo alto → doble toque (BR-005). A2 el Señor responde en la terminal primero → la tarjeta se cierra sola.
9. Excepciones: E1 sin respuesta → vuelve a la terminal (BR-004). E2 Claude ya no espera → «Ya respondido».
10. Reglas: BR-004, BR-005. 11. Validaciones: la decisión corresponde al permiso vigente (id).
12. Entrada: decisión del Señor. 13. Salida: decisión a Claude Code; registro en la PC.
14. Dependencias: supuesto de hooks. 15. Permisos: solo dispositivo emparejado.
16. AC-012..AC-015. 17. [E5].
Estado: En análisis

### FR-007 — Botonera
1. FR-007 2. Acciones rápidas
3. Objetivo: acciones de todos los días con un toque.
4. Descripción: botones del catálogo de la PC: abrir apps o URL, multimedia (play/pausa, siguiente), volumen, silenciar micrófono.
5. Actor: el Señor. 6. Precondiciones: FR-001.
7. Flujo: 1) toca un botón 2) Láquesis envía el ID 3) Cloto ejecuta 4) Láquesis confirma (vibración + estado).
8. Alternativos: —. 9. Excepciones: E1 falla la acción → «No se pudo: <motivo>».
10. Reglas: BR-001. 11. Validaciones: ID existente.
12. Entrada: ID de acción. 13. Salida: resultado. 14. Dependencias: catálogo de acciones (archivo en la PC, editable a mano en el MVP).
15. Permisos: dispositivo emparejado. 16. AC-016, AC-017. 17. [E5].
Estado: En análisis

### FR-008 — Desarrollos en curso
1. FR-008 2. Botón «Desarrollos en curso»
3. Objetivo: abrir cualquier desarrollo en curso desde el teléfono (pedido del Señor).
4. Descripción: lista de desarrollos (BR-006) con nombre, estado y fecha; cada uno con los botones de BR-007.
5. Actor: el Señor. 6. Precondiciones: FR-001.
7. Flujo: 1) toca «Desarrollos en curso» 2) elige un proyecto 3) toca «Claude Code», «VS Code» o «Servidor» 4) la PC lo abre 5) con «Servidor», la página también se ve en el teléfono.
8. Alternativos: A1 servidor ya corriendo → solo abre la página (BR-008).
9. Excepciones: E1 VS Code no instalado → «VS Code no encontrado». E2 el servidor no responde en 30 s [Propuesta] → «El servidor no arrancó».
10. Reglas: BR-001, BR-006, BR-007, BR-008. 11. Validaciones: carpeta dentro de `P:\Desarrollos`.
12. Entrada: lista de proyectos (vault). 13. Salida: ventana abierta en la PC; página en el teléfono.
14. Dependencias: Claude Code, VS Code, Windows Terminal (confirmado por el Señor, 2026-12-07). 15. Permisos: dispositivo emparejado.
16. AC-018..AC-021. 17. [E5].
Estado: En análisis

### FR-009 — Panel 24/7
1. FR-009 2. Disponibilidad continua
3. Objetivo: que el panel no muera de noche (falla conocida de PhoneBox).
4. Descripción: Láquesis arranca sola con el teléfono, se reconecta, se recupera si el WebView se cae o crece en memoria, y mantiene la pantalla encendida.
5. Actor: sistema. 6. Precondiciones: teléfono enchufado.
7. Flujo: arranque → conexión → vigilancia continua.
8. Alternativos: A1 PC apagada → «Esperando a la PC».
9. Excepciones: E1 caída del renderizador → reinicio del panel en < 10 s [Propuesta].
10. Reglas: BR-009. 11. Validaciones: —. 12. Entrada: —. 13. Salida: —.
14. Dependencias: FR-001. 15. Permisos: —. 16. AC-022, AC-023. 17. [E5].
Estado: En análisis

### FR-010 — Panel de atajos (D-007)
1. FR-010 2. Panel
3. Objetivo: abrir con un toque las aplicaciones de trabajo de todos los días.
4. Descripción: sección aparte de la botonera multimedia con atajos generales (no ligados a un proyecto): VS Code, Claude Code, Terminal PowerShell, Obsidian, Ollama, Chrome. El Señor elige desde el teléfono cuáles se ven y en qué orden.
5. Actor: el Señor. 6. Precondiciones: FR-001.
7. Flujo: 1) abre «Panel» 2) toca un atajo 3) Cloto lo abre en la PC 4) Láquesis confirma.
8. Alternativos: A1 «Editar»: quita, vuelve a poner u ordena atajos; se guarda en la PC.
9. Excepciones: E1 programa no instalado → «No se pudo: el programa no existe».
10. Reglas: BR-001 (del teléfono solo ids; los programas se registran en la PC). 11. Validaciones: el panel guardado solo contiene ids de atajos registrados.
12. Entrada: id del atajo; orden de ids. 13. Salida: programa abierto; panel guardado.
14. Dependencias: catálogo de acciones (`acciones.json`), FR-007. 15. Permisos: dispositivo emparejado. 16. AC-024..AC-026.
Estado: Aprobado (D-007)
