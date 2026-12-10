# CLAUDE.md — WeDo (app de tareas compartidas)

**WeDo** — mini app para repartir tareas dentro de un grupo pequeño (casa, familia, un viaje). Se asignan tareas a personas, se ven en una línea de tiempo, se añaden en segundos (texto o voz) y avisan con notificaciones. Usuarios: unas pocas personas conocidas, no público general.

**Principio rector: simple antes que listo.** Nada de abstracciones "por si acaso", ni capas, ni librerías que no resuelvan un problema que ya tengamos. Si dudas entre dos soluciones, la más aburrida.

## Stack

- **Next.js (App Router) + TypeScript estricto + Tailwind CSS.**
- **PocketBase** (0.40.6, en el VPS; ver `../backend-vps/proyectos/wedo.md`): colecciones con **reglas de API** (lo que antes era RLS). Realtime (SSE) para refrescar pantallas. El esquema vive en `pb/pb_migrations/` y los hooks en `pb/pb_hooks/`. La sesión es el token de PocketBase en una cookie httpOnly.
- **Sin email ni contraseñas (como Tricount)**: cada participante es un usuario de PocketBase desde que alguien lo añade (email inventado `…@invitado.wedo.invalid`, nunca se usa). Se entra **creando un grupo**, con el **enlace del grupo** (`/unirse/CASA-4KQ7`: «¿Quién eres?», solo participantes libres, `joined_at` vacío) o con un **código de dispositivo** (Cuenta › «Abrir en otro dispositivo»: QR/enlace/código de 8 caracteres, un uso, 10 min). Si alguien que ya tiene sesión elige un participante, se **fusiona** con él dentro de ese grupo. «Ha cambiado de móvil» (Grupo › Miembros) libera a alguien **solo en ese grupo**. En iOS la PWA instalada no comparte sesión con Safari: tras unirse en Safari, `/listo` enseña a instalar y da un código para la app. Todo esto lo hacen las rutas `/api/wedo/*` de `pb/pb_hooks` (en transacción, solo superusuario).
- **Cuenta de servicio** (`PB_SERVICE_TOKEN`, un superusuario de PocketBase, solo en servidor): solo para lo que una persona no puede hacer con sus permisos (crear grupo y participantes, unirse por enlace, sesiones, códigos de dispositivo, escribir notificaciones, el reloj de cada minuto), y siempre después de comprobar quién es con `getUser()` / `optionalUser()` (o con el enlace del grupo, que da acceso por sí mismo).
- **PWA instalable** (manifest + service worker). No hay app nativa. Debe funcionar instalada en Android (Chrome) e iPhone (Safari → Añadir a pantalla de inicio).
- **Web Push** con VAPID (`web-push` en servidor). En iOS solo funciona con la PWA instalada y el permiso se pide tras un toque del usuario.
- **Drag & drop**: `@dnd-kit` (con soporte táctil: mantener pulsado para arrastrar).
- **Fechas**: `date-fns` + `date-fns-tz`. Zona horaria por defecto `Europe/Madrid`. En BD todo en UTC (campos `date` de PocketBase; vacío = sin fecha). Las conversiones viven en `lib/pb/convert.ts`.
- **Tests**: Vitest (lógica pura: parser, insights, recurrencias, avisos), Vitest contra PocketBase local (reglas de API y hooks, en `pb/tests/`), Playwright (humo e2e a 390×844).
- Gestor de paquetes: pnpm.

No añadir: Redux/Zustand (usar estado de React + Server Actions + Realtime), ORMs (usar el SDK `pocketbase` con los tipos de `lib/pb/types.ts`), librerías de UI completas (componentes propios con Tailwind), IA para parsear texto (ver "Alta rápida").

## Comandos

