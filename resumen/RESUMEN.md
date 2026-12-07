# Resumen — Las Moiras

Actualizado: 2026-12-07 · Versión: v0.0.0 · Estado: E0 y E1 aprobadas; E2 borrador (`docs/architecture/`, ADR-001..008 en `docs/decisions.md`), compuerta pendiente. ADR aprobados; Android SDK (platform 36, build-tools 36.0.0, `ANDROID_HOME`) y Gradle 9.9.2 instalados. **E2 aprobada (2026-12-07).** Prueba del permiso: la terminal no espera al hook y contestar en la terminal no cancela el hook → Átropos espera 120 s y cierra la tarjeta con `PostToolUse`. El Señor usa `defaultMode: auto` (pocos permisos llegan al teléfono). E3 en curso: flujos, IA y wireframes en `docs/ux-ui/`. El Señor eligió **horizontal** (914×411 dp) e **identidad propia**. `PRODUCT.md` escrito (impeccable init). El Señor eligió el mundo **«Telar de urdimbre»** (cada sesión = hilo de urdimbre; subagentes = pasadas de trama; estado por forma del hilo; índigo reservado para «te espera»). Contrato de dirección en `.impeccable/surfaces/laquesis-web-index-html.md`. **Prototipo navegable** en `laquesis/web/` (index.html, estilos.css, app.js; datos de demostración; ver con `python -I -m http.server 5399 --bind 127.0.0.1` desde esa carpeta y abrir `http://127.0.0.1:5399/index.html?estado=permiso-alto`). Capturas en `.impeccable/review/`. Revisión de impeccable: ronda 1 «fix» (8 correcciones aplicadas); veredicto: 6 resueltas, 2 parciales (trama se lee como chevrón; huecos en la notebook 1366 y «ProyectoHades» truncado) + regresión (pesa de «terminó» flota). Capturas con `?quieto`. El Señor pidió otra ronda (A): resuelta, veredicto **ship**. `DESIGN.md` y `.impeccable/design.json` escritos (14 colores, tipografía del sistema, estado por forma del hilo). **E3 aprobada.** E4 borrador en `docs/security/threat-model.md` (T-01..18; 2 críticos: ejecutor de acciones y aprobación por ingeniería social; riesgo alto definido). **E4 aprobada** (D-005). **E5 entregada** en `docs/testing/` (estrategia, TC/SEC/REG, matriz, backlog de 9 pasos). **Alcance y arquitectura aprobados por el Señor (2026-12-07). E6 en curso.** Paso 1 hecho: Cloto base (`cloto/src/`: `http/servidor.js` Host 421 / Origin 403 / OPTIONS 405 / 401 idéntico / 413; `auth/credenciales.js` SHA-256 + timingSafeEqual; `registro/registro.js` JSONL enmascarado; `main.js`). `cd cloto && npm test` → **23/23** (rojo visto 21/23 con stubs). Humo real `node scripts/humo.mjs` → 7/7; REG-01 5320/5190 sin cambios. Git local iniciado. Paso 2 hecho: **FR-001 emparejar** (`emparejamiento/emparejamiento.js`, ventana `dialogo-emparejar.ps1` con BOM y datos por entorno, `almacen/dispositivos.js` con ACL `icacls` solo del usuario, `cli.js dispositivos|revocar <id>`, `config.js`). `npm test` → **45/45**. Prueba real con la ventana (`node scripts/emparejar-prueba.mjs`): el Señor permitió, credencial de 43 caracteres sirve (200), `dispositivos.json` sin la credencial y con serie `ZE223DXZ46`. Defecto real encontrado y corregido con prueba: sin `ANDROID_HOME` en el entorno, Cloto no hallaba adb → respaldo al SDK en `%LOCALAPPDATA%\Android\Sdk` (`test/config.test.js`, rojo visto). **Próximo: paso 3, Láquesis APK mínima** (proyecto Gradle, WebView con `WebViewAssetLoader`, interfaz del prototipo, emparejar desde el teléfono, `adb reverse tcp:5330 tcp:5330`, recuperación del renderizador). Trampa: no matar procesos `node` por nombre (el clasificador lo bloquea y pegaría a HADES/PanelAres): usar `scripts/humo.mjs`, que apaga solo su hijo. Puerto 5330. Hooks de Claude Code verificados: PermissionRequest, SubagentStart/Stop, Notification, tipo `http`. Primer punto de E2: medir si la terminal espera al hook PermissionRequest. Opción «d» = tres botones por desarrollo: Claude Code, VS Code, Servidor (BR-007). «hoos» = botón «Desarrollos en curso» (abre cualquier proyecto en curso; PanelAres en localhost:5320 como referencia)
- **2026-12-07 (tarde):** e22 autorizado por adb: Android 12 (API 31), MT6765, 720×1600 @280 dpi, 3,7 GiB, WebView 158. Respuestas del Señor en `docs/business/product-definition.md` §7; D-003 (nombres Cloto/Láquesis/Átropos) y D-004 (MVP + panel de subagentes + aviso de permiso + botón «hoos») en `docs/decisions.md`.

