# Despliegue (Vercel + Supabase)

La app vive en **Vercel**; base de datos, login y Realtime en **Supabase**. El reloj de los avisos (cada minuto) es de la base de datos: `pg_cron` + `pg_net` llaman a `/api/cron/tick` en Vercel. Vercel Cron no sirve en el plan Hobby (como mucho cada día o cada 15 min con desfase).

## 1. Supabase

1. Crea el proyecto (región UE) y enlázalo: `pnpm supabase link --project-ref <ref>`.
2. Aplica las migraciones: `pnpm supabase db push`. Activan `pg_cron` y `pg_net` y programan el job `wedo-tick`, que no hace nada hasta el paso 4.
3. **Auth › URL Configuration**: *Site URL* = la URL de Vercel; en *Redirect URLs* añade `https://<tu-dominio>/**`.
4. **Auth › Email Templates**: en *Magic Link* y *Confirm signup* pega `supabase/templates/magic_link.html` (asunto «Tu acceso a WeDo»). Lleva enlace **y** código de 6 dígitos.
5. **Auth › SMTP**: configura un SMTP propio (Resend, Brevo, SES…). El de Supabase tiene un límite de envíos muy bajo.
6. **Reloj**: en el SQL Editor (no lo guardes en el repo):

   ```sql
   select vault.create_secret('https://<tu-dominio>/api/cron/tick', 'wedo_cron_url');
   select vault.create_secret('<el mismo CRON_SECRET que en Vercel>', 'wedo_cron_secret');
   ```

   Comprueba que funciona: `select status_code, content from net._http_response order by created desc limit 5;` debe dar 200 cada minuto.

## 2. Vercel

Variables de entorno (Production), las de `.env.example`:

| Variable | De dónde sale |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase › Project Settings › API |
| `SUPABASE_SECRET_KEY` | Supabase › API keys › secret (solo servidor) |
| `CRON_SECRET` | Cualquier valor largo y aleatorio (`openssl rand -hex 32`). El mismo que en Vault |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | `npx web-push generate-vapid-keys` (una vez; si cambian, todos tienen que volver a activar los avisos) |
| `VAPID_SUBJECT` | `mailto:` de contacto real |

## 3. Comprobar

- Entrar con el correo (enlace y código).
- Ajustes › «Activar avisos» en Android (Chrome) y en iPhone con la app instalada.
- Crear una tarea con hora dentro de 10 minutos y aviso de 30: el recordatorio llega en el minuto siguiente.
