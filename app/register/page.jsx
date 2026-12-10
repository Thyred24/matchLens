import { redirect } from "next/navigation";
import { AuthLayout } from "@/components/auth/auth-layout";
import { safeNext } from "@/lib/safe-next.mjs";
import { RegisterForm } from "@/components/auth/forms";
import { registrationOpen } from "@/lib/server/auth/service.mjs";
import { getCurrentUser } from "@/lib/server/auth/session";
import { pageTitle } from "@/lib/i18n/server";

export const generateMetadata = () => pageTitle("meta.register");

export default async function RegisterPage({ searchParams }) {
  const params = await searchParams;
  const next = safeNext(params?.next);
  if (await getCurrentUser()) redirect(next);
  return (
    <AuthLayout variant="register">
      <RegisterForm next={next} open={registrationOpen()} plan={params?.plan === "premium" ? "premium" : "free"} />
    </AuthLayout>
  );
}
