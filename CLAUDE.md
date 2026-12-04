# CLAUDE.md — WeDo (app de tareas compartidas)

**WeDo** — mini app para repartir tareas dentro de un grupo pequeño (casa, familia, un viaje). Se asignan tareas a personas, se ven en una línea de tiempo, se añaden en segundos (texto o voz) y avisan con notificaciones. Usuarios: unas pocas personas conocidas, no público general.

**Principio rector: simple antes que listo.** Nada de abstracciones "por si acaso", ni capas, ni librerías que no resuelvan un problema que ya tengamos. Si dudas entre dos soluciones, la más aburrida.

## Stack

- **Next.js (App Router) + TypeScript estricto + Tailwind CSS.**
- **Supabase**: Postgres, Auth (magic link por email: el correo lleva el enlace **y** un código de 6 dígitos, porque en iOS la PWA instalada no comparte sesión con Safari), Realtime para la lista de tareas, RLS en todas las tablas. Todo el esquema del proyecto vive en un schema propio `tareas` (no en `public`).
- **PWA instalable** (manifest + service worker). No hay app nativa. Debe funcionar instalada en Android (Chrome) e iPhone (Safari → Añadir a pantalla de inicio).
- **Web Push** con VAPID (`web-push` en servidor). En iOS solo funciona con la PWA instalada y el permiso se pide tras un toque del usuario.
- **Drag & drop**: `@dnd-kit` (con soporte táctil: mantener pulsado para arrastrar).
- **Fechas**: `date-fns` + `date-fns-tz`. Zona horaria por defecto `Europe/Madrid`. En BD todo en `timestamptz`.
- **Tests**: Vitest (lógica pura: parser, insights, recurrencias), pgTAP (RLS, en `supabase/tests/`), Playwright (humo e2e a 390×844).
- Gestor de paquetes: pnpm.

No añadir: Redux/Zustand (usar estado de React + Server Actions + Realtime), ORMs (usar el cliente de Supabase con tipos generados), librerías de UI completas (componentes propios con Tailwind), IA para parsear texto (ver "Alta rápida").

## Comandos

```bash
pnpm dev            # Next en local
pnpm lint           # ESLint
pnpm typecheck      # tsc --noEmit
pnpm test           # Vitest
pnpm test:db        # pgTAP (RLS) contra Supabase local
pnpm e2e            # Playwright (build de producción en :3100; necesita Supabase local). Usa su propia copia del seed (usuarios @e2e.test, código TEST-E2E2) y la recrea en cada ejecución: no toca la «Casa» de @wedo.test
pnpm supabase start      # Supabase local (CLI como devDependency; API en :55321, Mailpit en :55324)
pnpm supabase db reset   # aplica migraciones + seed
pnpm env:local      # añade a .env.local lo que falte (Supabase local, CRON_SECRET, VAPID) sin mostrar valores
pnpm cron:local     # activa el reloj de avisos en local (pg_cron → localhost:3000 cada minuto); --off lo para
pnpm gen:types      # supabase gen types → src/lib/database.types.ts
```

Antes de dar algo por terminado: `pnpm lint && pnpm typecheck && pnpm test` en verde. Si tocas la BD, también `pnpm test:db`. Si tocas una pantalla, también `pnpm e2e`.

## Estructura

```
src/
  app/                 # rutas App Router
    (app)/tareas/      # lista por categoría (pantalla principal)
    (app)/timeline/    # vista día / semana
    (app)/resumen/     # recap semanal + insights
    (app)/grupo/       # miembros + categorías
    ajustes/           # ajustes y preferencias de avisos
    api/push/          # suscripción y envío de push
    api/cron/          # recordatorios y resumen diario
  components/          # UI propia (Header, BottomNav, Sheet, Popover, TaskCard, Switch…)
  lib/
    supabase/          # clientes server/browser
    parse/             # parser de alta rápida (texto → tarea)
    insights/          # cálculo de insights (funciones puras)
    push/              # envío web push
supabase/
  migrations/
  seed.sql             # grupo "Casa" con 4 miembros, 5 categorías y tareas de ejemplo
public/
  brand/               # logo en SVG (letras en trazos) — no editar a mano
  icon-192.png, icon-512.png, icon-maskable-512.png, apple-touch-icon.png, favicon.svg, favicon-32.png
docs/
  PROMPT-claude-code.md  # plan por fases
  deploy.md            # pasos para Vercel + Supabase (reloj de avisos, SMTP, VAPID)
  checklist-dispositivos.md  # pruebas a mano en Android e iPhone reales
  design/              # capturas de cada pantalla + fuente del diseño
  brand/               # guía de identidad (PDF), originales PNG y notas de uso de los archivos
```

## Modelo de datos (schema `tareas`)

