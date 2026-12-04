export type PushSupport = "available" | "ios-install" | "unsupported";

/**
 * What the «Avisos en este móvil» card can offer. On iPhone/iPad, push only
 * works with the app installed on the home screen; there, show how to install.
 */
export function pushSupport(env: {
  userAgent: string;
  maxTouchPoints: number;
  standalone: boolean;
  hasServiceWorker: boolean;
  hasPushManager: boolean;
  hasNotification: boolean;
}): PushSupport {
  const ios =
    /iPhone|iPad|iPod/.test(env.userAgent) || (/Macintosh/.test(env.userAgent) && env.maxTouchPoints > 1); // iPadOS
  if (ios && !env.standalone) return "ios-install";
  if (!env.hasServiceWorker || !env.hasPushManager || !env.hasNotification) return "unsupported";
  return "available";
}
