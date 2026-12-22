# Criterios de aceptación

**AC-001 (US-001)** Given el e22 sin emparejar y conectado por USB, When el Señor confirma en la PC el código que coincide con el del teléfono, Then el teléfono muestra el tablero y la PC lista «moto e22» como dispositivo emparejado.
**AC-002 (US-001)** Given un emparejamiento iniciado, When pasan 120 s sin confirmar en la PC, Then el teléfono muestra «Emparejamiento cancelado» y no recibe credencial.
**AC-003 (US-001)** Given un programa local sin credencial, When llama a cualquier ruta de Cloto en `127.0.0.1`, Then recibe rechazo y no obtiene datos ni ejecuta nada.
**AC-004 (US-001)** Given el e22 emparejado, When el Señor lo revoca en la PC, Then la siguiente petición del e22 es rechazada y el teléfono pide emparejar de nuevo.
**AC-005 (US-002)** Given el e22 conectado, When la CPU de la PC está en carga, Then el valor de CPU del teléfono difiere ≤ 10 puntos del Administrador de tareas medido en el mismo momento, con atraso ≤ 3 s.
**AC-006 (US-002)** Given el e22 conectado, When se detiene Cloto, Then en ≤ 10 s el teléfono muestra «Sin conexión», y al volver Cloto se reconecta solo.
**AC-007 (US-003)** Given dos sesiones de Claude Code en dos proyectos, When una trabaja y la otra espera al Señor, Then el teléfono muestra ambas con su carpeta y el estado correcto.
**AC-008 (US-004)** Given una sesión que lanza 2 subagentes, When corren, Then el teléfono muestra 2 filas bajo esa sesión con tipo, tarea y «corriendo».
**AC-009 (US-004)** Given un subagente que termina, When devuelve su resultado, Then su fila pasa a «terminado» con la duración y el resumen.
**AC-010 (US-005)** Given la pantalla del teléfono atenuada, When Claude pide permiso para un comando `Bash`, Then en ≤ 2 s el teléfono suena, enciende la pantalla y muestra la tarjeta.
**AC-011 (US-005)** Given el teléfono desconectado, When Claude pide permiso, Then la terminal pregunta como siempre (sin espera extra mayor a [PENDIENTE] s).
**AC-012 (US-006)** Given una tarjeta de permiso de riesgo normal, When el Señor toca «Aprobar», Then Claude Code continúa con esa acción y la tarjeta se cierra.
**AC-013 (US-006)** Given una tarjeta de permiso, When el Señor toca «Denegar», Then Claude Code no ejecuta la acción y lo informa en la sesión.
**AC-014 (US-006)** Given un permiso de riesgo alto, When el Señor toca «Aprobar» una sola vez, Then no se aprueba hasta tocar «Confirmar» dentro de 5 s; pasado ese plazo vuelve al estado inicial.
**AC-015 (US-006)** Given una tarjeta abierta, When el Señor responde en la terminal, Then la tarjeta del teléfono se cierra con «Ya respondido».
**AC-016 (US-007)** Given el botón «Silenciar micrófono», When el Señor lo toca, Then el micrófono predeterminado de Windows queda silenciado y el botón lo indica.
**AC-017 (US-007)** Given una petición con un ID de acción inexistente, When llega a Cloto, Then se rechaza, se registra y no se ejecuta nada.
**AC-018 (US-008)** Given 3 proyectos con resumen y uno con «en pausa», When el Señor abre «Desarrollos en curso», Then ve los 2 activos ordenados por fecha `Actualizado:`.
**AC-019 (US-008)** Given un desarrollo elegido, When toca «Claude Code», Then en la PC se abre una terminal en esa carpeta con Claude Code iniciado.
**AC-020 (US-008)** Given un proyecto sin servidor declarado, When el Señor lo abre, Then no ve el botón «Servidor».
**AC-021 (US-008)** Given PanelAres ya corriendo en 5320, When toca «Servidor», Then no se lanza otro proceso y la página se ve en el teléfono.
**AC-022 (US-009)** Given el panel conectado, When pasan 6 h sin tocarlo, Then sigue mostrando datos actuales sin intervención: cobertura de muestras ≥ 98 %, 0 reinicios de Cloto, salud y Láquesis al frente siempre en 1, memoria de la app, del renderizador y de Cloto sin tendencia a subir (pendiente ≤ 1 MB/h) y CPU de Cloto p95 < 2 %. (Cambiado de 24 h a 8 h y luego a 6 h por el Señor el 2026-12-14; evidencia previa: 31,6 h limpias en tres corridas, ver `docs/gates.md`. Lo evalúa `pc/medir.mjs` → `evaluarAc022`. **Dispensado por el Señor el 2026-12-22, sin aprobarse por medición:** el teléfono solo se conecta con la PC prendida; ver `docs/gates.md`.)
**AC-023 (US-009)** Given el panel, When el proceso del renderizador se mata a mano (`adb shell`), Then el panel vuelve a mostrar datos en ≤ 10 s.
**AC-024 (US-010)** Given el Panel con los 6 atajos, When el Señor toca «Obsidian», Then Obsidian se abre en la PC.
**AC-025 (US-010)** Given el Panel en modo edición, When el Señor quita «Ollama» y pone «Chrome» primero, Then tras reiniciar Cloto y la app el Panel sigue igual.
**AC-026 (US-010)** Given un pedido de guardar el panel con un id no registrado o con una ruta, When llega a Cloto, Then se rechaza entero y el panel no cambia.

