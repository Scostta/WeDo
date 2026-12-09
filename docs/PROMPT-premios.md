Vamos a añadir **premios y puntos** a WeDo. La especificación completa está en `docs/premios.md` y el diseño en `docs/design/` (capturas 01, 04, 05, 09, 10, 11, 14 y 15). Léelos enteros antes de empezar, junto con `CLAUDE.md`. Las decisiones de `docs/premios.md` están cerradas: si ves un problema en alguna, dímelo antes de cambiarla.

Trabaja igual que hasta ahora: primero el plan de cada fase (archivos, migración, rutas, tests), espera mi OK, y al terminar `pnpm lint && pnpm typecheck && pnpm test && pnpm test:db` en verde (y `pnpm e2e` si tocas pantallas) más un resumen corto. Commits pequeños, sin push.

**Fase P1 — Datos y reglas**
Migración nueva (no toques las anteriores): `tasks.points`, `groups.confirm_points`, `notification_prefs.on_rewards`, y las colecciones `rewards`, `point_events` y `reward_redemptions` con sus reglas de API. Hooks: puntos al completar y descompletar, bloqueo de cambios en tareas hechas, permisos de precio y borrado de premios. Rutas `redeem`, `deliver` y `cancel` en una transacción. Seed: 5 premios en «Casa» y algo de saldo. Todos los tests de `pb/tests/rewards.test.ts` de la especificación, antes de tocar la UI.

**Fase P2 — Puntos en las tareas**
Píldora ⭐ en la tarjeta, fila «Puntos» en el detalle, chip en Nueva tarea más el parser («3 puntos», «vale 5», «tarea grande»), toast al completar y píldora de saldo en la cabecera común.

**Fase P3 — Premios**
Pestaña Premios en Grupo (la de por defecto), hoja de proponer/editar, diálogo de canjear, «Por entregar» con «Entregado», avisos nuevos (con `on_rewards` en Ajustes) y la tarjeta de puntos en el Resumen.

**Fase P4 — Confirmación opcional**
El interruptor del grupo (solo admins), el aviso `points_to_confirm` con su botón y la ruta `confirm`.

Empieza por la **Fase P1**: dame el plan y espera mi OK.
