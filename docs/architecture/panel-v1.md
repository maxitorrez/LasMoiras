# Panel v1 — atajos de trabajo (FR-010, paso 8a)

Fecha: 2026-12-08 · Decisión: D-007 · Reglas: BR-001 · Amenazas: T-06, T-22 · Pruebas: AC-024..026
Se apoya en `acciones-v1.md`: los atajos son acciones del mismo catálogo y se ejecutan por la misma ruta.

## 1. Catálogo

- Campo nuevo opcional en cada acción: `grupo`: `botonera` (por omisión) | `panel`.
- `programa` admite además los alias de aplicación de Windows que viven directamente en `%LOCALAPPDATA%\Microsoft\WindowsApps\` (por ejemplo `wt.exe`): Node no los ve como archivo (`lstat` = enlace), Windows sí los ejecuta. Fuera de esa carpeta, la regla de §1 de acciones-v1 no cambia (`.exe` que existe).
- Atajos iniciales (D-007), solo los que existen en la PC al crearlos:

| id | etiqueta | icono | programa | argumentos |
|---|---|---|---|---|
| `vscode` | VS Code | `i-code` | `%LOCALAPPDATA%\Programs\Microsoft VS Code\Code.exe` | — |
| `claude` | Claude Code | `i-claude` | `wt.exe` (alias) | `-d`, `P:\Desarrollos`, `%USERPROFILE%\.local\bin\claude.exe` |
| `powershell` | PowerShell | `i-terminal` | `wt.exe` (alias) | `-d`, `P:\Desarrollos`, `%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe` |
| `obsidian` | Obsidian | `i-nota` | `%LOCALAPPDATA%\Programs\Obsidian\Obsidian.exe` | — |
| `ollama` | Ollama | `i-modelo` | `%LOCALAPPDATA%\Programs\Ollama\ollama app.exe` | — |
| `chrome` | Chrome | `i-web` | `%ProgramFiles%\Google\Chrome\Application\chrome.exe` | — |

- Un `acciones.json` ya creado sin ningún atajo de `panel` recibe estos atajos una sola vez (migración); después, lo que el Señor edite en la PC manda.

## 2. Qué atajos se ven (`%LOCALAPPDATA%\LasMoiras\panel.json`)

- Forma: `{ "version": 1, "visibles": [ id, … ] }`, ids en el orden en que se muestran.
- Sin archivo: se ven todos los atajos de `panel` en el orden del catálogo.
- Al leer, se descartan en silencio los ids que ya no son atajos de `panel` del catálogo (el Señor pudo borrarlos en la PC).
- Se escribe con reemplazo atómico y la misma ACL que `acciones.json`.

## 3. API del teléfono (firmada)

- `GET /api/v1/estado`: cada acción suma `grupo`; además `panel: [ids visibles en orden]`.
- `POST /api/v1/panel`, cuerpo exactamente `{ "visibles": [ids] }`:

| Caso | Respuesta |
|---|---|
| todos los ids son atajos de `panel` del catálogo, sin repetir, ≤ 40 (lista vacía vale: panel vacío) | `200 {"resultado":"guardado","visibles":[…]}` |
| un id inexistente, de la botonera, repetido, que no es texto, una ruta, campos extra o JSON inválido | `400 {"error":"panel-invalido"}`; el panel no cambia (AC-026) |

- Es una ruta con efecto: rige T-22 (`ts` anterior al arranque → 401).
- Registro: `tipo: "panel"`, `detalle: "<n> visibles"`, `resultado: guardado | rechazado`.

## 4. Láquesis

- Pestaña nueva «Panel» con la grilla de atajos visibles; un toque ejecuta igual que la botonera (`POST /api/v1/acciones/{id}`).
- La botonera de Inicio muestra solo el grupo `botonera`.
- «Editar»: lista de todos los atajos del catálogo con interruptor Ver/Oculto y botones Subir/Bajar; «Guardar» manda `POST /api/v1/panel`; «Cancelar» descarta. Sin arrastrar (accesible y sin gestos finos).
- `ReglasPuente` admite `POST /api/v1/panel` solo con `{visibles: [ids con el formato de acción, ≤ 40]}`.

## 5. Logos a color (8a+, pedido del Señor 2026-12-08)

- Cada atajo `programa` muestra el icono a color de su programa, extraído en la PC. El teléfono nunca manda una ruta: pide los logos del catálogo.
- Fuente del logo: campo opcional `logo` en la acción (ruta absoluta a `.exe`, `.ico` o `.png`; mismas reglas que `programa`: sin UNC ni `..`, archivo existente). Sin `logo`: el `programa`; si el `programa` es un alias de WindowsApps (p. ej. `wt.exe`, que lanza otro programa), el último argumento terminado en `.exe` que exista (así Claude Code y PowerShell no muestran los dos el logo de la terminal).
- Extracción en Node, solo lectura (no ejecuta nada ni usa PowerShell):
  - `.exe`: recursos PE → primer `RT_GROUP_ICON` → la entrada más chica de ≥ 96 px (si no hay, la más grande) que sea PNG o mapa de bits de 32 bits; el mapa de bits se convierte a PNG.
  - `.ico`: igual sobre el directorio del archivo. `.png`: firma, cabecera y ≤ 512 px.
  - Topes: sección de recursos ≤ 32 MiB; logo ≤ 256 KiB. Cualquier dato malformado → sin logo (nunca tira error).
  - Caché en memoria por ruta + fecha + tamaño del archivo.
- API firmada: `GET /api/v1/logos` → `200 {"logos": {"<id>": "data:image/png;base64,…"}}`, solo acciones `programa` del catálogo que tengan logo.
- Láquesis: pide los logos al conectar y cada vez que cambia el catálogo. Atajo con logo: solo el logo (el nombre queda como `aria-label`; si pide confirmación se ve «Tocá de nuevo»). Sin logo: icono + nombre, como antes. La lista de «Editar» muestra logo y nombre. Solo `data:image/png` (nunca SVG); la CSP ya admite `img-src data:`.
