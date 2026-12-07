# Modelo de amenazas — Las Moiras (E4, borrador 2026-12-07)

Referencias: OWASP ASVS 4.0 nivel 2, OWASP API Security Top 10, OWASP MASVS (Láquesis). Base: `docs/architecture/architecture.md` (límites de confianza 1–3) y `api-contracts.md`.

## Contexto y supuestos de confianza
- Un solo usuario (el Señor), una PC Windows 11 con su cuenta sin privilegios de administrador (`torrezmaxi\maxit`), un teléfono (moto e22) por USB.
- **Activo principal:** la capacidad de **ejecutar cosas en la PC** (acciones, abrir proyectos, levantar servidores) y de **decidir permisos de Claude Code**. Secundarios: credenciales (dispositivo, hooks), contenido de comandos y diffs (puede incluir rutas, nombres de proyectos o secretos que Claude esté por usar).
- **Fuera de alcance (riesgo aceptado, se dice explícito):** un malware que ya corre como el Señor en la PC. Puede leer su credencial de hooks y sus archivos igual que cualquier otro programa suyo; Las Moiras no lo agrava si cumple C-04 y C-05. PhoneBox tiene el mismo límite pero además deja el puerto abierto sin contraseña: acá no.
- **Atacantes considerados:** (A1) una página web abierta en el navegador de la PC; (A2) otro programa local *sin* la credencial (o con otro usuario de Windows); (A3) alguien con el teléfono en la mano (físico); (A4) un dispositivo en la red (Wi-Fi) — hoy sin superficie, ADR-004; (A5) contenido malicioso que lee Claude (inyección de instrucciones) que intenta que el Señor apruebe algo dañino; (A6) cadena de suministro.

## Modelo (STRIDE)

Riesgo = Probabilidad × Impacto → Crítico / Alto / Medio / Bajo.