```bash
pnpm dev            # Next en local
pnpm lint           # ESLint
pnpm typecheck      # tsc --noEmit
pnpm test           # Vitest
pnpm test:db        # reglas de API y hooks contra el PocketBase local (crea y borra sus propios datos)
pnpm e2e            # Playwright (build de producción en :3100; necesita el PocketBase local). Usa su propia copia del seed (usuarios @e2e.test, código TEST-E2E2; los que crea la app, @invitado.e2e.test) y la recrea en cada ejecución: no toca la «Casa» de @wedo.test. Corre con un reloj virtual (hoy a las 12:00 en Madrid, `e2e/clock.cjs`): no depende de la hora real; los specs importan `test` de `e2e/test.ts`
pnpm pb:start       # PocketBase local 0.40.6 (Docker; API en :8099, panel en :8099/_/)
pnpm pb:setup       # cuenta de servicio, .env.local (sin mostrar valores) y «Casa» de ejemplo si no existe; --reset-casa repone sus tareas
pnpm pb:entrar marcos  # enlace de un uso (10 min) para entrar a mano como alguien de la «Casa» local
pnpm cron:local     # activa el reloj de avisos en local (hook de PocketBase → localhost:3000 cada minuto); --off lo para
```

Antes de dar algo por terminado: `pnpm lint && pnpm typecheck && pnpm test` en verde. Si tocas la BD, también `pnpm test:db`. Si tocas una pantalla, también `pnpm e2e`.

## Estructura

```
src/
  app/                 # rutas App Router
    bienvenida/        # sin sesión: «Crear un grupo» o código de otro dispositivo
    grupos/            # lista de mis grupos (como Tricount); grupos/nuevo crea uno (sin cuenta) y lo comparte (enlace, WhatsApp, email, QR)
    unirse/[code]/     # enlace del grupo: «¿Quién eres?»
    dispositivo/[code]/ listo/  # abrir la cuenta en otro dispositivo; tras unirse (pasos de instalar en iPhone)
    [grupo]/tareas/    # dentro de un grupo, el grupo va en la URL (/<id>/tareas): lista por categoría
    [grupo]/timeline/  # vista día / semana
    [grupo]/resumen/   # recap semanal + insights
    [grupo]/grupo/     # nombre e icono, miembros + categorías
    ajustes/           # avisos: los de este dispositivo y qué me avisa
    cuenta/            # «Tu cuenta» del menú de perfil: foto, abrir en otro dispositivo, conectar con Claude
    ayuda/             # preguntas frecuentes (su propia página, desde el menú de perfil)
    api/push/          # suscripción y envío de push
    api/cron/          # recordatorios y resumen diario
    api/mcp/           # conector de Claude (MCP); su OAuth en oauth/ y .well-known/
  components/          # UI propia (Header, BottomNav, Sheet, Popover, TaskCard, Switch…)
  lib/
    pb/                # clientes de PocketBase, sesión, tipos de registros y conversiones
    parse/             # parser de alta rápida (texto → tarea)
    insights/          # cálculo de insights (funciones puras)
    push/              # envío web push
    core/              # lógica de tareas común a Server Actions y MCP (recibe quién actúa)
    oauth/             # servidor OAuth 2.1 propio del conector
    mcp/               # herramientas del MCP
pb/
  pb_migrations/       # esquema: colecciones y reglas de API (se despliega tal cual al VPS)
  pb_hooks/            # validación de tareas, rutas de participantes y sesiones (/api/wedo/*) y el reloj
  seed.mjs             # grupo "Casa" con 4 miembros, 5 categorías y tareas de ejemplo
  tests/               # reglas de API (pnpm test:db)
public/
  brand/               # logo en SVG (letras en trazos) — no editar a mano
  icon-192.png, icon-512.png, icon-maskable-512.png, apple-touch-icon.png, favicon.svg, favicon-32.png
docs/
  PROMPT-claude-code.md  # plan por fases
  deploy.md            # pasos para Vercel + PocketBase en el VPS (reloj de avisos, VAPID)
  checklist-dispositivos.md  # pruebas a mano en Android e iPhone reales
  design/              # capturas de cada pantalla + fuente del diseño
  brand/               # guía de identidad (PDF), originales PNG y notas de uso de los archivos
```

