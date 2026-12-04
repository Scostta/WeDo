# WeDo — archivos de marca

Logos en `public/brand/`, iconos de la PWA y favicon en `public/`. Originales de la guía en esta carpeta.

- `public/brand/wedo-logo.svg` — principal con lema · `wedo-logo-horizontal.svg` · `wedo-logo-compacto.svg`
- `public/brand/wedo-logo-navy.svg`, `wedo-logo-morado.svg` — monocromos · `wedo-logo-blanco.svg` — para fondos oscuros
- `public/brand/wedo-simbolo.svg` — solo el símbolo · `public/brand/wedo-icono-app.svg` — icono con degradado
- `public/favicon.svg` + `public/favicon-32.png`
- `public/icon-192.png`, `public/icon-512.png` — manifest (`purpose: "any"`)
- `public/icon-maskable-512.png` — manifest (`purpose: "maskable"`, Android recorta en círculo o en squircle)
- `public/apple-touch-icon.png` (180×180, sin esquinas: iOS las redondea)

Las letras están convertidas a trazos (Montserrat 800/500), así que los SVG no dependen de tener la fuente instalada.

Manifest:
```json
"icons": [
  { "src": "/icon-192.png", "sizes": "192x192", "type": "image/png", "purpose": "any" },
  { "src": "/icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any" },
  { "src": "/icon-maskable-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable" }
],
"theme_color": "#7435DC",
"background_color": "#F7F5FB"
```