| ID | Componente / flujo | STRIDE | Escenario | Prob. | Impacto | Riesgo | Control | ASVS | Prueba | Estado |
|---|---|---|---|---|---|---|---|---|---|---|
| T-01 | Cloto HTTP (127.0.0.1:5330) | Spoofing / Elevación | A1: una web hace `fetch` a `127.0.0.1:5330/api/v1/acciones/x` o usa DNS rebinding | Media | Alto | **Alto** | C-01 Host estricto (421), C-02 credencial en encabezado `Authorization` (una web no la conoce), C-03 sin CORS (ninguna cabecera `Access-Control-*`), rechazo de `Origin` presente y distinto de `https://appassets.androidplatform.net` | V13.2, V14.5 | SEC-01..04 | Abierto |
| T-02 | Cloto HTTP | Spoofing | A2: programa local sin credencial llama a cualquier ruta | Media | Alto | **Alto** | C-02 credencial por dispositivo, 256 bits, comparación en tiempo constante; 401 idéntico para ausente/mala/revocada | V2.10, V3.5 | SEC-05, AC-003 | Abierto |
| T-03 | Emparejamiento | Spoofing / Elevación | A2 o A1 abre un emparejamiento y espera que el Señor apruebe sin mirar | Media | Alto | **Alto** | C-06 aprobación **solo** en la ventana de Windows (sin ruta HTTP); ventana muestra nombre del dispositivo, **serie adb** y código; «Rechazar» por defecto; 1 pendiente a la vez; 5/min; si el pedido no llegó por el túnel de un dispositivo adb conectado, la ventana lo dice en rojo | V2.5 | SEC-06..08 | Abierto |
| T-04 | Credencial del dispositivo | Information disclosure | Robo del archivo en la PC | Baja | Alto | Medio | C-04 en la PC solo el SHA-256; `dispositivos.json` en `%LOCALAPPDATA%\LasMoiras` con ACL solo del usuario | V2.4, V6.2 | SEC-09 | Abierto |
| T-05 | Credencial en el teléfono | Information disclosure | A3: teléfono robado o app maliciosa en el teléfono | Baja | Alto | Medio | C-07 cifrada con Android Keystore; `android:allowBackup="false"`; revocación desde la PC (AC-004); el túnel solo existe con el cable conectado a **esta** PC | MASVS-STORAGE-1 | SEC-10, AC-004 | Abierto |
| T-06 | Ejecutor de acciones | Elevación / Tampering | Un pedido válido intenta inyectar argumentos o rutas | Media | **Crítico** | **Crítico** | C-08 BR-001: solo ID de catálogo `[a-z0-9.-]{1,40}`; ningún parámetro del teléfono llega al proceso; `spawn` con ejecutable absoluto y argumentos fijos, `shell:false`; catálogo leído solo de `%LOCALAPPDATA%\LasMoiras\acciones.json` | V5.3, V12.3 | SEC-11..13, AC-017 | Abierto |
| T-07 | «Desarrollos en curso» | Elevación / Tampering | Un `.moiras.json` de un proyecto (o un repo clonado) declara un comando de servidor malicioso | Media | Alto | **Alto** | C-09 el comando de servidor **no** se toma del repositorio: el Señor lo registra una vez en `acciones.json` de la PC (por proyecto), se muestra el comando completo en la ventana de la PC la primera vez y se confirma allí; carpeta validada (ruta canónica dentro de `P:\Desarrollos`, sin enlaces que salgan) | V12.3 | SEC-14..16 | Abierto — **cambia BR-007** |
| T-08 | Hooks de Claude Code (`/hooks/v1/*`) | Spoofing | A2 inventa un `permission-request` falso para que el Señor «apruebe» algo, o un `post-tool-use` falso para cerrar una tarjeta real | Baja | Medio | Medio | C-05 token de hooks propio (`LASMOIRAS_HOOK_TOKEN`, 256 bits, en variable de usuario), solo válido en `/hooks/v1/*`; una decisión solo vuelve al pedido abierto que la originó | V2.10 | SEC-17, SEC-18 | Abierto |
| T-09 | Átropos | Elevación (ingeniería social) | A5: Claude lee un README con instrucciones y pide `curl … \| sh`; el Señor aprueba desde el teléfono sin leer | Media | **Crítico** | **Crítico** | C-10 clasificador de riesgo (ver § Riesgo alto) con doble toque; comando completo, sin truncar, con desplazamiento; nunca «aprobar siempre» ni `updatedPermissions`; el teléfono solo puede devolver `allow`/`deny`, nunca `updatedInput` | — | SEC-19..22 | Abierto |
| T-10 | Átropos | Tampering / Repudio | Decisión tardía o duplicada aplica a otro permiso | Baja | Alto | Medio | C-11 id de permiso aleatorio; decisión idempotente por id; vencido → 409; registro de cada decisión | V7.1 | SEC-23, AC-015 | Abierto |
| T-11 | Registro | Repudio / Disclosure | Sin rastro de quién aprobó o qué se ejecutó; o el registro guarda secretos | Media | Medio | Medio | C-12 `registro.jsonl` solo-agregar: hora, dispositivo, tipo, id, resultado; comandos guardados con **enmascarado** de patrones de secreto (`token=`, `Bearer `, claves de 20+ caracteres alfanuméricos); nunca credenciales | V7.1, V7.3 | SEC-24, SEC-25 | Abierto |
| T-12 | Flujo de eventos | Disclosure | Comandos/diffs con secretos llegan al teléfono | Media | Medio | Medio | C-13 el mismo enmascarado se aplica antes de enviar a Láquesis; el teléfono no guarda historial en disco | V8.3 | SEC-26 | Abierto |
| T-13 | Cloto | Denegación de servicio | Pedidos masivos o cuerpos enormes cuelgan Cloto y con él los hooks | Baja | Medio | Bajo | C-14 tope de cuerpo 64 KiB, límites de tasa del contrato, 2 flujos por dispositivo; hooks con `timeout` y `onFailure: continue` → si Cloto cae, la terminal sigue como hoy | V13.1 | SEC-27, SEC-28 | Abierto |
| T-14 | Láquesis WebView | Elevación (MASVS) | Contenido inyectado en la interfaz (nombre de proyecto o resumen de subagente con HTML) ejecuta JS | Media | Alto | **Alto** | C-15 todo dato con `textContent` (nunca `innerHTML` con datos); CSP `default-src 'self'; script-src 'self'; connect-src http://127.0.0.1:5330`; WebView sin `addJavascriptInterface`, sin acceso a archivos, `setAllowFileAccess(false)`; navegación fuera de `appassets` bloqueada | MASVS-PLATFORM-2 | SEC-29..31 | Abierto |
| T-15 | Página de servidor (SCR-007) | Elevación | La página de un proyecto abierta en el teléfono accede a la credencial | Baja | Alto | Medio | C-16 se abre en un **WebView separado** sin la credencial ni el puente de la app, o en Chrome | MASVS-PLATFORM-2 | SEC-32 | Abierto |
| T-16 | Túnel adb | Elevación | La depuración USB queda activa: otra PC a la que se enchufe el teléfono puede leerlo | Baja | Medio | Bajo | Aceptado: el teléfono vive enchufado a esta PC; revocar autorizaciones adb ajenas desde Opciones de desarrollador | — | — | Aceptado por el Señor 2026-12-07 (motivo: teléfono fijo a esta PC; mitigación: revocar autorizaciones adb ajenas; revisar si el teléfono cambia de uso) |
| T-17 | Cadena de suministro | Tampering | Dependencias npm/Gradle comprometidas | Baja | Alto | Medio | C-17 Cloto sin dependencias npm (ADR-001); Láquesis con el mínimo (AndroidX WebKit), versiones fijadas y verificación de dependencias de Gradle (`verification-metadata.xml`); APK firmado con llave propia | V14.2 | SEC-33, SEC-34 | Abierto |
| T-18 | Instalación | Tampering | Repetir el error de PhoneBox (`irm \| iex`, binarios sin firmar) | Baja | Alto | Medio | C-18 sin instalador remoto: build local desde el repo; script de instalación versionado y leído antes de correr; nada se baja en tiempo de instalación | — | revisión manual | Abierto |

