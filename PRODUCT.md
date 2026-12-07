# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

(La interfaz es HTML/CSS/JS dentro de un WebView de una app Android mínima — ADR-003 — y la misma interfaz podrá servirse a la notebook de Hefesto. Envoltorio nativo alrededor de una web → plataforma `web`.)

## Stack

HTML/CSS/JS sin framework, empaquetado en el APK (ADR-003, aprobado por el Señor 2026-12-07). Agente en Node 26 sin dependencias (ADR-001).

## Users

Un solo usuario: el Señor (Maximiliano Torrez), desarrollador que trabaja todo el día con varias sesiones de Claude Code y subagentes sobre su vault `P:\Desarrollos`. El panel vive en un moto e22 **fijo en el escritorio, en horizontal, siempre enchufado**, mirado de reojo mientras trabaja en la PC.

## Product Purpose

Que el Señor vea de un vistazo el estado de la PC, de sus sesiones de Claude Code y de los subagentes, se entere de un permiso pendiente sin mirar la terminal y actúe con un toque: aprobar o denegar sabiendo qué aprueba, lanzar acciones y abrir cualquier desarrollo en curso. Éxito: panel vivo 7 días seguidos y permisos respondidos sin volver a la terminal.

## Positioning

Panel propio, construido y firmado por el Señor, en lugar de un instalador de terceros sin firmar (PhoneBox). Diferencias que otro producto no puede copiar: está atado a su ecosistema (vault, convención `resumen/RESUMEN.md`, HADES/Hefesto) y ningún permiso se aprueba sin ver el comando o el cambio.

## Operating Context

- PC Windows 11 + moto e22 (Android 12, 720×1600 a 280 dpi ≈ 914×411 dp en horizontal, MediaTek MT6765, 3,7 GiB) por USB.
- Claude Code en modo `auto`: al teléfono llegan solo los permisos que el modo automático deriva al Señor.
- La terminal y el teléfono pueden responder un permiso a la vez; gana el primero.
- Se mira a ~50–70 cm [supuesto, no confirmado].

## Capabilities and Constraints

MVP: emparejamiento por USB confirmado en la PC; estado de la PC (CPU, RAM, GPU AMD RX 560, red, discos); sesiones de Claude Code; panel de subagentes; aviso y tarjeta de permiso con doble toque en riesgo alto; botonera de acciones declaradas; «Desarrollos en curso» con «Claude Code», «VS Code» y «Servidor»; funcionamiento 24/7. Detalle: `docs/functional/requirements.md`. Sin comandos libres desde el teléfono; nunca «aprobar siempre».

## Brand Commitments

- Nombre: **Las Moiras**. Piezas internas: Cloto (agente), Láquesis (panel), Átropos (decisiones). En pantalla solo aparece «Las Moiras» [propuesta en E3].
- Identidad visual **propia**, inspirada en las Moiras y el hilo del destino (elegida por el Señor, 2026-12-07); no reutiliza la de Ares (bronce/sangre) ni la llama violeta de HADES.
- Idioma: español rioplatense, trato directo; sin jerga técnica en la interfaz.

## Evidence on Hand

No hay capturas, logos ni assets todavía. No inventar métricas ni testimonios.

## Product Principles

1. Se lee de lejos, se toca poco.
2. Nada se aprueba a ciegas.
3. Si el panel falla, la PC sigue igual que antes (la terminal decide).
4. El panel no se muere: se recupera solo.

## Accessibility & Inclusion

WCAG 2.2 AA como objetivo (contraste 4.5:1 en texto, 3:1 en componentes; estados en texto, no solo color; toques ≥ 48 dp; `prefers-reduced-motion`).