## Modelo de datos (colecciones de PocketBase)

- `users` (colección de auth de PocketBase; email inventado, sin login propio: las sesiones las da la cuenta de servicio; `avatar`: la foto de perfil, una para todos sus grupos). Las cuentas antiguas con email real siguen funcionando con su sesión. Ves tu cuenta y la de quien comparte grupo contigo (el email, nunca); cada uno cambia solo su `avatar` y nada más del registro.
- `groups` (name, icon: un emoji (`isEmoji` en `lib/group-icons.ts`) o vacío = la inicial, invite_code único: va en el enlace `/unirse/…`, created_by). Cualquier miembro cambia nombre e icono; el código y el creador, nadie.
- `group_members` (group, user, role: `admin` | `member`, display_name, joined_at: vacío = participante libre que aún no ha entrado; nombres únicos en el grupo sin tildes ni mayúsculas)
- `device_links` (user, code_hash = sha256 del código, used_at, created): códigos de un uso para abrir la cuenta en otro dispositivo; caducan a los 10 min de `created` (reloj de PocketBase). Sin acceso por API.
- `categories` (group, name, color: uno de los 12 de `CATEGORY_COLORS` en `lib/colors.ts`, position)
- `tasks` (group, title, assignee vacío = sin asignar, category vacía = sin categoría, due_at vacío, all_day, repeat_rule vacío, remind_minutes (-1 = sin aviso), done_at vacío, position, created_by, repeat_of, created)
- `task_steps` (task, text, done, position)
- `task_comments` (task, user, body, created)
- `notifications` (user, group, type, task, payload json, read_at, responded_at, pushed_at, dedupe_key único si no está vacío, created)
- `push_subscriptions` (user, endpoint único, p256dh, auth)
- `notification_prefs` (user único, on_assign, on_remind, on_done, on_comment, daily_digest, default_remind_minutes (-1 = sin aviso), quiet_from, quiet_to)
- `app_config` (key, value): ajustes del servidor que leen los hooks (URL y secreto del reloj). Sin acceso por API.
- `oauth_clients` (client_id, client_name, redirect_uris), `oauth_codes` (code_hash, user, client_id, redirect_uri, code_challenge, scope, resource, expires_at a los 5 min, used_at) y `oauth_tokens` (una fila por conexión: user, client_id, client_name, access_hash 1 h, refresh_hash 60 días que rota, last_used_at, revoked_at): el conector de Claude. Solo se guardan hashes. Sin acceso por API (rutas `/api/wedo/oauth/*` y cuenta de servicio).

Reglas:
- **Reglas de API**: solo los miembros de un grupo leen y escriben sus datos. Grupos y membresías los crea la cuenta de servicio. Cada usuario ve solo sus notificaciones, suscripciones y preferencias. El hook de `tasks` exige que la persona asignada sea del grupo y que la categoría sea del mismo grupo.
- Si se borra una categoría, sus tareas quedan con `category` vacía ("Sin categoría").
- Una tarea puede quedarse **sin asignar** (`assignee` vacío; en la app `assigneeId: null`): avatar discontinuo con icono de persona, opción «Sin asignar» al final de «Asignada a» y en Filtros › Persona. Quien la completa **se la queda** (hook de `tasks`) y se lleva sus puntos. No avisa a nadie al crearla; sus recordatorios van a quien la creó y no cuenta en el resumen diario de nadie.
- Una tarea está **vencida** si no está hecha y `due_at` ya pasó; una de **todo el día** no vence hasta que acaba su día (Europe/Madrid). La regla vive en `isOverdue` (`lib/dates`): úsala, no la reescribas.
- `repeat_rule`: solo `daily | weekly | monthly` (texto simple, sin RRULE). Al completar una tarea que se repite, se crea la siguiente.
- **Premios y puntos**: especificación completa en `docs/premios.md` (colecciones `rewards`, `point_events`, `reward_redemptions`; `tasks.points`, `groups.confirm_points`). El saldo es la suma de `point_events` y solo lo escriben hooks y rutas.

