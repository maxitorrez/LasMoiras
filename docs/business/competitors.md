# Competidores y alternativas

Consultado el 2026-12-07. Fuentes al pie.

| Alternativa | Tipo | Qué hace | Precio | Fuente |
|---|---|---|---|---|
| **PhoneBox** (ersinkoc) | Directo | Teléfono Android como panel: monitoreo, cuotas y sesiones de IA (Claude Code, Codex…), aprobar permisos, Control Deck, 155 widgets, editor web, multi-pantalla | Gratis, MIT | [HECHO] repo y README, [1] |
| **Touch Portal** | Indirecto (deck) | Botonera táctil Android/iOS → Windows/macOS; plugins | Gratis limitado (2 páginas 4×2, sin plugins); Pro pago | [HECHO] [2] |
| **Deckboard** | Indirecto (deck) | Macros, abrir apps/URL, multimedia, OBS, Spotify | Gratis | [HECHO] [2] |
| **Macro Deck** | Indirecto (deck) | Código abierto, solo host Windows, botones en el navegador del teléfono | Gratis; app nativa pago único | [HECHO] [2] |
| **Elgato Stream Deck Mobile** | Indirecto (deck) | 6 teclas gratis; Pro por suscripción | Freemium | [HECHO] [2] |
| **Hardware tipo Stream Deck / Streonor S15** | Sustituto físico | Teclas LCD + paneles de CPU/GPU | Pago (precio [PENDIENTE DE VERIFICAR]) | [HECHO] [2] |
| **PanelAres + Hefesto** (propio) | Interno | Tablero del vault y de la PC; HADES en la notebook por voz | — | [HECHO] inventario del sistema |
| **Sin software** | Sustituto | Alt+Tab al Administrador de tareas, mirar la terminal de Claude, notas en papel | Gratis | [HIPÓTESIS] cómo trabaja hoy el Señor; confirmar |

## Huecos detectados (lo que ninguno resuelve bien)

1. **Seguridad del agente** — PhoneBox: binario sin firmar (issue #1309, bloqueado por Smart App Control), sin contraseña en el puerto local, y su propio SECURITY.md admite que cualquier programa local puede leer ajustes o agregar widgets de comando. [HECHO] [3][4]
2. **Aprobar permisos de Claude a ciegas** — PhoneBox ofrece Permitir/Denegar; hay pedidos de ajustar la confirmación de alto riesgo (#1379) y de hacerlo por red (#1366). [HECHO] [4]
3. **Estabilidad del WebView** — el panel Android muere de noche por memoria (~25 MB/h) y no se recupera (#1335). [HECHO] [4]
4. **Sin voz ni presencia** — ninguno integra voz o detección de presencia; Hefesto ya lo tiene. [HIPÓTESIS] según lo revisado; no se buscaron decks con voz.
5. **Decks sin monitoreo** — Touch Portal, Deckboard y Macro Deck son botoneras; el monitoreo llega por plugins. [HECHO] [2]

## Fuentes
- [1] https://github.com/ersinkoc/phonebox (README, 2026-12-07)
- [2] https://www.kitze.io/posts/stream-deck-for-free · https://alternativeto.net/software/deckboard/ · https://alternativeto.net/software/macro-deck · https://www.guidespot.com/best-stream-deck-alternatives/ (2026-12-07)
- [3] https://raw.githubusercontent.com/ersinkoc/phonebox/main/SECURITY.md (2026-12-07)
- [4] https://github.com/ersinkoc/phonebox/issues (2026-12-07)
