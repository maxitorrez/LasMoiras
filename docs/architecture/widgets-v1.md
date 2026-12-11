# Widgets v1 — diez widgets inspirados en PhoneBox (FR-011..020, paso 10)

Fecha: 2026-12-09 · Decisión: D-009 · Estado: **aprobado por el Señor (2026-12-09)**; la tanda 10a empieza después de cerrar M-1
Base: catálogo de PhoneBox (README, 2026-12-09). Se toma la idea, no el código (D-001).

## 1. Reglas comunes

- **El teléfono no sale a la red.** Todo dato lo junta Cloto y Láquesis lo lee por `GET` firmado (protocolo v1). CSP `connect-src 'none'` se mantiene; `ReglasPuente` admite solo las rutas exactas de esta tabla.
- **Solo lectura**, salvo W4 (cerrar proceso, riesgo alto) y W9 (temporizador, vive solo en el teléfono).
- **Sin dato, el widget lo dice** («sin datos», «sin conexión a GitHub») y nunca inventa un valor ni muestra el último como si fuera actual: cada respuesta lleva `ts` y el widget marca «viejo» si pasa el doble de su intervalo.
- **Estética del telar:** sin librerías de gráficos; SVG propio; oro solo para lo vivo, índigo solo para «te espera», granada para fallas (DESIGN.md).
- **Costo en la PC:** cada fuente tiene su intervalo y un tope; ninguna corre si no hay un teléfono conectado en los últimos 60 s.

## 2. Los diez widgets

