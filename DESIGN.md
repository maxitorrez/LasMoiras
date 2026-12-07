---
name: Las Moiras
description: Panel de reojo para las sesiones de Claude Code, tejido como un telar de urdimbre.
colors:
  lana-oscura: "#1B1714"
  lana-oscura-2: "#241E19"
  linea: "#3A322A"
  lana: "#E8DCC4"
  tenue: "#B3A58F"
  oro: "#C9A227"
  oro-sombra: "#8E7319"
  indigo: "#3D5A80"
  indigo-texto: "#9DB7DA"
  barro: "#7A5A3A"
  barro-claro: "#9A7650"
  gris-hilo: "#8A7E6C"
  granada: "#D0563F"
  granada-texto: "#E8836C"
typography:
  display:
    fontFamily: "system-ui, Segoe UI, Roboto, sans-serif"
    fontSize: "30px"
    fontWeight: 600
    lineHeight: 1.05
    fontFeature: "tnum"
  headline:
    fontFamily: "system-ui, Segoe UI, Roboto, sans-serif"
    fontSize: "22px"
    fontWeight: 700
    lineHeight: 1.35
  title:
    fontFamily: "system-ui, Segoe UI, Roboto, sans-serif"
    fontSize: "16px"
    fontWeight: 700
    lineHeight: 1.35
  body:
    fontFamily: "system-ui, Segoe UI, Roboto, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.35
  label:
    fontFamily: "system-ui, Segoe UI, Roboto, sans-serif"
    fontSize: "12px"
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: "0.14em"
  mono:
    fontFamily: "ui-monospace, Cascadia Mono, Consolas, monospace"
    fontSize: "17px"
    fontWeight: 400
    lineHeight: 1.4
rounded:
  r: "10px"
  pill: "999px"
spacing:
  xs: "6px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  toque: "48px"
components:
  button:
    backgroundColor: "transparent"
    textColor: "{colors.lana}"
    rounded: "{rounded.r}"
    padding: "0 16px"
    height: "48px"
  button-primary:
    backgroundColor: "{colors.lana}"
    textColor: "{colors.lana-oscura}"
    rounded: "{rounded.r}"
    padding: "0 16px"
    height: "48px"
  button-approve-confirm:
    backgroundColor: "{colors.granada-texto}"
    textColor: "{colors.lana-oscura}"
    rounded: "{rounded.r}"
    height: "64px"
  action-tile:
    backgroundColor: "transparent"
    textColor: "{colors.lana}"
    rounded: "{rounded.r}"
    padding: "0 9px"
    height: "52px"
  tab:
    backgroundColor: "transparent"
    textColor: "{colors.tenue}"
    padding: "0 16px"
    height: "48px"
  tab-selected:
    textColor: "{colors.lana}"
  chip-demo:
    backgroundColor: "transparent"
    textColor: "{colors.tenue}"
    rounded: "{rounded.pill}"
    padding: "2px 8px"
  toast:
    backgroundColor: "{colors.lana}"
    textColor: "{colors.lana-oscura}"
    rounded: "{rounded.r}"
    padding: "10px 16px"
  command-block:
    backgroundColor: "{colors.lana-oscura-2}"
    textColor: "{colors.lana}"
    typography: "{typography.mono}"
    rounded: "{rounded.r}"
    padding: "10px 14px"
---

# Design System: Las Moiras

## Overview

**Creative North Star: "Telar de urdimbre"**

Cada sesión de Claude es un hilo de urdimbre que cuelga tenso de un travesaño de madera; sus subagentes son pasadas de trama que se tejen sobre él mientras trabaja, y Átropos es el momento de cortarlo o no. El panel no es una grilla de tarjetas oscuras con un acento azul: es un telar visto de frente, sobre lana oscura, donde el estado se lee por la forma del hilo antes que por su color.

La densidad es de tablero de reojo: se mira a 50–70 cm desde el escritorio y se toca poco. Pocas cifras grandes y tabulares, hilos verticales que ocupan el alto disponible, y una única interrupción a pantalla completa cuando Claude espera una decisión. La paleta es de fibras teñidas a mano (lana cruda, oro, índigo, barro, granada) y el material dominante es plano, sin brillos ni vidrio; la única profundidad es la varilla del travesaño.

La identidad es propia de Las Moiras: no reutiliza el bronce y la sangre de Ares ni la llama violeta de HADES. Todo funciona sin red externa, con fuentes del sistema e íconos de trazo dibujados en línea.

