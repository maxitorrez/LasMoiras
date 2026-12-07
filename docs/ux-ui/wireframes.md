# Wireframes y fichas de pantalla (baja fidelidad)

Lienzo del e22: 720×1600 px a 280 dpi ≈ **914×411 dp en horizontal** (orientación elegida por el Señor el 2026-12-07). **Los bocetos de abajo se dibujaron en vertical; la versión vigente es el prototipo navegable `laquesis/web/index.html`** (estados con `?estado=vacio|sin-conexion|emparejar|permiso|permiso-alto`). Las fichas de estados siguen valiendo. Toques ≥ 48 dp (por encima del mínimo de 24). Los números de los bocetos son ilustrativos, no salen de reglas de negocio.

## SCR-001 — Emparejar
```
│        LAS MOIRAS              │
│  Conectá el teléfono por USB   │
│      [   EMPAREJAR   ]         │
│  Código:  482 913              │
│  Confirmalo en la PC (1:47)    │
```
Estados: sin cable/adb → «No encuentro la PC: revisá el cable y la depuración USB»; rechazado o vencido → «Emparejamiento cancelado» + «Reintentar»; éxito → Inicio. Historias: US-001.

## SCR-002 — Inicio
```
┌───────────────────────────────┐
│ LAS MOIRAS        15:42  ● PC │  cabecera fija
├───────────────────────────────┤
│ ▶ 2 trabajando · 1 te espera  │  toca → Claude
├───────────────┬───────────────┤
│ CPU           │ RAM           │
│  34 %         │  61 %         │  cifras grandes
│ ▓▓▓░░░░░░     │ ▓▓▓▓▓▓░░░     │
├───────────────┼───────────────┤
│ GPU  12 %     │ RED ↓2.1 ↑0.3 │
├───────────────┴───────────────┤
│ DISCOS  C 80% · P 41% · E 12% │
├───────────────────────────────┤
│ [⏯] [⏭] [🔉] [🔊] [🎤̸] [🌐]  │  botonera (catálogo)
├───────────────────────────────┤
│  Inicio  │ Claude• │Desarrollos│  pestañas
└───────────────────────────────┘
```
- Persona y tarea: P1, mirar de reojo y actuar rápido. Historias: US-002, US-003, US-007.
- Entrada: arranque, pestaña. Salida: Claude, Desarrollos, SCR-005.
- Permisos: solo con credencial; sin ella → SCR-001.
| Estado | Qué ve | Acción |
|---|---|---|
| Inicial | Tarjetas con «–» | — |
| Carga | Tarjetas con «–» y la cabecera «conectando…» (≤ 3 s) | — |
| Vacío | Sin sesiones: «Claude en reposo»; sin botones: «Sin acciones: agregalas en la PC» | — |
| Éxito | Cifras vivas cada 2 s | Tocar botón |
| Error | Botón: «No se pudo» 2 s + motivo corto | Reintentar tocando |
| Validación | No aplica: no hay formularios | — |
| Informativo | GPU no legible: «GPU no disponible» | — |
| Confirmación | Acción de riesgo alto: el botón pide un 2.º toque en 5 s | Confirmar |
| Irreversible | No hay acciones irreversibles en el MVP | — |
| Sin permiso | Credencial revocada → SCR-001 «Este teléfono ya no está autorizado» | Emparejar |
| Sin conexión | Franja «Sin conexión con la PC · reintentando», datos atenuados con «último dato 15:40» | Automático |

## SCR-003 — Claude (sesiones)
```
│ LasMoiras        ● te espera   │
│   permiso: Bash · hace 12 s    │  (tocar → SCR-005)
│ Hefesto          ◐ trabajando  │
│   3 subagentes · 4 min         │
│ Margen360        ○ terminó     │
│   hace 25 min                  │
```
Estados: vacío «No hay sesiones de Claude Code abiertas»; sesión sin eventos > [N min, a medir] → «inactiva»; sin conexión → igual que SCR-002. Resto: como SCR-002 (sin formularios ni irreversibles). Historias: US-003.

