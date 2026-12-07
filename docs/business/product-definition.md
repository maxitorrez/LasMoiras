# Definición de producto — Las Moiras

## 1. Problema
Mientras trabaja, el Señor no tiene a la vista el estado de la PC ni de sus agentes de IA, y para actuar tiene que cambiar de ventana. La herramienta existente (PhoneBox) no es confiable para instalar: binario sin firmar y un modelo de seguridad que confía en cualquier programa local.

## 2. Propuesta de valor
Un panel propio en el teléfono del escritorio, seguro por diseño, integrado con Ares/HADES/PanelAres, que muestra lo importante y permite actuar con un toque **sabiendo qué se aprueba**.

## 3. Las tres Moiras (nombres de las piezas, propuesta)
| Moira | Pieza | Rol |
|---|---|---|
| **Cloto** (hila) | Agente en la PC | Recolecta datos (sistema, Claude Code, PanelAres) y ejecuta acciones permitidas |
| **Láquesis** (mide) | Panel en el teléfono | Muestra y mide: widgets, páginas, alertas |
| **Átropos** (corta) | Control | Decide: aprobar/denegar permisos, cortar procesos, acciones de riesgo |

## 4. Mejoras sobre PhoneBox (objetivos)
1. Agente sin comandos arbitrarios: acciones declaradas en la PC, cada una con nivel de riesgo.
2. Autenticación siempre (token por dispositivo), también en loopback; nada de "el programa local es confiable".
3. Aprobación de permisos de Claude con contexto: herramienta, comando o diff, carpeta, sesión; confirmación reforzada en riesgo alto; vencimiento = denegar.
4. Panel que aguanta 24/7 en un equipo de gama baja: memoria medida y recuperación automática.
5. Integración propia: datos de PanelAres, voz/presencia de HADES/Hefesto (posterior).
6. Diseño único con la estética Ares, pocos widgets bien hechos.
7. Multi-pantalla (punto B): el mismo panel para el e22 y la notebook.
8. Construido y firmado localmente por el Señor; sin descargas en tiempo de instalación.

## 5. Mapa funcional y MVP

Primer valor medible: **el Señor ve en el e22 el estado de la PC y de Claude Code y aprueba un permiso con contexto, sin tocar la PC.**

| Módulo | Funcionalidad | Clasificación | Motivo |
|---|---|---|---|
| Conexión | Emparejar e22 por USB (`adb reverse`) con token por dispositivo | MVP | Sin esto no hay nada |
| Conexión | Wi-Fi emparejado con TLS fijado | Posterior | USB alcanza en el escritorio |
| Conexión | Reconexión automática al enchufar/reiniciar | MVP | Uso 24/7 |
| Monitoreo | CPU, RAM, GPU, disco, red | MVP | Primer valor |
| Claude Code | Sesiones activas y su estado (trabajando / esperando / terminada) | MVP | Primer valor |
| Claude Code | Aprobar/denegar permisos con contexto | MVP | Diferencial principal |
| Claude Code | Panel de subagentes: qué subagentes corren, de qué sesión, en qué tarea, estado y resultado | MVP | Pedido del Señor (2026-12-07) |
| Claude Code | Aviso visible y sonoro en el teléfono cuando una sesión espera permiso | MVP | Hoy el Señor lo detecta mirando la terminal |
| Desarrollos | Botón «Desarrollos en curso»: lista los proyectos en curso del vault (fuente: PanelAres / `resumen/RESUMEN.md`) y abre el elegido; si tiene página local (p. ej. PanelAres en `localhost:5320`) se ve en el teléfono. Qué hace «abrir» en la PC se define en E1 | MVP | Pedido del Señor (2026-12-07) |
| Claude Code | Cuotas y reinicios de uso | Posterior | [HIPÓTESIS] útil; no hay API documentada estable → R-07 |
| Control | Botonera: abrir apps/URL, multimedia, volumen, silenciar mic | MVP (acotada) | Uso diario, bajo riesgo |
| Control | Macros y atajos de teclado | Posterior | |
| Control | Matar proceso (Átropos) | Posterior | Riesgo alto; tras E4 |
| Vault | Proyectos y pendientes desde PanelAres | Posterior | Ya lo hace Hefesto |
| Widgets | Reloj, clima, Now Playing | Posterior | |
| Editor | Editor visual de páginas en el navegador | Posterior | MVP con disposición fija en archivo |
| Pantallas | Notebook de Hefesto como cliente | Posterior (punto B) | Tras validar el e22 |
| Voz | HADES ordena el panel | Posterior | |
| Integraciones | OBS, Home Assistant, MQTT, impresoras 3D, Steam, Discord, Slack | Descartada por ahora | El Señor no las pidió |
| iOS / Linux / macOS | Agentes y apps para otras plataformas | Descartada | Uso propio en Windows + Android |

## 6. Modelo y recorrido (fusionados, uso propio)
- Sin ingresos. Costo = horas de desarrollo; no hay servicios pagos.
- Recorrido: instalar agente (build local) → instalar APK (build local, `adb install`) → emparejar → primer valor (ver sesiones y aprobar un permiso) → uso diario → actualizar con un script propio.
- Métrica de éxito: [HIPÓTESIS] tiempo desde que Claude pide permiso hasta que el Señor responde baja frente a hoy; panel sin caídas 7 días seguidos.

## 7. Respuestas del Señor (2026-12-07)
1. MVP: sumar un botón que abra «cualquier desarrollo que esté en curso» y un panel de subagentes de trabajo. PanelAres (`localhost:5320`) queda como referencia de lo que ya existe.
2. Nombres Cloto / Láquesis / Átropos: aprobados.
3. Hoy revisa la terminal a la vista → el aviso en el teléfono entra al MVP.
4. Siempre enchufado y fijo en el escritorio → R-05 (batería) sube de prioridad.