**Key Characteristics:**
- Estado codificado por la forma del hilo (continuo, punteado, corto con nudo, cortado en hebras) y siempre acompañado de texto.
- Oro escaso y vivo: solo lo que se está tejiendo ahora.
- Lana cruda como color de la mano: todo lo que se toca o tiene el foco.
- Superficies planas sobre lana oscura; bordes de 1 px en tono línea en vez de sombras.
- Cifras tabulares grandes para leer de lejos; toques de 48 dp como mínimo.
- Movimiento corto y asentado, que desaparece por completo con `prefers-reduced-motion`.

## Colors

Fibras teñidas sobre un fondo de lana oscura: un neutro cálido amplio y cuatro tintes con un papel cada uno, sin superposición.

### Primary
- **Lana Cruda** (lana): texto principal y cifras, y el color de todo lo interactivo: la marca «LAS MOIRAS», la pestaña activa y su subrayado, el anillo de foco, el botón primario, el aviso flotante y el punto de «PC conectada».

### Secondary
- **Oro de Hilo Vivo** (oro): la urdimbre de una sesión que trabaja, la mitad superior de una trama viva y el estado «corriendo» de un subagente. Nada más.
- **Oro en Sombra** (oro-sombra): el tramo de trama que pasa por debajo de la urdimbre; da el cruce bajo/sobre sin sombras.

### Tertiary
- **Índigo de Espera** (indigo): el cuerpo de la pesa cuando la sesión espera al Señor. Componente, no texto (no llega a 4,5:1).
- **Índigo Legible** (indigo-texto): todo lo que dice «te espera» en texto o en trazo: el hilo punteado, el estado, el título de Átropos, el punto de aviso en la pestaña y la franja de urdimbre que baja en Átropos.
- **Granada de Hebra** (granada): hilo cortado, trama fallida, borde de acción con error y punto de conexión caída. Pensado para trazos y componentes (≥3:1).
- **Granada Legible** (granada-texto): el texto «falló», el riesgo alto en Átropos y el fondo del botón de confirmación en dos toques (≥4,5:1).

### Neutral
- **Lana Oscura** (lana-oscura): fondo de toda la aplicación y de Átropos.
- **Lana Oscura Segunda** (lana-oscura-2): travesaño, columna de urdimbre de Átropos, bloque de comando y estado presionado.
- **Línea** (linea): bordes de 1 px de acciones, botones, filas de subagentes, desarrollos y separadores de columnas; también el suelo del telar.
- **Tenue** (tenue): texto secundario, rótulos de métricas, pestañas inactivas, tiempos y el atenuado de sin conexión (7,4:1 sobre el fondo).
- **Barro** (barro) y **Barro Claro** (barro-claro): pesas de telar, gradiente de la varilla del travesaño, nudos de atado y barra de desplazamiento.
- **Gris de Hilo** (gris-hilo): hilo y trama terminados, y su nudo de remate.

### Named Rules
**The Hilo Vivo Rule.** El oro es solo para lo que se está tejiendo ahora: urdimbre viva, trama viva y «corriendo». Marca, pestañas, foco y botones nunca son oro; son lana cruda.

**The Dos Granadas Rule.** El rojo de fallo existe en dos valores: granada para hilos y bordes (≥3:1) y granada-texto para letras (≥4,5:1). Nunca se escribe texto en granada.

**The Índigo Habla Rule.** El índigo oscuro solo pinta la pesa; cualquier palabra o trazo de espera va en índigo-texto.

**The Atenuar sin Opacidad Rule.** Sin conexión, el panel se atenúa cambiando colores (cifras y nombres pasan a tenue; urdimbre, trama y pesas se desaturan), nunca bajando la opacidad: el texto sigue por encima de 4,5:1.

## Typography

**Display Font:** system-ui (con Segoe UI, Roboto, sans-serif)
**Body Font:** system-ui (con Segoe UI, Roboto, sans-serif)
**Label/Mono Font:** ui-monospace (con Cascadia Mono, Consolas, monospace), solo para comandos

**Character:** La fuente del sistema del teléfono, sin descargas: neutra y nítida en el WebView, deja que el telar ponga el carácter. El peso hace la jerarquía; el monoespaciado aparece únicamente donde hay que leer un comando exacto.

### Hierarchy
- **Display** (600, 30px, 1.05, cifras tabulares): CPU, RAM, GPU y red en la columna lateral; 48px en notebook. El código de emparejamiento usa la misma lógica a 40px/700 con espaciado 0,12em.
- **Headline** (700, 22px): título de emparejar, hora del travesaño (600, tabular), título de la sesión en el panel de notebook. El título de sesión en el detalle va a 20px y el de Átropos a 18px en índigo-texto.
- **Title** (700, 16px): nombre del proyecto bajo cada hilo (variable `--nombre`, 18px en notebook) y nombre de cada desarrollo (600).
- **Body** (400, 15px, 1.35): texto corriente; 17px en notebook. Estados bajo el hilo a 14px (`--estado`, 15px en notebook). Textos explicativos a 32–46ch.
- **Label** (600, 12px, 0,14em): rótulos de métricas («CPU», «RAM»); los rótulos de trama van a 12px/700 en lana (14px en notebook).
- **Mono** (400, 17px, 1.4): el comando completo en Átropos.

