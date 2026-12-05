# Despliegue (Vercel + PocketBase en el VPS)

La app vive en **Vercel** (`https://we-do-one.vercel.app`, proyecto `we-do`, se despliega sola con cada push a `main`). Datos, login y Realtime, en la instancia **`wedo`** de PocketBase del VPS (`https://wedo-app.duckdns.org:8443`; cómo se administra: `../backend-vps`). El reloj de los avisos (cada minuto) es un hook de PocketBase (`cronAdd`) que llama a `/api/cron/tick` en Vercel; Vercel Cron no da cada minuto en el plan gratuito.

Del VPS desde fuera solo se ve el 8443. El panel (`/_/`) y `/api/collections/_superusers/*` solo responden por el túnel SSH:

```bash
ssh -N -L 8090:127.0.0.1:8090 root@62.83.35.165   # → http://127.0.0.1:8090/_/
```

## 1. Esquema y hooks

Copia `pb/pb_migrations/*` y `pb/pb_hooks/*` a `/opt/pocketbase/instances/wedo/` (al lado de la migración `1700000000_ajustes_servidor.js`, que no se toca) y reinicia la instancia:

```bash
scp pb/pb_migrations/*.js root@62.83.35.165:/opt/pocketbase/instances/wedo/pb_migrations/
scp pb/pb_hooks/*.pb.js root@62.83.35.165:/opt/pocketbase/instances/wedo/pb_hooks/
ssh root@62.83.35.165 'cd /opt/pocketbase && docker compose restart wedo && docker compose logs --since 1m wedo'
```

Las migraciones se aplican solas al arrancar. Cada cambio de esquema es una migración nueva: no edites una ya aplicada.

## 2. Cuenta de servicio

Un superusuario solo para la app (no el `admin@` de la ficha), con un token de larga duración. Por el túnel:

1. Panel › *Superusers* › nuevo: `service@wedo-app.duckdns.org` con una contraseña larga.
2. Saca su token (dura un año; para revocarlo, cambia la contraseña de ese superusuario):

   ```bash
   node --input-type=module -e "
   import PocketBase from 'pocketbase';
   const pb = new PocketBase('http://127.0.0.1:8090');
   await pb.collection('_superusers').authWithPassword(process.env.SVC_EMAIL, process.env.SVC_PASSWORD);
   const svc = await pb.collection('_superusers').impersonate(pb.authStore.record.id, 365 * 24 * 3600);
   console.log(svc.authStore.token);"
   ```

   Pégalo en Vercel como `PB_SERVICE_TOKEN` y no lo guardes en ningún otro sitio. Apunta en el calendario renovarlo antes de un año.

## 3. Ajustes de PocketBase (panel › Settings)

- **Application URL**: la URL de Vercel (`https://<tu-dominio>`). Es la base del enlace del correo de acceso.
- **Mail settings**: Gmail con contraseña de aplicación: `smtp.gmail.com`, puerto 465, TLS, usuario = tu Gmail, contraseña = la contraseña de aplicación (Cuenta de Google › Seguridad › Verificación en dos pasos › Contraseñas de aplicaciones). Remitente: «WeDo» y tu Gmail. Prueba con *Send test email*.
- El correo de acceso (código + enlace) ya lo pone la migración en *Collections › users › Options › OTP*.
- El **rate limiter** del VPS cuenta por IP, y Vercel hace las peticiones desde pocas IPs: si en uso real salen errores 429, sube el límite de `/api/` en *Settings › Rate limits*.

## 4. Vercel

Variables de entorno (Production), las de `.env.example`:

| Variable | De dónde sale |
|---|---|
| `NEXT_PUBLIC_PB_URL` | `https://wedo-app.duckdns.org:8443` |
| `PB_SERVICE_TOKEN` | Paso 2 (solo servidor) |
| `CRON_SECRET` | Cualquier valor largo y aleatorio (`openssl rand -hex 32`). El mismo que en el paso 5 |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | `npx web-push generate-vapid-keys` (una vez; si cambian, todos tienen que volver a activar los avisos) |
| `VAPID_SUBJECT` | `mailto:` de contacto o la URL de la app (`https://…`). En producción: `https://we-do-one.vercel.app` |

Región de las funciones: **Frankfurt (`fra1`)**, al lado del VPS (cada pantalla hace varias peticiones a PocketBase).

## 5. Reloj

En el panel, colección `app_config`, crea dos registros:

| key | value |
|---|---|
| `cron_url` | `https://<tu-dominio>/api/cron/tick` |
| `cron_secret` | el mismo `CRON_SECRET` que en Vercel |

Desde el minuto siguiente, el hook `wedo_tick` llama a la app. Si falla, aparece en *Logs* («wedo tick failed»). Para pararlo, borra los dos registros.

## 6. Comprobar

- Entrar con el correo (enlace y código).
- Ajustes › «Activar avisos» en Android (Chrome) y en iPhone con la app instalada.
- Crear una tarea con hora dentro de 10 minutos y aviso de 30: el recordatorio llega en el minuto siguiente.
- Después, `docs/checklist-dispositivos.md`.