## Reglas de UX (vienen del diseño aprobado)

Diseño de referencia: **`docs/design/`** (capturas de las 15 pantallas en `pantallas/`, fuente del diseño en `fuente/`; ver su README). Antes de maquetar una pantalla, abre su captura. Resumen de lo que no se negocia:

- **Barra inferior de 5 huecos**: Tareas · Timeline · **+** (centro) · Resumen · Grupo. No se añaden más pestañas.
- **Grupos como en Tricount**: `/grupos` es la lista; dentro de un grupo todo cuelga de `/<id del grupo>/…` (nada de «grupo activo» en cookie: la cookie `wedo_group` solo recuerda el último abierto, y `/` —el icono de la app— lleva ahí). **Atrás siempre vuelve a la lista**: la flecha de la cabecera, las pestañas navegan con `replace` y, si se aterriza directo en un grupo, `lib/history.ts` mete `/grupos` debajo. Las Server Actions de un grupo reciben su `groupId` y comprueban que soy miembro (`getActiveGroup(groupId)`); en el cliente, `useGroupId()`/`useGroupHref()` (`lib/use-group.ts`).
- **Ajustes del grupo** (hoja): con el ⚙ junto a Miembros/Categorías en Grupo, o manteniendo pulsado (clic derecho en ordenador) un grupo en `/grupos`. Nombre e icono (cualquier miembro) y **Borrar el grupo** (solo un admin, escribiendo su nombre; se borra para todos). No hay «salir del grupo».
- **Admins**: quien crea el grupo es admin. En Grupo › Miembros, un admin puede **hacer admin** (o quitárselo) a otro miembro que ya ha entrado; nadie se lo quita a sí mismo, así que siempre queda al menos uno.
- **Icono del grupo**: un **emoji** elegido con el teclado del móvil, como en WhatsApp: el cuadrado pequeño junto al nombre (en los ajustes del grupo y al crearlo) es un campo que solo acepta un emoji; vacío = la inicial. El color de fondo sale del id del grupo (`groupColor`).
- **Cabecera común** en las 4 pestañas: a la izquierda «‹ [icono] Nombre del grupo» (vuelve a `/grupos`) y el título; a la derecha la píldora ⭐ con tu saldo de puntos (lleva a Grupo › Premios), la campana (abre los avisos en un popover) y el avatar (abre perfil → Ajustes).
- **Segunda fila** con los controles propios de cada pantalla: Mías/Todos + filtros (Tareas), Día/Semana (Timeline), semana anterior/siguiente (Resumen), Miembros/Categorías/Premios (Grupo, se abre en Premios).
- **Regla de color**: el color siempre es la **categoría**. Las personas son su **foto de perfil** o un **avatar neutro** (inicial sobre `#E9E4F5`), nunca un color de categoría. Nunca se mezclan.
- **Foto de perfil**: Cuenta (menú de perfil › «Tu cuenta») › «Poner foto» (el móvil ofrece cámara o galería). El navegador la recorta en cuadrado y la reduce a 256 px JPEG (`lib/photo.ts`; así se van también los datos EXIF, como la ubicación) antes de la Server Action. Se ve en todos los `<Avatar>` de personas (`photo`).
- **Tareas**: agrupadas por categoría. Las vencidas van en un bloque rojo arriba del todo. Las hechas, plegadas al final de cada grupo. Se arrastran entre categorías.
- **Timeline**: vista Día (tira de 7 días + línea "ahora") y vista Semana (arrastrar una tarea a otro día cambia la fecha).
- **Filtros**: en un modal (persona, categoría, estado). Los activos se muestran como chips que se quitan con una X.
- **Detalle de tarea**: hoja con título editable, persona, cuándo, categoría, repetir, aviso, pasos, comentarios, «Mover a…» (alternativa accesible al arrastre) y Borrar.
- **Avisos**: popover desde la campana. Las preferencias de avisos viven en Ajustes, con interruptores (`role="switch"`), nunca checkboxes nativos.
- **Pantalla de carga**: diseñada en `docs/design/carga`, pero **quitada de momento** (2026-12-09): en la web instalada Android ya enseña su propio arranque (icono sobre el color de fondo del manifest) y luego se veía la animación, con salto. Queda para cuando haya app nativa, donde el arranque se controla y la animación puede empezar desde él.
- **Sin conexión**: el service worker manda las pantallas que no puede abrir a `public/offline.html` (HTML suelto, sin el JS de la app) con `?desde=`, y al volver la red regresa sola.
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
  menta `#DDF5EC/#0B5C4A/#5CC9A7` · mantequilla `#FFF1CC/#7A4A00/#F5C155` · gris `#E8EBF2/#3A4660/#9AA6BD` · rosa `#FDE2EC/#9B1C4E/#F28AB2` · azul cielo `#DCEEFD/#12507F/#6BB6F0` · lima `#EAF6D3/#3D5F0E/#A6D45C` · melocotón `#FFE5D3/#8A3A0A/#F79A5B` · turquesa `#D3F2F5/#0A5560/#45C1CE` · verde `#DCF1DE/#1C5B2B/#5FB574` · arena `#F3EADC/#5E4524/#D3B381` · cacao `#EFE2DA/#5C3523/#A97A62` · oliva `#EDEED3/#4C4F0E/#B4B652`
  (en BD se guardan como `teal|amber|slate|pink|indigo|lime|orange|cyan|green|sand|brown|olive`; la lista vive en `lib/colors.ts` y en la migración de `categories.color`: si cambia, las dos).
