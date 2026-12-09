# Decisiones y supuestos

## D-001 — Proyecto propio, no fork de PhoneBox (2026-12-07)
- **Decisión:** construir de cero; PhoneBox solo como referencia de funciones.
- **Alternativas:** instalar PhoneBox (`irm … | iex`); hacer fork del código MIT.
- **Motivo:** sus binarios no están firmados ni certificados; el instalador ejecuta lo que haya en `main`; el Señor quiere controlar todo el código. Un fork arrastra 1.000+ commits y 155 widgets que no se usarían.
- **Aprobó:** el Señor.

## D-002 — Opción A con B en mente (2026-12-07)
- **Decisión:** producto independiente; la arquitectura debe admitir más de una pantalla cliente (moto e22 primero, notebook de Hefesto después).
- **Aprobó:** el Señor.

## D-003 — Nombres de las piezas (2026-12-07)
- **Decisión:** Cloto = agente en la PC; Láquesis = panel en el teléfono; Átropos = control (aprobar, denegar, cortar).
- **Aprobó:** el Señor.

## D-004 — MVP ampliado (2026-12-07)
- **Decisión:** entran al MVP el panel de subagentes de Claude Code, el aviso de permiso pendiente en el teléfono y un botón «Desarrollos en curso» que abre cualquier proyecto en curso del vault.
- **Aprobó:** el Señor.

## ADRs de E2 (aprobados por el Señor el 2026-12-07)

### ADR-001 — Cloto en Node 26 sin dependencias, monolito modular
- Alternativas: Node 26 / .NET 10 (lo usa PhoneBox; SDK instalado por Margen360) / Python.
- Criterios: experiencia (PanelAres, HADES y Hefesto son Node) · mantenimiento (cero dependencias npm, `node:test`) · seguridad (sin cadena de suministro) · costo 0.
- Decisión: Node 26. Revisar si hace falta acceso a APIs de Windows que Node no cubra (se resuelve con ayudantes PowerShell fijos).

### ADR-002 — Reutilizar PanelAres copiando módulos, no llamándolo
- Alternativas: (a) Cloto consume la API de PanelAres en 5320; (b) portar `metricas`, `resumen`, `proyectos`, `servicios` con sus pruebas; (c) fusionar los proyectos.
- Decisión: (b). Motivo: productos separados (regla del ciclo), PanelAres está en pausa y no debe ser requisito para que el panel ande; el código es chico y probado. Consecuencia: duplicación consciente; anotar el commit de origen.

### ADR-003 — Láquesis: APK Kotlin mínimo con WebView e interfaz web empaquetada
- Alternativas: PWA en Chrome (sin arranque solo ni recuperación del renderizador) / app nativa Compose (dos interfaces para el punto B) / Flutter (más pesado para un MT6765) / navegador kiosco de terceros (no firmado por nosotros: descartado por D-001).
- Decisión: Kotlin + WebView; interfaz HTML/CSS/JS sin framework, reutilizable en la notebook (punto B).
- Consecuencia: instalar en la PC Android SDK command-line tools (platform 35, build-tools) y Gradle; Java 23 ya está. Requiere aprobación del Señor.

### ADR-004 — Transporte: USB con `adb reverse`, HTTP en loopback, sin TLS
- Alternativas: TLS con certificado fijado sobre el túnel / Wi-Fi HTTPS emparejado / Bluetooth.
- Decisión: HTTP sobre el túnel de adb. Motivo: el tráfico no sale de la PC ni del cable; TLS no protege de un programa local (que es la amenaza real, cubierta por la credencial). Wi-Fi con TLS queda para una versión posterior. Revisar en E4.

### ADR-005 — Credenciales: una por dispositivo + una de hooks
- Decisión: credencial aleatoria de 256 bits; en la PC solo su SHA-256; en el teléfono cifrada con Android Keystore. Token de hooks en variable de entorno de usuario `LASMOIRAS_HOOK_TOKEN`, válido solo para `/hooks/v1/*`. Emparejamiento aprobado únicamente en una ventana de Windows que abre Cloto.

### ADR-006 — Integración con Claude Code por hooks `http`
- Alternativas: hooks `command` (un proceso por evento) / leer transcripciones (formato interno, R-07).
- Decisión: hooks `http` en `~/.claude/settings.json` con `allowedEnvVars`. Si Cloto no está, el hook falla sin bloquear y todo sigue como hoy.