> Leer esto primero. Abrir otros archivos solo si el próximo paso lo requiere.

## 1. Retomar aquí

- **Dónde quedamos:** adb 37.0.3 instalado (winget, inventario al día). E0 redactada en `docs/business/` (competidores con fuentes, personas, riesgos R-01..R-09, MVP). Compuerta E0 en `docs/gates.md`: Pendiente.
- **En curso:** nada.
- **Próximo paso:** respuestas del Señor a `docs/business/product-definition.md` §7 → cerrar E0 → leer specs reales del e22 por adb → E1 (skill `documentacion-funcional-apis-flujos`).
- **Cómo verificar:** `adb devices -l` → `ZE223DXZ46 device` (hoy: `unauthorized`, falta aceptar el aviso en el teléfono).
- **Archivos a abrir para seguir:** `docs/business/product-definition.md`, `docs/business/risks.md`.
- **Bloqueos / esperando al usuario:** aceptar "¿Permitir depuración USB?" en el e22; responder §7.
- **adb:** no queda en PATH de la sesión actual; ruta `%LOCALAPPDATA%\Microsoft\WinGet\Packages\Google.PlatformTools_*\platform-tools\adb.exe`.

## 2. Qué es

Panel de escritorio propio: un teléfono Android (primero el moto e22) se vuelve una pantalla táctil de monitoreo y control de la PC del Señor. Inspirado en PhoneBox, construido de cero para uso propio y mejorado en seguridad, diseño e integración con el ecosistema Ares (HADES, Hefesto, PanelAres). Punto B: que la notebook de Hefesto y otras pantallas puedan ser clientes del mismo panel.

## 3. Cómo funciona (mapa)

Stack: por definir en E2.

Referencia PhoneBox: agente de escritorio (.NET 10) que sirve el editor en `127.0.0.1:8765`; app Android (Kotlin + WebView, widgets JS); USB por `adb reverse` con TLS fijado; Wi-Fi opcional HTTPS 8766 con emparejamiento; el teléfono pide acciones por ID (comandos y credenciales quedan en la PC).

## 4. Flujo de desarrollo

Por definir en E2/E5.

## 5. Decisiones (cerradas; no reabrir sin el usuario)

- 2026-12-07 — Proyecto nuevo e independiente (opción A), sin dejar de lado la opción B (Hefesto/notebook como cliente). Por qué: el Señor quiere un producto propio, mejorado en todo lo posible. Descartado: solo extender Hefesto.
- 2026-12-07 — No descargar ni ejecutar PhoneBox; se construye de cero. Por qué: sus binarios no están firmados ni certificados; para uso propio se controla todo el código.
- 2026-12-07 — Equipo de prueba: Motorola moto e22 (USB, serie ZE223DXZ46).

## 6. Correcciones del usuario (cómo trabajar en este proyecto)

- (ninguna todavía)

## 7. Trampas e intentos fallidos

- (ninguna todavía)

## 8. Pendientes

- [ ] Depuración USB activada en el moto e22
- [ ] adb instalado en la PC (y registrado en el inventario)
- [ ] E0 Descubrimiento → E1 Funcional → E2 Arquitectura → E3 UX/UI → E4 Amenazas → E5 Testing → aprobación del Señor → E6 construcción

## 9. Bitácora (una línea por sesión; condensar las viejas)

- 2026-12-07 — Proyecto creado; análisis de PhoneBox; moto e22 detectado por USB en modo MTP (sin interfaz adb).