- Una categoría nueva recibe un color al azar entre los menos usados del grupo (`pickCategoryColor`). Se puede crear desde el selector de categoría de la tarea (alta rápida y detalle) y su color se elige en Grupo › Categorías.
- Ningún color de categoría usa morado (se confundiría con el primario) ni rojo (se confundiría con vencida).
- Radios: tarjetas 14–16 px, hojas 28 px arriba, chips en forma de píldora.
- Iconos: SVG de trazo (estilo Lucide, `lucide-react`). Sin emojis en la UI, salvo el icono de cada grupo (lo elige el grupo, ver arriba).

## Alta rápida (texto y voz)

- El botón **+** abre una hoja con un campo de texto y un micro dentro. Mantener pulsado el **+** va directo a dictar.
- **Voz**: Web Speech API (`webkitSpeechRecognition`, `lang="es-ES"`). Si no está disponible o falla (comprobarlo en un iPhone con la app instalada), el micro se oculta y queda el texto. No montar transcripción en servidor salvo que se pida.
- **Parser** (`lib/parse`): funciones puras y deterministas, sin IA. De "Patricia pan y fruta mañana 19h" saca:
  - **persona**: coincidencia con los `display_name` del grupo, sin tildes ni mayúsculas; «sin asignar», «quien pueda» o «cualquiera» la dejan sin nadie; si no nombra a nadie, para mí;
  - **fecha y hora**: hoy, mañana, pasado, días de la semana, "a las X", "Xh", "por la tarde"…;
  - **aviso**: "avísame media hora antes";
  - **categoría**: palabras clave por categoría + el último uso;
  - **título**: el resto del texto.
- Lo que el parser saca se muestra como chips editables **antes** de crear la tarea. Nunca se crea nada sin confirmación.
- El parser lleva una batería de tests en Vitest con frases reales en español: es lo que más se va a romper.

## Notificaciones

