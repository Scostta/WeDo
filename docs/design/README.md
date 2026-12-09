# WeDo — diseño de la app

Diseño aprobado de las pantallas móviles (390×844). Es la referencia visual para implementar; las reglas que no se negocian están en `CLAUDE.md` (sección "Reglas de UX" y "Tokens").

- `00-vista-general.png` — todas las pantallas de un vistazo.
- `pantallas/` — una captura por pantalla:
  | Archivo | Pantalla | Fase |
  |---|---|---|
  | 01-tareas | Lista por categoría, vencidas arriba, Mías/Todos, filtros | 2 |
  | 02-timeline | Vista Día (tira de 7 días, línea "ahora"); también hay vista Semana | 5 |
  | 03-voz | Dictado: transcripción + lo que se ha entendido | 4 |
  | 04-resumen | Recap semanal, por persona, por categoría, pendientes, insights | 7 |
  | 05-avisos-modal | Popover de la campana | 6 |
  | 06-categorias-modal | Crear / renombrar / color / borrar categorías | 2 |
  | 07-filtros-modal | Persona, categoría, estado | 2 |
  | 08-ajustes | Interruptores de avisos, recordatorio por defecto, no molestar | 6 |
  | 09-grupo | Premios (por defecto) / Miembros / Categorías | 1–2, P3 |
  | 10-nueva-tarea | Hoja del botón +: texto, micro, chips editables | 4 |
  | 11-detalle-tarea | Campos, pasos, comentarios, mover, borrar | 3 |
  | 12-perfil-modal | Menú del avatar → Ajustes | 1 |
  | 13-cambiar-grupo-modal | Popover de «Casa ▾» | 1 |
  | 14-premio-editor-modal | Proponer / editar premio | P3 |
  | 15-canjear-modal | Confirmar el canje de un premio | P3 |
  | 16-carga | Pantalla de carga (último fotograma; la animación está en `carga/`) | — |
  Los modales (05, 06, 07, 12, 13, 14, 15) se ven sobre un fondo oscurecido; en la app van encima de la pantalla desde la que se abren.
- `carga/` — la animación de la pantalla de carga lista para copiar (`wedo-carga.html`) y cómo montarla (`README.md`).
- `fuente/` — el código fuente del diseño (`*.dc.html`, formato del editor de diseño de Claude) y `canvas.json`. No es código de producción: úsalo para leer medidas, colores, textos y estados exactos cuando la captura no baste. La lógica de cada pantalla (datos de ejemplo, estados) está en el `<script>` final de cada archivo.

Premios y puntos: ver `docs/premios.md` (las fases P1–P4). La píldora ⭐ de la cabecera y de las tareas sale en 01, 02, 04 y 09.

Las capturas usan datos de ejemplo. El diseño vivo está en el lienzo «App de tareas compartidas» en Claude; si se cambia allí, hay que volver a exportar esta carpeta.
