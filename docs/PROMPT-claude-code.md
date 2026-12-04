Vamos a construir **WeDo**, la app de tareas compartidas descrita en CLAUDE.md. Léelo entero antes de empezar: stack, modelo de datos, reglas de UX y convenciones están ahí y son obligatorios. El diseño de cada pantalla está en `docs/design/` (lee su README): en cada fase, abre las capturas de las pantallas que vas a tocar y respétalas.

## Cómo quiero que trabajes

1. **Primero un plan, no código.** Antes de escribir nada, dame:
   - el plan de la fase en curso (archivos que vas a crear o tocar, migraciones, dependencias nuevas con una línea de por qué);
   - las dudas que bloqueen. Para lo que no bloquee, decide tú y dime qué has supuesto.
   Espera a que te dé el OK.
2. **Fase a fase.** No empieces la siguiente hasta que yo revise la actual.
3. **Cada fase termina con:** `pnpm lint && pnpm typecheck && pnpm test` en verde (y `pnpm e2e` si hay pantallas nuevas), y un resumen de 5–10 líneas: qué hay, cómo lo has probado y qué queda pendiente o es frágil.
4. **Nada de sobreingeniería.** Si algo se puede hacer con menos piezas, hazlo con menos. Si propones algo complejo, justifícalo.
5. **Secretos:** trabaja con `.env.example` (solo nombres). No leas ni muestres valores de `.env.local`.

## Fases

**Fase 0 — Base**
Ojo: el repo ya tiene `CLAUDE.md`, `docs/` y `public/` (iconos y marca). `create-next-app` se niega a arrancar en una carpeta con archivos, así que genera el proyecto en una carpeta temporal y mueve su contenido aquí sin pisar `public/`, `docs/` ni `CLAUDE.md`. Inicia git y haz el primer commit al terminar la fase.
Proyecto Next.js + TS estricto + Tailwind + ESLint + Vitest + Playwright. Supabase local con el schema `tareas`. Tokens de diseño en Tailwind (colores, Montserrat con `next/font`, radios de CLAUDE.md). Los archivos de marca ya están en `public/brand/` y los iconos PWA en `public/`: úsalos en el manifest (`theme_color` `#7435DC`) y como favicon. Esqueleto con la cabecera común, la barra inferior de 5 huecos y las 4 pestañas vacías a 390 px. 

**Fase 1 — Datos, auth y grupos**
Migraciones de todas las tablas, RLS y seed (grupo "Casa", 4 miembros, 5 categorías, unas 10 tareas, una de ellas vencida). Login con magic link. Crear grupo, unirse con código, cambiar de grupo desde «Casa ▾». Tests de RLS: alguien de fuera del grupo no puede leer ni escribir nada del grupo.

**Fase 2 — Tareas (pantalla principal)**
Lista por categoría con el bloque de vencidas arriba y las hechas plegadas. Marcar hecha con actualización optimista. Selector Mías/Todos, modal de filtros con chips de filtros activos, y gestor de categorías (crear, renombrar, color, borrar). Arrastrar entre categorías con dnd-kit (pulsación larga en táctil). Realtime: si otro miembro cambia algo, se ve sin recargar.

**Fase 3 — Detalle de tarea**
Hoja de detalle: editar todos los campos, pasos, comentarios, «Mover a…», borrar. Tareas que se repiten (al completarla se crea la siguiente).

**Fase 4 — Alta rápida**
Hoja del botón +: texto + parser + chips editables + confirmar. Antes de la UI, el parser con al menos 25 tests de frases reales en español. Después, la voz con Web Speech API y lo que se hace si no está disponible. Mantener pulsado + → dictar.

**Fase 5 — Timeline**
Vista Día (tira de 7 días, línea "ahora", tareas por hora) y vista Semana (arrastrar a otro día cambia la fecha).

**Fase 6 — Avisos y notificaciones**
Tabla de notificaciones y popover de la campana (aceptar/reasignar en los avisos de asignación). Pantalla de Ajustes con interruptores, aviso por defecto y horario silencioso. Web Push con VAPID. Endpoint de cron idempotente para recordatorios y resumen diario. Flujo iOS: si no está instalada, explicar cómo instalarla; si lo está, pedir el permiso tras un toque.

**Fase 7 — Resumen e insights**
Recap semanal y los 4 insights por reglas de CLAUDE.md como funciones puras con tests, cada uno con su acción.

**Fase 8 — PWA y pulido**
Service worker (cache del shell + modo sin conexión de solo lectura), iconos, pantalla de bienvenida para un grupo nuevo, estados vacíos, revisión de accesibilidad (zonas táctiles, focus, aria) y prueba en Android e iPhone reales con una checklist.

Empieza por la **Fase 0**: dame el plan y espera mi OK.