- `groups` (id, name, invite_code único, created_by)
- `group_members` (group_id, user_id, role: `admin` | `member`, display_name)
- `categories` (id, group_id, name, color: `teal|amber|slate|pink|indigo|lime`, position)
- `tasks` (id, group_id, title, assignee_id, category_id NULL, due_at NULL, all_day, repeat_rule NULL, remind_minutes NULL, done_at NULL, position, created_by, created_at)
- `task_steps` (id, task_id, text, done, position)
- `task_comments` (id, task_id, user_id, body, created_at)
- `notifications` (id, user_id, group_id, type, task_id, payload jsonb, read_at, created_at)
- `push_subscriptions` (id, user_id, endpoint único, p256dh, auth, created_at)
- `notification_prefs` (user_id PK, on_assign, on_remind, on_done, on_comment, daily_digest, default_remind_minutes, quiet_from, quiet_to)

Reglas:
- **RLS**: solo los miembros de un grupo leen y escriben sus datos. Solo los admins borran el grupo o cambian roles. Cada usuario ve solo sus notificaciones, suscripciones y preferencias.
- Si se borra una categoría, sus tareas quedan con `category_id = NULL` ("Sin categoría").
- Una tarea está **vencida** si `done_at IS NULL AND due_at < now()`; una de **todo el día** no vence hasta que acaba su día (Europe/Madrid). La regla vive en `tareas.is_overdue()` (SQL) y en `isOverdue` (`lib/dates`): úsalas, no la reescribas.
- `repeat_rule`: solo `daily | weekly | monthly` (texto simple, sin RRULE). Al completar una tarea que se repite, se crea la siguiente.

## Reglas de UX (vienen del diseño aprobado)

Diseño de referencia: **`docs/design/`** (capturas de las 13 pantallas en `pantallas/`, fuente del diseño en `fuente/`; ver su README). Antes de maquetar una pantalla, abre su captura. Resumen de lo que no se negocia:

- **Barra inferior de 5 huecos**: Tareas · Timeline · **+** (centro) · Resumen · Grupo. No se añaden más pestañas.
- **Cabecera común** en las 4 pestañas: a la izquierda «Nombre del grupo ▾» (abre el cambio de grupo) y el título; a la derecha la campana (abre los avisos en un popover) y el avatar (abre perfil → Ajustes).
- **Segunda fila** con los controles propios de cada pantalla: Mías/Todos + filtros (Tareas), Día/Semana (Timeline), semana anterior/siguiente (Resumen), Miembros/Categorías (Grupo).
- **Regla de color**: el color siempre es la **categoría**. Las personas son siempre **avatares neutros** (inicial sobre `#E9E4F5`). Nunca se mezclan.
- **Tareas**: agrupadas por categoría. Las vencidas van en un bloque rojo arriba del todo. Las hechas, plegadas al final de cada grupo. Se arrastran entre categorías.
- **Timeline**: vista Día (tira de 7 días + línea "ahora") y vista Semana (arrastrar una tarea a otro día cambia la fecha).
- **Filtros**: en un modal (persona, categoría, estado). Los activos se muestran como chips que se quitan con una X.
- **Detalle de tarea**: hoja con título editable, persona, cuándo, categoría, repetir, aviso, pasos, comentarios, «Mover a…» (alternativa accesible al arrastre) y Borrar.
- **Avisos**: popover desde la campana. Las preferencias de avisos viven en Ajustes, con interruptores (`role="switch"`), nunca checkboxes nativos.
- **Accesibilidad**: zonas táctiles ≥ 44 px; `<button>` y `<a>` reales; `aria-label` en los botones que solo tienen icono; contraste AA.

### Tokens

- Fuente única: **Montserrat** (`next/font/google`). Títulos 600–700, texto 400–500; 800 solo en el logo.
- Marca: guía y archivos en `docs/brand/` y `public/brand/` (SVG con las letras convertidas a trazos, iconos PWA en `public/`). Paleta de marca: navy `#172B80`, azul eléctrico `#2475F5`, morado `#7435DC`, lavanda `#A66BEE`.
- **Títulos de pantalla y de sección en navy `#172B80`**; el texto corrido sigue en `#1C1836`.
- El azul eléctrico `#2475F5` es **solo del logo**: no usarlo en botones ni estados de la UI.
- Espacio libre alrededor del logo ≥ el diámetro de una cabeza del símbolo; no estirarlo, inclinarlo, contornearlo ni recolorearlo fuera de sus versiones (color, navy, morado, blanco).
- Fondo `#F7F5FB` · superficie `#FFFFFF` · borde `#E6E2EF` · separador suave `#F0EDF6` · control segmentado `#ECE8F4`.
- Texto `#1C1836` · secundario `#5E5A70` · terciario `#8C879C`.
- **Primario `#7435DC`** (hover/pulsado `#5B21B6`, tinte `#EDE4FC`, tinte suave `#F5EFFE`) · acento cálido `#FFD27A` · peligro/vencida `#B42318` sobre `#FDE7E5`.
- Avatar neutro de persona: fondo `#E9E4F5`, inicial en `#1C1836`.
- Colores de categoría, en pastel (`bg / fg / punto`; el `fg` cumple AA sobre su `bg`):
  menta `#DDF5EC/#0B5C4A/#5CC9A7` · mantequilla `#FFF1CC/#7A4A00/#F5C155` · gris `#E8EBF2/#3A4660/#9AA6BD` · rosa `#FDE2EC/#9B1C4E/#F28AB2` · azul cielo `#DCEEFD/#12507F/#6BB6F0` · lima `#EAF6D3/#3D5F0E/#A6D45C`
  (en BD se guardan como `teal|amber|slate|pink|indigo|lime`).
