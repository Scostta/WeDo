/** PocketBase URL (public: the browser uses it for Realtime). Run `pnpm pb:setup` locally. */
export function pbUrl(): string {
  const url = process.env.NEXT_PUBLIC_PB_URL;
  if (!url) throw new Error("Falta NEXT_PUBLIC_PB_URL (ver .env.example).");
  return url;
}