## SCR-004 — Detalle de sesión (subagentes)
```
│ ← Hefesto · trabajando · 4 min │
│ Explore   corriendo   1:12     │
│   «Buscar dónde se arma el...» │
│ general   terminó     0:48  ▾  │
│   «Encontré 3 archivos: ...»   │  ver más
│ Plan      falló       0:05     │
```
Estados: vacío «Esta sesión no lanzó subagentes»; resumen largo → recortado + «ver más»; subagente sin inicio informado → aparece al terminar. Historias: US-004.

## SCR-005 — Permiso (Átropos), capa superior
```
┌───────────────────────────────┐
│ CLAUDE PIDE PERMISO   1 de 2  │
│ LasMoiras · Bash              │
│ ┌───────────────────────────┐ │
│ │ git push origin main      │ │  comando completo, monoespaciado,
│ └───────────────────────────┘ │  desplazable si es largo
│ ⚠ RIESGO ALTO: publica cambios│  (solo si alto; texto, no solo color)
│                               │
│ [  DENEGAR  ]  [  APROBAR  ]  │  ≥ 64 dp de alto, separados
│ Si no respondés, decide la    │
│ terminal (1:54)               │
└───────────────────────────────┘
```
| Estado | Qué ve | Acción |
|---|---|---|
| Inicial | Tarjeta + sonido + vibración + pantalla encendida | Aprobar / Denegar |
| Carga | Tras tocar: botón con «Enviando…» (≤ 1 s) | — |
| Vacío | No aplica (la capa solo existe con un permiso) | — |
| Éxito | «Aprobado» / «Denegado» 1 s y se cierra | — |
| Error | «No llegó a la PC: respondé en la terminal» | Cerrar |
| Validación | No aplica | — |
| Informativo | «Ya respondido en la PC»; «Decidí en la terminal» al vencer 120 s | Cerrar (o se cierra sola en 3 s) |
| Confirmación | Riesgo alto: «Aprobar» pasa a «Confirmar (5 s)» | Confirmar |
| Irreversible | Riesgo alto describe la consecuencia en texto («borra archivos», «publica cambios») | — |
| Sin permiso | No aplica (sin credencial no llegan permisos) | — |
| Sin conexión | La tarjeta se cierra con «Se cortó la conexión: respondé en la terminal» | — |
Historias: US-005, US-006. El botón «Aprobar» queda a la derecha y separado de «Denegar» para evitar toques por error; nunca hay un botón de «aprobar siempre» en el MVP.

## SCR-006 — Desarrollos
```
│ LasMoiras     E3 · hoy        ▾│
│  [Claude Code] [VS Code]       │
│ Hefesto       G4 · 30 nov     ▸│
│ ProyectoHades fase 7 · 18 nov ▸│
```
Estados: vacío «No hay desarrollos en curso en P:\Desarrollos»; acción en curso «Abriendo en la PC…»; error «VS Code no encontrado» / «El servidor no arrancó (30 s)»; éxito «Listo»; sin «Servidor» si el proyecto no lo declara. Historias: US-008.

## SCR-007 — Página de un servidor
Página del proyecto a pantalla completa con barra «← Volver · localhost:5320». Error: «El servidor no responde» + «Reintentar». Historias: US-008.

## VEN-001 — Ventana de confirmación en la PC (Windows)
Título «Las Moiras — emparejar dispositivo». Texto: «"moto e22" quiere controlar esta PC. Código: 482 913. ¿Coincide con el del teléfono?». Botones «Rechazar» (predeterminado) y «Permitir». Se cierra sola a los 120 s como rechazo.

## Responsive
- 411 dp vertical (e22): una columna para listas; tarjetas de 2 columnas en Inicio.
- 914 dp horizontal: Inicio en 4 columnas; Claude con lista y detalle lado a lado.
- 1366 px (notebook de Hefesto, punto B): Inicio y Claude lado a lado; sin toques, legible a 1 m.