**AC-027 (US-010)** Given un atajo cuyo programa (o su `logo`) trae icono, When se abre la pestaña Panel, Then el atajo muestra el logo a color del programa en lugar del nombre (el nombre queda como `aria-label`); sin icono, se ve icono + nombre. El teléfono nunca manda una ruta para pedir logos (panel-v1 §5).

_AC-031..037 (widgets de las tandas 10b..10d) siguen en `docs/architecture/widgets-v1.md` y se pasan aquí al construir cada tanda._

**AC-028 (FR-013, W3)** Given una carga de CPU de 30 s en la PC, When se mira Inicio, Then la línea de CPU acompaña al Administrador de tareas (diferencia ≤ 10 puntos); el historial cubre 10 min (300 muestras a 2 s) y sin dato no se dibuja nada.

**AC-029 (FR-015, W5)** Given la PC sin internet, When pasan 2 min, Then el encabezado dice «sin datos del clima» (o marca «viejo» el último dato pasados 30 min) y el resto de Inicio sigue igual.

**AC-031 (FR-011, W1)** Given una sesión de Claude Code que ya recibió una respuesta, When el Señor abre la pestaña Claude, Then ve el porcentaje usado de las cuotas de 5 horas y de 7 días con lo que falta para renovarse, iguales a los de la línea de estado de la terminal; sin datos (o vencidos), el widget no aparece.

**AC-032 (FR-012, W2)** Given una sesión de Claude Code en el telar, When el Señor toca su hilo, Then el detalle muestra el modelo, el contexto y los tokens de la última respuesta de esa sesión; ningún texto de la conversación sale de la PC (T-24).

**AC-030 (FR-019, W9)** Given un temporizador en marcha y la pantalla atenuada, When llega a cero, Then el teléfono vibra, suena y enciende la pantalla (lo dispara el nativo, no el WebView).

**AC-038 (D-010, T-26)** Given un atajo `programa` o `url` nuevo, o con el programa, los argumentos, la url o el logo cambiados en `acciones.json`, When el Señor lo toca en el teléfono, Then Cloto no ejecuta nada, responde «confirmar-en-pc» y abre en la PC la ventana VEN-003 con el comando completo; solo después de «Permitir» y un toque nuevo se ejecuta (integridad-v1 §4).

**AC-039 (D-010, T-26)** Given un `servidores-confirmados.json` con una huella SHA-256 sin clave calculada a mano, When se consulta Desarrollos, Then el servidor sigue «sin-confirmar» (integridad-v1 §3).

**AC-040 (D-010, B-1)** Given un servidor listo con su túnel `adb reverse`, When el servidor se apaga, Then la siguiente consulta de Desarrollos lo muestra «apagado» y quita su túnel (integridad-v1 §5).
