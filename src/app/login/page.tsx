import type { Metadata } from "next";
import { Suspense } from "react";
import { BrandPage } from "@/components/BrandPage";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Entrar" };

export default function LoginPage() {
  return (
    <BrandPage title="Entra en WeDo" subtitle="Te mandamos un enlace y un código a tu correo. Sin contraseñas.">
      <Suspense>
        <LoginForm />
      </Suspense>
    </BrandPage>
  );
}