### Named Rules
**The Cifra Tabular Rule.** Toda cifra que cambia (métricas, hora, tiempos, discos, código) usa `font-variant-numeric: tabular-nums`, para que no tiemble al actualizarse.

**The Fuente del Sistema Rule.** No se cargan fuentes: el panel vive dentro del APK sin red externa.

## Layout

La base es el teléfono en horizontal (914×411 dp): un travesaño de 48px arriba y debajo la vista activa, sin desplazamiento de página (`body` con `overflow: hidden`; solo las listas internas se desplazan).

- **Inicio (teléfono):** dos columnas, lateral de 252px (métricas en 2×2, discos y seis acciones en 2×3 de 52px empujadas al fondo) y el telar ocupando el resto, con hasta cinco hilos repartidos (`space-evenly`), cada uno de 104–150px de ancho.
- **Inicio (notebook, ≥1200px, 1366×768):** tres columnas: lateral de 280px, telar y un panel de 340px con la sesión que espera y, abajo, «Todas las sesiones». El cuerpo sube a 17px, las cifras a 48px, las acciones a 64–104px de alto en dos columnas, y los hilos a 140–160px.
- **Detalle de sesión:** cabecera de 200px a la izquierda y la lista de subagentes a la derecha, cada fila en grilla de nombre, estado, descripción y tiempo.
- **Átropos:** pantalla completa; a la izquierda una franja de urdimbre de 64px en lana-oscura-2 con el hilo índigo punteado que baja hasta la pesa; a la derecha el cuerpo de la tarjeta, con los botones Denegar y Aprobar separados 48px y de 64px de alto.

El ritmo de espaciado es de 6, 8 y 16px, con 24px para los márgenes de Átropos y 48px como mínimo de toque.

### Named Rules
**The Toque de 48 Rule.** Todo lo que se toca mide al menos 48 dp de alto (pestañas, botones, volver); las acciones, 52px; las decisiones de Átropos, 64px.

## Elevation & Depth

El sistema es plano. La profundidad se cuenta con capas tonales (lana-oscura sobre lana-oscura-2) y con el cruce bajo/sobre de la trama, no con sombras. Hay una sola sombra en todo el panel: la varilla de madera del travesaño, un gradiente de barro claro a barro de 6px con una sombra corta, de la que cuelgan los hilos. Átropos oscurece lo que queda detrás con un velo casi negro.

### Shadow Vocabulary
- **Varilla** (`box-shadow: 0 2px 4px #0008`): solo bajo la barra del travesaño.
- **Velo de Átropos** (`background: #000c` en `::backdrop`): detrás del diálogo de permiso.

### Named Rules
**The Telar Plano Rule.** Ninguna tarjeta, botón ni fila proyecta sombra; se separan con bordes de 1px en línea. La única sombra es la varilla de la que cuelga todo.

## Shapes

Esquinas suavemente redondeadas (10px) en todo contenedor tocable: acciones, botones, filas de subagentes, desarrollos, bloque de comando y aviso. La píldora (999px) se reserva para la marca «Demo». Los bordes son de 1px en línea; el estado activo o de error cambia el color del borde, no su grosor.

Las formas del oficio son parte del sistema: el hilo de 3px, el nudo de atado ovalado de 9×7px en barro claro, la pesa trapezoidal de barro con su agujero, el nudo de remate, las tres hebras abiertas del hilo cortado y el suelo del telar como una línea de 1px. Los íconos son SVG de trazo en línea, 22px (44px grandes), trazo 1,75 con extremos y uniones redondeados, en `currentColor`.

## Components

### Buttons
Directos y planos, de lana sobre lana.
- **Shape:** esquinas suaves (10px), borde de 1px en línea, 48px de alto, 16px de relleno lateral, peso 600, ícono y texto separados 8px.
- **Primary:** fondo lana cruda, texto lana oscura, borde lana cruda («Claude Code» en Desarrollos, Aprobar en Átropos).
- **Hover / Focus:** el borde pasa a tenue al pasar el puntero; el foco es un anillo de 2px en lana cruda con 2px de separación. Transiciones de 200ms en `cubic-bezier(.16, 1, .3, 1)`.
- **Confirmación de riesgo alto:** en el segundo toque, Aprobar pasa a fondo granada-texto con texto lana oscura.
- **Disabled:** opacidad 0,5 y cursor normal (no confundir con el atenuado sin conexión).

