"use client";

/**
 * «Back» from a group always goes to the list of groups, as in Tricount, even
 * when the app opened straight into a group (its icon, a notification, a
 * shared link): then there is nothing behind it in this tab's history.
 *
 * The /grupos entry is marked as not made by Next\'s router ({ _N: true }), so
 * going back to it reloads /grupos instead of restoring the group\'s screen
 * under that URL (see handlePopState in next/dist/client/components/app-router).
 */
export function putGroupsBehind(): void {
  const here = window.location.pathname + window.location.search + window.location.hash;
  const saved = window.history.state;
  window.history.replaceState({ _N: true }, "", "/grupos");
  window.history.pushState(saved, "", here);
}

/** The /grupos entry before navigating on from a page that shouldn\'t stay behind (/listo). */
export function replaceWithGroups(): void {
  window.history.replaceState({ _N: true }, "", "/grupos");
}

let checked = false;

/** Opened straight into a group page (a new document, not from inside the app, not a reload)? Once per document. */
export function landedInGroup(): boolean {
  if (checked) return false;
  checked = true;
  const [nav] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
  if (!nav || nav.type !== "navigate") return false;
  if (new URL(nav.name).pathname !== window.location.pathname) return false;
  return !document.referrer || new URL(document.referrer).origin !== window.location.origin;
}
