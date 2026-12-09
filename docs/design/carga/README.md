# Pantalla de carga

`wedo-carga.html` es la animación de carga de WeDo, lista para copiar: SVG del símbolo y CSS puro, sin librerías ni JavaScript. Ábrela en el navegador para verla. La versión del lienzo de diseño (`../fuente/Carga.dc.html`) va en bucle solo para poder verla; esta se reproduce **una vez**.

## Cómo es
- Dura unos 1,5 s: cabezas (con rebote) → cuerpo azul → cuerpo morado → rombo navy donde se cruzan → chispa → «WeDo».
- Al terminar, la chispa late suavemente (1,2 s) hasta que la app quita el loader.
- Fondo `#F7F5FB`: el mismo `background_color` del manifest, para que el paso desde el splash de Android no dé un salto de color.
- Con `prefers-reduced-motion: reduce` se ve el logo quieto.
- Accesible: `role="status"` con `aria-label="Cargando WeDo"`; el SVG va con `aria-hidden`.

## Cómo montarla en la app
- Componente `WedoLoader` (Server Component, sin `"use client"`) con este SVG y este CSS (en `globals.css` o un CSS module). El nombre «WeDo» en Montserrat 800, con `next/font`.
- Debe estar en el **HTML inicial** (en el layout raíz) para que se vea antes de que cargue el JS; si solo se monta desde el cliente, se ve una pantalla vacía primero.
- Se quita cuando la primera pantalla tiene sus datos: añadir `wd-loader--done` (fundido de 200 ms) y desmontarla al acabar la transición.
- Que se vea al menos ~600 ms, aunque los datos lleguen antes, para que la animación no se corte a medias; y como mucho lo que tarde la carga real (no esperar a que acabe la animación si los datos ya están y han pasado los 600 ms).
- Solo en el arranque en frío: no al navegar entre pestañas (para eso, los esqueletos de cada pantalla).
- El `id` de la máscara (`wd-left`) tiene que ser único en la página.
