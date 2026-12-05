import type { Metadata } from "next";
import { Suspense } from "react";
import { BrandPage } from "@/components/BrandPage";
import { primaryButtonClass } from "@/components/ui";

export const metadata: Metadata = { title: "Entrar" };

/**
 * Target of the link in the login email (`?otp=<id>&code=<6 digits>`). Opening
 * it doesn't sign in: mail scanners open links too, and the code works once.
 * The «Entrar» button POSTs it (auth/confirm/entrar).
 */
export default function ConfirmPage({ searchParams }: PageProps<"/auth/confirm">) {
  return (
    <BrandPage title="Entra en WeDo" subtitle="Pulsa el botón para entrar en este navegador.">
      <Suspense>
        <EnterForm searchParams={searchParams} />
      </Suspense>
    </BrandPage>
  );
}

async function EnterForm({ searchParams }: Pick<PageProps<"/auth/confirm">, "searchParams">) {
  const params = await searchParams;
  const value = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");
  return (
    <form method="post" action="/auth/confirm/entrar">
      <input type="hidden" name="otp" value={value(params.otp)} />
      <input type="hidden" name="code" value={value(params.code)} />
      <button type="submit" className={primaryButtonClass}>
        Entrar
      </button>
    </form>
  );
}
