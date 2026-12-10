import { redirect } from "next/navigation";
import { AuthLayout } from "@/components/auth/auth-layout";
import { safeNext } from "@/lib/safe-next.mjs";
import { LoginForm } from "@/components/auth/forms";
import { getCurrentUser } from "@/lib/server/auth/session";
import { pageTitle } from "@/lib/i18n/server";

export const generateMetadata = () => pageTitle("meta.login");

export default async function LoginPage({ searchParams }) {
  const params = await searchParams;
  const next = safeNext(params?.next);
  if (await getCurrentUser()) redirect(next);
  const notice = params?.next && params.next !== "/dashboard" ? { tone: "info", key: "auth.loginRequired" } : null;
  return <AuthLayout><LoginForm next={next} notice={notice} /></AuthLayout>;
}