- Ningún color de categoría usa morado, para que no se confunda con el primario.
- Radios: tarjetas 14–16 px, hojas 28 px arriba, chips en forma de píldora.
- Iconos: SVG de trazo (estilo Lucide, `lucide-react`). Sin emojis en la UI.

## Alta rápida (texto y voz)

- El botón **+** abre una hoja con un campo de texto y un micro dentro. Mantener pulsado el **+** va directo a dictar.
- **Voz**: Web Speech API (`webkitSpeechRecognition`, `lang="es-ES"`). Si no está disponible o falla (comprobarlo en un iPhone con la app instalada), el micro se oculta y queda el texto. No montar transcripción en servidor salvo que se pida.
- **Parser** (`lib/parse`): funciones puras y deterministas, sin IA. De "Patricia pan y fruta mañana 19h" saca:
  - **persona**: coincidencia con los `display_name` del grupo, sin tildes ni mayúsculas;
  - **fecha y hora**: hoy, mañana, pasado, días de la semana, "a las X", "Xh", "por la tarde"…;
  - **aviso**: "avísame media hora antes";
  - **categoría**: palabras clave por categoría + el último uso;
  - **título**: el resto del texto.
- Lo que el parser saca se muestra como chips editables **antes** de crear la tarea. Nunca se crea nada sin confirmación.
- El parser lleva una batería de tests en Vitest con frases reales en español: es lo que más se va a romper.

## Notificaciones

- Tipos: me asignan una tarea · recordatorio antes del vencimiento · alguien completa una tarea (solo si participo) · comentario en mis tareas · resumen diario (9:00).
- Cada notificación se guarda en `notifications` (para el popover) y, si las preferencias lo permiten, se envía por push.
- Respetar el **horario silencioso**: lo que caiga dentro se retrasa hasta que acabe.
- Recordatorios y resumen: un endpoint `api/cron/*` protegido con `CRON_SECRET`, llamado cada minuto (Vercel Cron o pg_cron + pg_net, según dónde se despliegue). Debe ser **idempotente**: marcar lo enviado para no repetir.
- iOS: el permiso solo se pide tras pulsar «Activar avisos», y solo si la app está instalada. Si no lo está, se enseñan los pasos para instalarla.

## Resumen e insights

- Recap de la semana (lunes a domingo, `Europe/Madrid`): hechas/total, por persona, por categoría, lo pendiente y las vencidas.
- **Insights con reglas**, sin IA. Funciones puras en `lib/insights` con tests:
  - una persona con ≥ 2 vencidas o el doble de pendientes que la media → "va cargada" + acción «Repartir»;
  - una categoría cumplida a tiempo ≥ 90 % durante 3 semanas → positivo;
  - un día con ≥ 1,5× la media de tareas → "día más cargado" + acción «Mover alguna»;
  - una categoría con retraso medio ≥ 1 día → sugerir un aviso antes.
- Máximo 4 insights, cada uno con su acción.

## Convenciones

- Server Components por defecto. `"use client"` solo donde hay interacción.
- Mutaciones con **Server Actions** y actualización optimista en el cliente.
- Validación de entrada con `zod` en cada Server Action y endpoint.
- Textos de UI en español, tuteo, frases cortas. Código, nombres y commits en inglés.
- Commits pequeños con Conventional Commits (`feat:`, `fix:`…). No hacer push sin que lo pida.
- Variables de entorno: solo nombres en `.env.example`. **Nunca leer, imprimir ni commitear valores de secretos.**
- Antes de añadir una dependencia: explicar en una línea por qué hace falta y qué alternativa sin dependencia se descartó.
- Al terminar cada fase: resumen corto (qué se hizo, qué se probó, qué queda) y parar para revisión.