- Tipos: me asignan una tarea · recordatorio antes del vencimiento · alguien completa una tarea (solo si participo) · comentario en mis tareas · resumen diario (9:00).
- Cada notificación se guarda en `notifications` (para el popover) y, si las preferencias lo permiten, se envía por push.
- Los participantes libres (`joined_at` vacío) no reciben recordatorios ni resumen diario; los avisos de «te asignan» sí se guardan y los ven al entrar.
- Respetar el **horario silencioso**: lo que caiga dentro se retrasa hasta que acabe.
- Recordatorios y resumen: un endpoint `api/cron/*` protegido con `CRON_SECRET`, llamado cada minuto (un `cronAdd` de PocketBase en `pb/pb_hooks` lo llama; Vercel Cron no da cada minuto en el plan gratuito). Debe ser **idempotente**: marcar lo enviado para no repetir.
- iOS: el permiso solo se pide tras pulsar «Activar avisos», y solo si la app está instalada. Si no lo está, se enseñan los pasos para instalarla.

## Resumen e insights

- Recap de la semana (lunes a domingo, `Europe/Madrid`): hechas/total, por persona, por categoría, lo pendiente y las vencidas.
- **Insights con reglas**, sin IA. Funciones puras en `lib/insights` con tests:
  - una persona con ≥ 2 vencidas o el doble de pendientes que la media → "va cargada" + acción «Repartir»;
  - una categoría cumplida a tiempo ≥ 90 % durante 3 semanas → positivo;
  - un día con ≥ 1,5× la media de tareas → "día más cargado" + acción «Mover alguna»;
  - una categoría con retraso medio ≥ 1 día → sugerir un aviso antes.
- Máximo 4 insights, cada uno con su acción.

## Conector de Claude (MCP)

- `/api/mcp`: servidor MCP (`@modelcontextprotocol/sdk`, Streamable HTTP sin sesiones). Sin token válido, `401` con `WWW-Authenticate: Bearer resource_metadata=…`. Con token, actúa como esa persona (sesión de PocketBase suya): las reglas de API siguen mandando.
- **WeDo es su propio servidor OAuth 2.1** (sin librería): `/.well-known/oauth-protected-resource` y `oauth-authorization-server`, clientes por documento CIMD (solo de claude.ai / claude.com / anthropic.com) o registro dinámico (`/oauth/register`), `/oauth/authorize` (permiso; sin sesión pide un código de dispositivo), `/oauth/token` (PKCE S256, el código vale una vez, el refresh rota), `/oauth/revoke`.
- Herramientas: leer (grupos, tareas, una tarea, resumen semanal, mis puntos y premios; marcadas de solo lectura) y hacer (crear desde una frase con el parser, completar/desmarcar, cambiar, comentar). **No** borran tareas, canjean premios ni tocan miembros o grupos.
- Lo que hacen pasa por `lib/core/tasks.ts`, lo mismo que la app: siguiente repetición, avisos y puntos se comportan igual. No dupliques esa lógica.
- Cuenta › «Conectar con Claude»: la dirección para Claude, las apps conectadas y «Desconectar».

## Convenciones

- Server Components por defecto. `"use client"` solo donde hay interacción.
- Mutaciones con **Server Actions** y actualización optimista en el cliente.
- Validación de entrada con `zod` en cada Server Action y endpoint.
- Textos de UI en español, tuteo, frases cortas. Código, nombres y commits en inglés.
- Commits pequeños con Conventional Commits (`feat:`, `fix:`…). No hacer push sin que lo pida.
- Variables de entorno: solo nombres en `.env.example`. **Nunca leer, imprimir ni commitear valores de secretos.**
- Antes de añadir una dependencia: explicar en una línea por qué hace falta y qué alternativa sin dependencia se descartó.
- Al terminar cada fase: resumen corto (qué se hizo, qué se probó, qué queda) y parar para revisión.
