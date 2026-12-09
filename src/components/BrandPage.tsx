import Image from "next/image";
import type { ReactNode } from "react";

/** Centered layout with the logo, for screens outside the tabs (welcome, join, new group). Without `title`, the page brings its own <h1>. */
export function BrandPage({ title, subtitle, children }: { title?: string; subtitle?: string; children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col px-5 pt-[calc(env(safe-area-inset-top)+48px)] pb-10">
      <Image
        src="/brand/wedo-logo-compacto.svg"
        alt="WeDo"
        width={110}
        height={95}
        unoptimized
        priority
        className="mx-auto mb-10"
      />
      {title ? <h1 className="text-[26px] leading-tight font-bold tracking-[-0.3px] text-title">{title}</h1> : null}
      {subtitle ? <p className="mt-2 text-[15px] text-ink-2">{subtitle}</p> : null}
      <div className={title ? "mt-6" : ""}>{children}</div>
    </main>
  );
}