| # | FR | Widget | Dónde | Fuente (Cloto) | Intervalo | Ruta |
|---|---|---|---|---|---|---|
| W1 | FR-011 | Cuotas de Claude | Claude | Datos de uso que Claude Code entrega a su línea de estado (a verificar con un fixture real; si la versión instalada no los da, el widget se oculta: R-07) | al llegar | `GET /api/v1/claude/cuotas` |
| W2 | FR-012 | Detalle de sesión | Claude (al tocar un hilo) | `transcript_path` de los hooks, validado dentro de `%USERPROFILE%\.claude\projects\`; se leen solo modelo y tokens del último mensaje (lectura acotada del final del archivo) | al tocar | `GET /api/v1/sesiones/{id}/detalle` |
| W3 | FR-013 | Gráficos del sistema | Inicio | El muestreo actual de FR-002, guardado en un anillo de 300 muestras (10 min a 2 s) | 2 s | `GET /api/v1/estado/historial` |
| W4 | FR-014 | Procesos | Tablero | Los 5 que más CPU y RAM usan (el muestreador PowerShell ya abierto); **cerrar** = acción de riesgo alto con doble toque, nunca procesos del sistema ni de Cloto/HADES/PanelAres | 5 s | `GET /api/v1/procesos`, `POST /api/v1/procesos/{pid}/cerrar` |
| W5 | FR-015 | Reloj y clima | Inicio | Reloj del teléfono; clima de open-meteo (HTTPS, sin clave) con coordenadas fijas en `%LOCALAPPDATA%\LasMoiras\widgets.json` | 15 min | `GET /api/v1/clima` |
| W6 | FR-016 | Now Playing | Inicio, sobre la botonera | Sesión multimedia de Windows (`GlobalSystemMediaTransportControlsSessionManager`) por el ayudante PowerShell ya abierto: título, artista, app, avance, tapa ≤ 256 KiB | 2 s | `GET /api/v1/multimedia` |
| W7 | FR-017 | Estado de sitios | Tablero | Puertos de `servidores.json` + URLs fijas en `widgets.json` (p. ej. el Portfolio publicado); solo `HEAD`/`GET` con plazo de 5 s, sin seguir redirecciones a otro host | 1 min | `GET /api/v1/sitios` |
| W8 | FR-018 | GitHub y CI | Tablero | `gh` de la PC (la credencial queda en la PC): último commit y estado del último CI de los proyectos en curso con remoto | 5 min | `GET /api/v1/github` |
| W9 | FR-019 | Pomodoro / temporizador | Tablero | Solo en el teléfono; al terminar, aviso nativo (vibración + notificación, `AvisoNativo.kt`) | — | — |
| W10 | FR-020 | Pendientes | Tablero | Sección «Pendientes» de cada `resumen/RESUMEN.md` en curso (el mismo lector de FR-008), solo casillas sin marcar | 1 min | `GET /api/v1/pendientes` |

**Pestaña nueva «Tablero»:** grilla fija de W4, W7, W8, W9 y W10, pensada para 914×411 dp (e22) y 1032×416 dp (g24). Inicio suma W3, W5 y W6 sin quitar métricas ni botonera.

## 3. Tandas (paso 10)

| Tanda | Widgets | Por qué juntos |
|---|---|---|
| 10a | W3, W5, W9 | Usan datos que ya existen o nada de la PC; casi sin superficie nueva (solo la salida a open-meteo) |
| 10b | W1, W2 | Claude Code: leer transcripts y datos de uso; necesitan fixtures reales |
| 10c | W6, W4 | Ayudante PowerShell; W4 trae la única acción nueva de riesgo alto |
| 10d | W7, W8, W10 | Salidas de red y `gh`; lectura del vault |

## 4. Seguridad (adenda a E4, se completa al aprobar)

- **T-23 (nueva) Salida a internet de Cloto** (W5, W7, W8): solo hosts de una lista fija en código o en `widgets.json` con ACL del usuario; sin redirecciones cruzadas; respuesta ≤ 256 KiB; nada del teléfono llega a una URL.
- **T-24 (nueva) Lectura de transcripts** (W2): ruta del hook normalizada y confinada a `.claude\projects`; solo campos `model` y `usage`; nunca se manda texto de la conversación al teléfono.
- **T-25 (nueva) Cerrar procesos** (W4): lista de exclusión (PID 0/4, servicios, `csrss`, `winlogon`, Cloto, su vigilante, HADES, PanelAres), doble toque + token de 5 s (como Átropos), registro en `registro.jsonl`; sube el riesgo de M-1: no se construye antes de cerrar M-1.
- W6: la tapa del disco se reencoda a PNG en Cloto; nunca se pasa una URL ni una ruta al teléfono.

## 5. Criterios de aceptación (se pasan a `docs/testing/` al aprobar)

- AC-028 W3: el gráfico de CPU de la PC acompaña al Administrador de tareas en una carga de 30 s (diferencia ≤ 10 puntos).
- AC-029 W5: sin internet en la PC, el widget dice «sin datos del clima» y el resto de Inicio sigue igual.
- AC-030 W9: el temporizador termina con la pantalla atenuada y el teléfono vibra y la enciende.
- AC-031 W1: con la versión instalada de Claude Code, las cuotas del widget coinciden con `/usage`; si no hay datos, el widget no aparece.
- AC-032 W2: tocar un hilo muestra modelo y tokens de esa sesión; ningún texto de la conversación sale de la PC (verificado en el tráfico de Cloto).
- AC-033 W6: con Spotify o YouTube en Chrome sonando, título y avance coinciden en ≤ 3 s.
- AC-034 W4: cerrar un proceso de prueba pide doble toque; Cloto, HADES y procesos del sistema no muestran el botón.
- AC-035 W7: apagar un servidor de Desarrollos lo pasa a «caído» en ≤ 1 min.
- AC-036 W8: un push con CI fallido aparece en granada en ≤ 5 min.
- AC-037 W10: marcar una casilla en un RESUMEN la saca del widget en ≤ 1 min.

## 5b. Precisiones de construcción de W4 (10c, 2026-12-10)

- **Fuente:** un segundo ayudante por líneas (`cloto/src/widgets/procesos.ps1`, mismo `crearAyudante`), no el muestreador: se lanza recién con el primer pedido (sin teléfono no corre) y una consulta lenta no demora las teclas de la botonera. Órdenes fijas: `procesos`, `info <pid>`, `cerrar <pid> <inicio>`.
- **Datos:** `Win32_PerfFormattedData_PerfProc_Process` (CPU ÷ procesadores lógicos, memoria privada) + `Win32_Process` (sesión, línea de comandos, inicio). La línea de comandos y la ruta **nunca salen de la PC**: solo deciden la exclusión. Al teléfono: `pid`, `nombre`, `cpu` %, `ramMb`, `cerrable`; dos listas de 5 (`cpu`, `ram`) y `ts`.
- **Exclusión (T-25), más estricta que la lista del contrato:** PID 0/4, el propio Cloto; **todo proceso de la sesión 0** (servicios y sistema); por nombre `csrss`, `winlogon`, `wininit`, `smss`, `lsass`, `services`, `svchost`, `dwm`, `fontdrvhost`, `sihost`, `explorer`, `Registry`, `Memory Compression`; por línea de comandos o ruta dentro de `\Desarrollos\LasMoiras\`, `\Desarrollos\ProyectoHades\`, `\Desarrollos\PanelAres\` o `\ares-desktop\` (Cloto, vigilante, muestreador, ayudantes, HADES con sus procesos de escucha, PanelAres). Sin línea de comandos legible (otro usuario o elevado) → no cerrable. Los excluidos se muestran sin botón.
- **Cerrar:** el teléfono manda solo el pid. 1.er toque: Cloto lee el proceso en ese momento (`info`), rechaza si está protegido (403) o no existe (404) y entrega un token de 5 s atado a dispositivo + pid + **instante de inicio**. 2.º toque con el token: el ayudante cierra solo si el pid sigue teniendo ese mismo inicio (un pid reutilizado no se cierra) con `Stop-Process -Force` (equivale a «Finalizar tarea» forzado: lo no guardado se pierde; la protección es el doble toque). Todo queda en `registro.jsonl` con el nombre del proceso. Rutas con efecto: aplica T-22.

- **«Ver todos» (decisión del Señor, 2026-12-10, tras la primera prueba: el Bloc de notas y Cloto no entraban en el top 5):** botón en la tarjeta que abre una hoja con todos los procesos de las sesiones de usuario (la sesión 0 no se lista), agrupados por nombre y ordenados por RAM, con desplazamiento; un grupo de varios procesos se despliega y cada proceso se cierra por separado con el mismo doble toque. Se pide solo al abrir la hoja, con «Actualizar» y tras cerrar uno (orden `todos`, ruta `GET /api/v1/procesos/todos`, tope de 500 procesos); nunca en el sondeo.
- **Headroom protegido (decisión del Señor, 2026-12-10):** el proxy de Claude Code y el MCP de Headroom (`\headroom-ai\`, `headroom.exe`) se muestran como «sistema».
- **Cambios por la revisión de seguridad T-27 (2026-12-10; reemplazan lo anterior donde choquen):**
  - **Protección por familia y por puerto (R10-1, R10-4):** el ayudante saca una foto de todos los procesos y agrega a cada uno `familia` (padre e hijos directos; un pid de padre reutilizado, más nuevo que el hijo, no cuenta) y `escucha` (dueño de 5190, 5320, 5330 u 8787). Es del ecosistema quien escucha en esos puertos, el pid de Cloto o quien tiene una marca de ruta (barras repetidas colapsadas). Un proceso con padre o hijo del ecosistema tampoco se cierra (así su `conhost` o el `cmd` que lo lanzó); los de sistema no contagian (lo abierto desde el Inicio, hijo de `explorer`, sigue cerrable).
  - **Más nombres protegidos (R10-7, decisión del Señor):** `conhost`, `OpenConsole`, `WindowsTerminal`, `claude`, `StartMenuExperienceHost`, `ShellExperienceHost`, `SearchHost`, `RuntimeBroker`, `taskhostw`. `adb` queda cerrable.
  - **Primer toque atado a la lista (R10-3):** cada proceso de las listas trae `ref` (22 caracteres, HMAC de pid + inicio con una clave nueva en cada arranque de Cloto; el inicio no sale). El 1.er toque manda `{ref}` (`{}` → 400); si el pid ya es otro proceso → 409 `cambio` sin token. El «¿Seguro?» solo aparece si el nombre que resolvió la PC coincide con el de la lista. `ReglasPuente` admite `{ref}` (22 base64url) o `{confirmacion}` para esta ruta.
  - **Cierre por el mismo handle (R10-6):** el ayudante abre el proceso, comprueba el inicio y lo cierra con `Kill()` sobre ese handle (mientras está abierto Windows no reutiliza el pid).
  - **«Ver todos» guardado 2 s (R10-8).** Cada orden tarda ~1 s (foto + puertos); el teléfono espera 5 s.

## 5c. Precisiones de construcción de la tanda 10d (2026-12-10)

- **W7 sitios** (`cloto/src/widgets/sitios.js`): los servidores de `servidores.json` se sondean por puerto en 127.0.0.1 (el mismo `puertoAbierto` de Desarrollos); los sitios publicados salen de `widgets.json` → `sitios: [{nombre, url}]`; si la clave falta, el valor por omisión es el elegido por el Señor: **Portfolio publicado, `https://maxitorrez.github.io/`** (Afinados no). Solo `https:`, sin usuario/clave, sin IP ni `localhost` como host (no se usa para sondear la red local). `HEAD` (y `GET` si contesta 405) con plazo de 5 s y **sin seguir redirecciones** (`redirect: 'manual'`): respuesta < 400 = arriba; ≥ 400, error o plazo = caído. Cada minuto, solo con teléfono activo. Al teléfono: nombre, tipo (local/web), puerto o host, estado, código y ms; nunca la URL completa.
- **W8 GitHub y CI** (`cloto/src/widgets/github.js`): solo los desarrollos en curso (el mismo lector de FR-008) cuyo `origin` sea `github.com/<dueño>/<repo>` (Afinados no, decisión del Señor). Último commit **local** (`git log -1`: hash corto, asunto ≤ 80, fecha), commits sin subir (`git rev-list --count @{u}..HEAD`) y último CI por `gh run list -R <dueño>/<repo> -L 1` (la credencial de `gh` queda en la PC). Todo con `execFile` sin shell, plazo 15 s, comandos de solo lectura. Cada 5 min, solo con teléfono activo. Estados de CI: ok / falló (granada) / en curso / sin CI.
- **W10 pendientes** (`cloto/src/widgets/pendientes.js`): de cada RESUMEN en curso (64 KiB como FR-008), la sección cuyo título es «Pendientes» (con o sin número), solo `- [ ]`; texto sin Markdown ni caracteres de control, ≤ 140; hasta 10 por proyecto y 60 en total; proyectos sin pendientes no se listan. Cada minuto, solo con teléfono activo.
- **Intervalos ajustados en la prueba (2026-12-10):** sitios y pendientes cada **30 s** (no 1 min) y el teléfono pide la página 2 cada 10 s: con el intervalo de 1 min más el sondeo del teléfono, AC-035 y AC-037 (≤ 1 min) podían tardar ~100 s. Los sondeos locales y un `HEAD` a GitHub Pages cada 30 s son livianos.
- **Pendientes es de solo lectura:** la casilla se marca en el RESUMEN, en la PC.
- **Revisión T-27 (2026-12-10):** W7 rechaza punto final y sufijos locales (`.local`, `.lan`, `.internal`, `.corp`, `.home`, `.home.arpa`, `.intranet`, `.private`) y no pide nada si el nombre resuelve a una dirección local o privada (R10-5). W8 corre todo git con la configuración fijada por `-c` (`log.showSignature=false`, `core.fsmonitor=false`, `core.hooksPath=NUL`, `gpg.program=false`, `core.sshCommand=false`, `protocol.allow=never`), `--no-show-signature` en el log y `GIT_CONFIG_NOSYSTEM=1` (R10-2: un `.git/config` manipulado hacía ejecutar un programa).
- **Tablero en dos páginas** con desplazamiento horizontal y marcas de página: 1) Procesos + Temporizador; 2) Sitios, GitHub y Pendientes. No caben cinco tarjetas legibles en 914×411.

## 6. Abierto

- W1 depende de que Claude Code entregue datos de uso localmente; se verifica con un fixture real al empezar 10b.
- Coordenadas del clima: Ciudad Autónoma de Buenos Aires (elegida por el Señor, 2026-12-09) → latitud −34,6037, longitud −58,3816, zona `America/Argentina/Buenos_Aires`; van en `widgets.json`.