## Riesgo alto (define BR-005)

Una petición es **riesgo alto** si cumple **alguna** (OR) de estas condiciones. El clasificador vive en Cloto (dominio puro, probado):
1. `tool_name` = `Bash`/`PowerShell` y el comando contiene: borrado recursivo o forzado (`rm -r`, `rm -f`, `Remove-Item -Recurse`, `del /s`, `rmdir /s`), publicación (`git push`, `npm publish`, `gh release`, `gh pr merge`, `docker push`), reescritura de historia (`git reset --hard`, `git push --force`, `git clean -f`), descarga + ejecución (`curl … | sh`, `iwr … | iex`, `irm … | iex`), cambio de sistema (`reg add`, `Set-ExecutionPolicy`, `schtasks`, `sc `, `netsh`, `winget install`, `npm install -g`), elevación (`sudo`, `runas`, `Start-Process -Verb RunAs`), o acceso a secretos (`.env`, `id_rsa`, `credentials`, `.ssh/`).
2. `Write`/`Edit` sobre una ruta **fuera** de la carpeta de la sesión (`cwd`), o sobre `~/.claude/`, `.git/hooks/`, `.github/workflows/`.
3. Herramientas MCP con efecto externo cuyo nombre contenga `send`, `create`, `delete`, `publish`, `write`, `execute`.
4. Cualquier comando que el clasificador **no puede analizar** (contiene `eval`, codificación base64 ejecutada, o supera 2.000 caracteres) → alto.

El texto que muestra Átropos nombra la condición en lenguaje llano («borra archivos», «publica cambios», «descarga y ejecuta», «toca un secreto»).

## Cambios a decisiones anteriores (requieren su aprobación)
- **BR-007 / FR-008:** el botón «Servidor» ya no se habilita por un archivo dentro del proyecto; el comando se registra en la PC y se confirma allí la primera vez (T-07). El archivo `.moiras.json` desaparece del modelo de datos.
- **ADR-005:** el teléfono solo puede devolver `allow`/`deny`; nunca `updatedInput` ni `updatedPermissions` (T-09).

## Verificación en el pipeline (E5/E7)
- SAST: Semgrep (ya en uso en Margen360) sobre Cloto (JS) y Láquesis (Kotlin). Bloquea severidad ERROR.
- SCA: no aplica a Cloto (sin dependencias); Gradle con verificación de dependencias y `dependencyCheck` opcional.
- Secretos: `gitleaks` o la regla de Semgrep de secretos en el pre-commit. Bloquea cualquier hallazgo.
- Pruebas SEC-01..34 en la suite (`node:test` para Cloto, instrumentadas/JUnit para Láquesis).
- Pentest antes de usarlo a diario: guion manual con `curl` desde la PC (sin credencial, con Host falso, con Origin web, ID inyectado, cuerpo de 1 MiB) y una página web maliciosa local que intente las rutas.

## Compuerta
No se usa a diario con T-06, T-09 (Crítico) o T-01, T-02, T-03, T-07, T-14 (Alto) abiertos. T-16 queda como aceptación formal si el Señor la aprueba.