### Chips
- **Style:** «Demo» como píldora de 1px en línea, texto tenue de 12px, empujada a la derecha del travesaño.

### Cards / Containers
- **Corner Style:** 10px.
- **Background:** transparentes sobre lana oscura; lana-oscura-2 al presionar.
- **Shadow Strategy:** ninguna (ver Telar Plano).
- **Border:** 1px en línea.
- **Internal Padding:** 8–14px. Las acciones (52px) llevan ícono y texto; activa = borde lana y fondo un punto más claro; error = borde granada y texto granada-texto.

### Navigation
- **Travesaño:** barra de 48px en lana-oscura-2 con marca en versales espaciadas (13px/700, 0,22em), pestañas Inicio / Claude / Desarrollos, «Demo», conexión y hora.
- **Pestañas:** tenue en reposo, lana cruda al estar seleccionadas con un subrayado de 2px en lana; un punto de 9px en índigo-texto avisa que algo espera.
- **Conexión:** punto de 8px en lana (conectada) o granada (caída) más el texto.

### Hilo (Signature Component)
La unidad del sistema: una sesión.
- Cuelga de un nudo de atado en el travesaño; urdimbre de 3px; abajo, la pesa de barro; bajo el suelo del telar, nombre del proyecto, estado y tiempo.
- **Trabajando:** hilo continuo en oro, con una leve tensión (2,4s) que lo ensancha.
- **Espera:** hilo punteado en índigo-texto (9px de trazo, 6px de hueco), pesa índigo, estado en índigo-texto y 600.
- **Terminó:** hilo corto (52%) en gris de hilo, rematado con un nudo del que sigue colgando la pesa.
- **Falló:** hilo corto (60%) en granada que termina cortado en tres hebras abiertas; la pesa cayó y descansa inclinada (−14°) en el suelo del telar.
- Todo estado lleva además su palabra; la forma y el texto lo dicen sin depender del color.

### Trama
Cada subagente es una pasada horizontal de 60px que cruza la urdimbre por debajo (oro-sombra) y por encima (oro), con su rótulo al costado en 12px/700. Se teje de izquierda a derecha en 600ms al aparecer. Hecha: gris de hilo y rótulo tenue. Mal: granada y rótulo granada-texto.

### Átropos
Diálogo de permiso a pantalla completa sobre lana oscura. La franja de urdimbre de la izquierda deja caer el hilo índigo punteado (420ms) hasta la pesa índigo. El cuerpo muestra título en índigo-texto, dónde y qué, el comando completo en un bloque monoespaciado de 17px, el riesgo en granada-texto con ícono de alerta, y Denegar / Aprobar de 64px separados 48px. Entra con un fundido de 260ms.

### Aviso
Mensaje flotante abajo al centro, fondo lana cruda y texto lana oscura, 600, esquinas de 10px.

## Do's and Don'ts

### Do:
- **Do** reservar el oro (#C9A227) para urdimbre viva, trama viva y «corriendo».
- **Do** usar lana cruda (#E8DCC4) para marca, pestaña activa, foco, botón primario y aviso.
- **Do** codificar cada estado de sesión por la forma del hilo (continuo, punteado, corto con nudo y pesa colgando, cortado en tres hebras con la pesa caída) y por una palabra.
- **Do** escribir «falló» y riesgo en granada-texto (#E8836C) y dibujar hilos y bordes de fallo en granada (#D0563F).
- **Do** escribir «te espera» en índigo-texto (#9DB7DA); el índigo #3D5A80 solo pinta la pesa.
- **Do** atenuar el estado sin conexión cambiando colores y desaturando el telar, manteniendo el texto en ≥4,5:1.
- **Do** dibujar íconos como SVG de trazo 1,75 en línea con `currentColor`.
- **Do** mantener toques de 48 dp o más y cifras con `tabular-nums`.
- **Do** apagar toda animación con `prefers-reduced-motion`.

### Don't:
- **Don't** pintar de oro una marca, una pestaña, un foco o un botón.
- **Don't** escribir texto en granada (#D0563F) ni en índigo (#3D5A80): no alcanzan 4,5:1.
- **Don't** atenuar con `opacity` el panel sin conexión.
- **Don't** indicar un estado solo con color.
- **Don't** agregar sombras a tarjetas, botones o filas; la única sombra es la varilla del travesaño.
- **Don't** cargar fuentes web ni recursos de red: el panel vive dentro del APK.
- **Don't** usar el bronce y la sangre de Ares ni la llama violeta de HADES.
