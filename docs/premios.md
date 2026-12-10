# Premios y puntos — especificación

Cada tarea hecha da **puntos** a quien la hace. Cada grupo tiene un **catálogo de premios** (como las categorías) con un precio en puntos. Cuando alguien tiene puntos suficientes, **canjea** un premio, el grupo recibe un aviso y alguien lo marca como **entregado**.

Diseño: `docs/design/pantallas/` → 01 (⭐ en tarjetas y saldo en cabecera), 04 (tarjeta de puntos en Resumen), 05 (aviso de canje), 09 (Grupo › Premios), 10 (chip de puntos en Nueva tarea), 11 (Puntos en Detalle), 14 (proponer/editar premio), 15 (canjear).

## Decisiones (no se negocian)

- **Puntos por tarea**: 1 (normal, por defecto), 3 (grande) o 5 (muy grande). Se eligen al crear la tarea o en el detalle.
- Los puntos van a la persona **asignada**; si la tarea no tiene asignada, a quien la marca como hecha. Desmarcarla los resta.
- **Saldo por grupo**: los puntos de «Casa» no sirven en «Familia».
- **Puntos visibles para el grupo, sin ranking**: en Resumen › «Por persona» cada miembro ve los puntos de la semana de todos, en el orden fijo de los miembros (nunca ordenado por puntos, sin podio ni medallas). El saldo y los canjes de cada uno se ven en Grupo › Premios solo para uno mismo.
- **Catálogo por grupo**. Cualquiera puede **proponer** un premio. El **precio** solo lo cambia quien lo propuso o un admin, y el cambio avisa al grupo. Borrar: quien lo propuso o un admin.
- Un premio puede ser **para todos** o **solo para** una persona, y **repetible** o de **una vez** (al canjearlo se archiva).
- **Confirmación opcional** (ajuste del grupo, apagado por defecto): si está encendida, los puntos de una tarea no se suman hasta que otra persona del grupo la confirma.

## Modelo de datos (PocketBase)

Campos nuevos:
- `tasks.points` (number, entero, solo 1 | 3 | 5; por defecto 1).
- `groups.confirm_points` (bool, por defecto false).
- `notification_prefs.on_rewards` (bool, por defecto true).

Colecciones nuevas:
- `rewards`: group, title (1–60), cost (entero 5–100, múltiplo de 5), only_for (relation users, vacío = todos; debe ser miembro del grupo), repeatable (bool), color (uno de `CATEGORY_COLORS`), created_by, archived (bool), created, updated.
  - list/view: miembros del grupo. create: miembro y `created_by = @request.auth.id`. update/delete: miembro; el hook exige quien lo creó o admin para cambiar `cost` o borrar, y que `group` y `created_by` no cambien.
- `point_events` (registro de movimientos, nunca se edita): group, user, delta (entero, puede ser negativo), reason (`task_done` | `task_undone` | `redeem` | `redeem_cancel` | `adjust`), task (opcional), redemption (opcional), created.
  - list/view: **miembros del grupo** (para los puntos de la semana de cada persona en el Resumen). create/update/delete: `null` (solo hooks y rutas). El saldo es `SUM(delta)` del usuario en ese grupo.
- `reward_redemptions`: group, reward, user, title y cost (copiados al canjear, por si el premio cambia), status (`pending` | `delivered` | `cancelled`), delivered_by, delivered_at, created.
  - list/view: miembros del grupo. create/update/delete: `null` (solo rutas).

## Reglas de negocio (hooks y rutas en `pb/pb_hooks`)

- **Tarea completada** (`done_at` pasa de vacío a fecha): si `confirm_points` está apagado, crea `point_events` +points para la persona asignada. Una tarea sin asignar pasa a ser de quien la marca (el hook rellena `assignee`) y los puntos son suyos. Si está encendido, no suma nada y avisa al resto para confirmar (ver abajo).
- **Tarea desmarcada**: crea un movimiento negativo que compense **exactamente** lo que sumó esa tarea (suma de sus eventos), nunca más.
- Con la tarea hecha **no se pueden cambiar** `points` ni `assignee` (el hook lo rechaza; para cambiarlos, desmárcala).
- Cada repetición de una tarea recurrente es su propio registro: suma por separado.
- Borrar una tarea hecha **no** quita puntos (los eventos se quedan, con `task` vacío).
- `POST /api/wedo/rewards/{id}/redeem` — en una transacción: miembro del grupo, premio no archivado, `only_for` vacío o él mismo, **saldo ≥ cost calculado dentro de la transacción**. Crea la redemption (`pending`), el evento −cost, archiva el premio si no es repetible y avisa al resto del grupo (`reward_redeemed`). Dos toques seguidos no pueden canjear dos veces si no hay saldo.
- `POST /api/wedo/redemptions/{id}/deliver` — otra persona del grupo (no quien lo canjeó): `pending` → `delivered`, avisa a quien lo canjeó (`reward_delivered`).
- `POST /api/wedo/redemptions/{id}/cancel` — quien lo canjeó, solo si está `pending`: devuelve los puntos (`redeem_cancel`) y desarchiva el premio si hacía falta.
- **Cambio de precio** de un premio: aviso `reward_price_changed` al grupo, con el precio antiguo y el nuevo.
- **Confirmación** (si `confirm_points`): `POST /api/wedo/tasks/{id}/confirm`, otra persona del grupo, una sola vez por tarea → crea el evento +points.
- Avisos nuevos (`notifications.type`): `reward_redeemed`, `reward_delivered`, `reward_price_changed`, `points_to_confirm`. Respetan `on_rewards` y el horario silencioso, con `dedupe_key`.

