# Reglas de negocio

Origen: el Señor = confirmado por él; Propuesta = de Ares, a confirmar en la compuerta E1.

### BR-001 — Solo acciones declaradas
- Enunciado: el teléfono solo puede pedir acciones por **ID**; Cloto ejecuta una acción solo si ese ID existe en el catálogo de acciones de la PC. ID desconocido → rechazo y registro. Nunca se recibe un comando, ruta ni argumento libre desde el teléfono.
- Origen: Propuesta de Ares, confirmada por el Señor (2026-12-07) (mejora sobre PhoneBox, R-01).

### BR-002 — Credencial por dispositivo
- Enunciado: toda petición a Cloto (también desde `127.0.0.1`) lleva la credencial del dispositivo emparejado; sin credencial válida → rechazo. Cada dispositivo tiene la suya y se revoca desde la PC sin afectar a los demás.
- Origen: Propuesta de Ares, confirmada por el Señor (2026-12-07) (R-01).

### BR-003 — Emparejamiento solo desde la PC
- Enunciado: un dispositivo nuevo se empareja solo si el Señor lo autoriza **en la PC** (confirmación en pantalla de la PC con un código que también muestra el teléfono, ambos iguales). Sin confirmación en 120 s → se cancela.
- Origen: Propuesta de Ares, confirmada por el Señor (2026-12-07). El plazo de 120 s es propuesta.

### BR-004 — Permiso sin respuesta del teléfono
- Enunciado: si el Señor no responde en el teléfono, la decisión **vuelve a la terminal** como hoy (Claude Code pregunta allí). El teléfono nunca aprueba por defecto.
- Origen: Propuesta de Ares, confirmada por el Señor (2026-12-07).

### BR-005 — Permiso de riesgo alto
- Enunciado: un permiso clasificado como riesgo alto requiere **dos toques** (Aprobar → Confirmar en ≤ 5 s). Riesgo alto = herramienta `Bash` cuyo comando contiene borrado, publicación o cambio de sistema, o escritura fuera de la carpeta del proyecto. Lista exacta de patrones: [PENDIENTE DE DEFINICIÓN en E4].
- Origen: Propuesta de Ares, confirmada por el Señor (2026-12-07).

### BR-006 — Qué es un «desarrollo en curso»
- Enunciado: carpeta de primer nivel de `P:\Desarrollos` con `resumen/RESUMEN.md` cuyo `Estado:` no contiene «en pausa» ni «archivado» ni «finalizado» (agregado en el 8b porque ProyectoHades usa esa palabra; confirmado por el Señor el 2026-12-08). Orden: fecha `Actualizado:` más reciente primero.
- Origen: Propuesta de Ares, confirmada por el Señor (2026-12-07) (se apoya en la convención `resumen-proyecto`).

### BR-007 — Abrir un desarrollo (opción «d» del Señor)
- Enunciado: cada desarrollo ofrece hasta tres acciones, cada una con su botón: **Claude Code** (terminal en la carpeta, Claude retoma por el `RESUMEN.md`), **VS Code** (abre la carpeta), **Servidor** (levanta el servidor y abre su página). El botón «Servidor» aparece solo si el Señor registró en la PC (`%LOCALAPPDATA%\LasMoiras\servidores.json`; desarrollos-v1 §3) el comando y el puerto de ese proyecto, confirmados en una ventana de la PC la primera vez; nunca se lee de un archivo del repositorio ni se adivina (cambio aprobado en E4, T-07, 2026-12-07).
- Origen: el Señor eligió «d» (2026-12-07); el reparto en tres botones y el archivo declarado son Propuesta.

### BR-008 — Un solo servidor por proyecto
- Enunciado: si el puerto declarado ya responde, «Servidor» no lanza otro: solo abre la página.
- Origen: Propuesta de Ares, confirmada por el Señor (2026-12-07).

### BR-009 — Panel siempre vivo
- Enunciado: si el panel no recibe datos de Cloto por 10 s → muestra «Sin conexión» y reintenta cada 2 s. Si la memoria del panel supera el umbral → se recarga solo, sin intervención. Umbral: [PENDIENTE: medir en el e22 en E2].
- Origen: Propuesta de Ares, confirmada por el Señor (2026-12-07) (R-03).
