import Link from "next/link";

/**
 * A card's link to a task: only the title is the link's visible text, so its
 * accessible name «Abrir «title»» contains what you see (WCAG 2.5.3, for voice
 * control), and an ::after overlay makes the whole card tappable. The parent
 * must be `relative`.
 */
export function StretchedLink({ href, title, className = "" }: { href: string; title: string; className?: string }) {
  return (
    <Link
      href={href}
      scroll={false}
      aria-label={`Abrir «${title}»`}
      data-stretched
      className={`after:absolute after:inset-0 after:rounded-[inherit] after:content-[''] focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-primary ${className}`}
    >
      {title}
    </Link>
  );
}