## UI

- **Cabecera** (las 4 pestañas): píldora ámbar «⭐ saldo» antes de la campana → lleva a Grupo › Premios.
- **Tarjeta de tarea**: píldora «⭐ N» en la línea de metadatos.
- **Al completar**: toast «⭐ +N para ti / para Patricia» encima de la barra inferior (2,5 s, `role="status"`).
- **Detalle**: fila «Puntos» con 1 / 3 / 5 (desactivada si la tarea está hecha).
- **Nueva tarea**: chip «⭐ 1 punto» editable. El parser entiende «3 puntos», «vale 5», «tarea grande» (= 3).
- **Grupo › Premios** (pestaña por defecto de Grupo): tarjeta de saldo, «Por entregar», lista de premios (precio, para quién, repetible, barra de progreso hacia el precio, «Te faltan N» / «Canjear»), «Proponer premio» y el interruptor «Confirmar tareas antes de dar puntos» (solo lo cambian admins).
- **Proponer/editar premio**: hoja con título, precio, para quién, repetible, color y borrar.
  - **Precio con slider** (`<input type="range">` de 5 a 100, `step` 5, morado `#7435DC`) con el número grande al lado («⭐ 15»), que se actualiza al moverlo, y `aria-valuetext` «15 puntos».
  - Debajo, la **equivalencia**: «≈ 5 tareas grandes · unas 2 semanas al ritmo del grupo». Las tareas grandes son `cost / 3`. Las semanas salen de la media real de puntos por persona y semana del grupo en las últimas 4 semanas; si aún no hay datos, se omite esa parte.
  - Si no puedes cambiar el precio, el slider está desactivado y atenuado, con el candado y la explicación.
- Los puntos de las **tareas** siguen siendo botones 1 / 3 / 5 (no slider).
- **Canjear**: diálogo con «Tienes / Cuesta / Te quedan» y «Ahora no» / «Canjear».
- **Avisos**: el canje aparece con el botón «Ya se lo he dado».
- **Resumen**: tarjeta «+N puntos esta semana · Te faltan X para «premio más cercano»» (los tuyos) y, en «Por persona», una píldora «⭐ N» con los puntos de la semana de cada miembro junto a sus tareas hechas/total (cabecera «Tareas · puntos de la semana»). Los puntos de la semana son los eventos `task_done` + `task_undone` de lunes a domingo y **nunca bajan de 0** (desmarcar el lunes una tarea del domingo no deja «−3»).
- Colores: ámbar de la paleta (`#FFF1CC` / `#7A4A00`, estrella `#F5C155`). Nada de podios, medallas ni listas ordenadas por puntos.

## Tests mínimos

- `pb/tests/rewards.test.ts` (contra PocketBase local):
  - Nadie puede crear, editar ni borrar `point_events` ni `reward_redemptions` por API.
  - Un miembro ve los `point_events` de su grupo; alguien de fuera del grupo no ve ninguno.
  - Completar → +points a quien toca; desmarcar → vuelve a 0; completar, desmarcar y completar → +points una vez.
  - Cambiar `points` o `assignee` en una tarea hecha → rechazado.
  - Canjear sin saldo → 400. Canjear un premio «solo para» otra persona → 403. Dos canjes simultáneos con saldo para uno solo → solo uno pasa.
  - Uno de una vez se archiva al canjearlo y se desarchiva al cancelar.
  - Entregar: quien lo canjeó no puede; otra persona sí. Cancelar devuelve los puntos.
  - Cambiar el precio: alguien que no lo creó y no es admin → rechazado; quien lo creó → OK y aviso al grupo.
  - Precio fuera de 5–100 o que no sea múltiplo de 5 → rechazado.
  - Con `confirm_points`: completar no suma; confirmar (otra persona) suma; confirmar dos veces no suma dos veces.
- Vitest (lógica pura): saldo, «te faltan N», premio más cercano, la equivalencia del precio (tareas y semanas, sin datos), el parser de puntos.
- e2e: completar una tarea → toast y la píldora de saldo sube; proponer un premio; canjear → aparece en «Por entregar» y en los avisos del resto.