### ADR-007 — Sin base de datos
- Decisión: JSON en `%LOCALAPPDATA%\LasMoiras\` y estado de sesiones en memoria. Motivo: un usuario, pocos registros, nada que consultar.

### ADR-008 — Puerto 5330
- Decisión: `127.0.0.1:5330`. Medido libre el 2026-12-07 (en uso: 5037 adb, 5040, 5190 HADES, 5320 PanelAres). Anotar en el inventario al construir.

## D-005 — Cambios de E4 (2026-12-07, aprobados por el Señor)
- BR-007: el comando del botón «Servidor» se registra y confirma en la PC; desaparece `.moiras.json` (T-07).
- ADR-005 ampliado: desde el teléfono solo se responde `allow`/`deny`; Cloto nunca envía `updatedInput` ni `updatedPermissions` (T-09).
- T-16 (depuración USB activa) aceptada formalmente.

## D-006 — Paso 4c de seguridad (2026-12-08, aprobado por el Señor)
- ADR-005 reemplazado: pedidos firmados con HMAC (credencial nunca viaja) y respuestas firmadas (autenticación mutua); solo un 401 firmado borra la credencial (M-1). Cloto guarda la credencial con ACL (ya no solo la huella).
- BR-003 reemplazada: la PC muestra el código y el Señor lo escribe en el teléfono; 3 intentos; 120 s (M-2).
- Detalle y vectores: `docs/architecture/protocolo-v1.md`.

## D-007 — Paso 8 y Panel de atajos (2026-12-08, aprobado por el Señor: «sí a todo»)
- Nueva FR-010 «Panel»: sección aparte con atajos generales (VS Code, Claude Code, Terminal PowerShell, Obsidian, Ollama, Chrome). Se construye dentro del paso 8.
- El Panel se edita desde el teléfono solo eligiendo, quitando y ordenando atajos ya registrados en la PC; un programa nuevo se agrega solo en la PC (BR-001, T-06).
- Claude Code y PowerShell del Panel abren en `P:\Desarrollos`. Ollama solo abre su aplicación (`ollama app.exe`).
- La página de un servidor (BR-007) se abre en Chrome del teléfono con `adb reverse` de ese puerto, nunca dentro de Láquesis (T-15, SEC-32).
- Los comandos de servidor los propone Ares leyendo cada proyecto; el Señor los confirma en la ventana de la PC la primera vez (T-07).
- Al terminar el paso 8, revisión de seguridad independiente (agente security) de los pasos 7 y 8.
- Construye Ares solo.

## D-008 — Logos a color en el Panel (2026-12-08, pedido del Señor al aprobar 8a)
- Cada atajo muestra el logo a color de su programa en lugar del nombre (panel-v1 §5, AC-027).
- El icono se extrae en Cloto con Node, leyendo los recursos del `.exe` (o un `.ico`/`.png` del campo `logo`); no se ejecuta nada ni se usa PowerShell. Descartado: logos de marca empaquetados en el APK (no sirven para atajos que el Señor agregue) y la API de la shell de Windows vía `Add-Type` (compila C# en cada arranque, depende de PowerShell).
- Para alias de WindowsApps (`wt.exe`) el logo es el del programa lanzado (último argumento `.exe`); Ollama usa `app.ico` porque su `.exe` no trae icono (migración `panel-2`, una sola vez).

## D-009 — Diez widgets inspirados en PhoneBox y logo de la APK (2026-12-09, pedido del Señor)
- Se construyen 10 widgets tomados del catálogo de PhoneBox y adaptados (contrato `docs/architecture/widgets-v1.md`, FR-011..020). Quedan fuera las integraciones descartadas en E0 (OBS, Home Assistant, MQTT, Steam, Discord, impresoras 3D).
- Se construyen en cuatro tandas (paso 10a..10d) con la misma Definition of Done que los pasos 1–8; cada tanda la aprueba el Señor en un teléfono.
- El teléfono sigue sin red propia: todo dato externo (clima, GitHub) lo pide Cloto y el teléfono solo lee por la API firmada.
- Logo de la APK: concepto **B «huso y tijera»** elegido por el Señor (huso de Cloto con hilo de oro, tijera de Átropos). Ícono adaptativo con capa monocroma (`res/drawable/ic_launcher_foreground.xml`).
- Equipo nuevo: moto g24 (`ZT322SDJS9`, Android 14) emparejado y aprobado por el Señor; la franja de la cámara en horizontal se pinta con el fondo de la app.

## D-010 — Integridad de lo que se ejecuta: cierre de M-1 y B-1 (2026-12-09, aprobado por el Señor: «sí, avanzá con todo incluido B-1»)
- Contrato `docs/architecture/integridad-v1.md`; amenaza nueva T-26.
- Atajos `programa`/`url` se confirman en la PC (VEN-003) antes del primer uso y tras cualquier cambio (programa, argumentos, url o logo). Teclas y micrófono no: salen de una tabla fija del código.
- Huellas HMAC-SHA256 con una clave propia cifrada con DPAPI (`clave-integridad.bin`); las huellas v1 de servidores (SHA-256 sin clave) se descartan y se vuelven a pedir.
- B-1: el túnel `adb reverse` de un servidor se quita cuando se lo ve apagado.
- Regla `deny` global de Claude Code sobre `%LOCALAPPDATA%\LasMoiras\**` (anotada en el inventario).
- Condición para la tanda 10a de widgets (D-009).

## Supuestos (no críticos, a confirmar)
- S-001: el panel corre en la PC Windows 11 del Señor, que está prendida mientras trabaja.
- S-002: ~~el teléfono queda fijo y enchufado~~ → confirmado por el Señor (2026-12-07).
