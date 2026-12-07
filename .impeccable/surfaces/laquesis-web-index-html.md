---
version: 1
slug: "laquesis-web-index-html"
primary_target: "laquesis/web/index.html"
related_targets: []
---

# Láquesis — panel del moto e22 (prototipo navegable E3)

- Alcance y modo: interfaz de Láquesis (Inicio, Claude, detalle de sesión, Desarrollos, permiso, emparejar), **Operate**, horizontal 914×411 dp; la misma interfaz se verá en la notebook de Hefesto a 1366×768 (punto B).
- Persona y tarea: el Señor mira de reojo a 50–70 cm mientras trabaja; toca poco: aprobar o denegar un permiso, una acción, abrir un desarrollo.
- Contenido: datos de demostración (sintéticos) hasta que exista Cloto; ninguna cifra real.
- Restricciones: sin red externa (todo empaquetado en el APK), fuentes del sistema, WCAG 2.2 AA, toques ≥ 48 dp, estado en texto y forma, nunca solo color.
- Elegido por el Señor el 2026-12-07: «Telar de urdimbre».
- Momento memorable: el hilo de una sesión se vuelve índigo y punteado cuando Claude te espera, y la pantalla se llena con la tarjeta de Átropos.
- Sin resolver: umbral de memoria del WebView (E6); textos finales de riesgo alto (E4).

- Construido y revisado (2026-12-07, veredicto ship): los valores vigentes están en `DESIGN.md` (granada #D0563F/#E8836C en vez de #C2412D; columna lateral 252 px; oro solo para hilo vivo). El contrato de abajo es la intención original.

## Direction contract

THESIS: Cada sesión de Claude es un hilo de urdimbre que cuelga tenso del travesaño; sus subagentes son pasadas de trama que se tejen sobre él mientras trabaja, y Átropos es el momento de cortarlo o no. Rechaza la grilla de tarjetas oscuras con un acento azul que ship cualquier tablero de monitoreo.

OWN-WORLD: fondo lana oscura #1B1714, segundo plano #241E19; texto y cifras en lana cruda #E8DCC4; oro #C9A227 solo para hilo vivo; índigo #3D5A80 con texto #9DB7DA reservado para «te espera»; pesas de barro #7A5A3A; fallo en rojo granada #C2412D. Estado por forma del hilo: continuo (trabajando), punteado (espera), corto y gris con remate (terminó), deshilachado (falló). Travesaño = barra superior; íconos SVG de trazo 1,75.

STORY: De reojo, el Señor ve la carga de la PC y cuántos hilos se tejen. Si un hilo se vuelve índigo, la pantalla se enciende con el permiso: lo lee completo y aprueba o deniega. Desde Desarrollos retoma un proyecto en Claude Code, VS Code o su servidor.

FIRST VIEWPORT: 914×411. Travesaño de 48 px: «LAS MOIRAS», pestañas Inicio / Claude / Desarrollos, conexión y hora. Columna izquierda de 232 px: CPU, RAM, GPU y red en cifras de 30 px, y debajo seis acciones en 2×3 de 52 px. Resto: el telar, hasta cinco hilos verticales colgando del travesaño con sus pasadas de trama rotuladas; bajo cada pesa, proyecto, estado y tiempo. Acción primaria: tocar un hilo abre su detalle.

FORM: IMPECCABLE’S PICK, posición 1 de mi lista ordenada; seed:7318c618d064218b.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
