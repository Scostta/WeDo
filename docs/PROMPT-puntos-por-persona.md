Cambio en premios: **los puntos de la semana de cada persona pasan a ser visibles para todo el grupo**. La especificación actualizada está en `docs/premios.md` (decisión «Puntos visibles para el grupo, sin ranking», reglas de `point_events` y tests) y el diseño en `docs/design/pantallas/04-resumen.png` (sección «Por persona»).

Qué hay que hacer:
1. **Migración nueva** (no toques `1796900000_rewards.js`): `point_events.listRule` y `viewRule` pasan de `user = @request.auth.id` a «miembro del grupo», igual que el resto de colecciones del grupo.
2. **Resumen › «Por persona»**: cabecera «Tareas · puntos de la semana» y, en cada fila, una píldora ámbar «⭐ N» con los puntos de esa persona en la semana (lunes–domingo, Europe/Madrid), después de hechas/total. Filas en el orden fijo de los miembros, nunca ordenadas por puntos; sin podio ni medallas.
3. **Tests**: el de `pb/tests/rewards.test.ts` que comprueba que nadie ve los `point_events` de otra persona pasa a comprobar que un miembro los ve y que alguien de fuera del grupo no ve ninguno. Vitest para el cálculo de los puntos de la semana por persona (cambio de semana, tareas desmarcadas, canjes que no cuentan como puntos ganados).

Los puntos «ganados en la semana» son la suma de los eventos `task_done` + `task_undone` de esa semana (los canjes y cancelaciones no cuentan). Dame el plan antes de empezar.
