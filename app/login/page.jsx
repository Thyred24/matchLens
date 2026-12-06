import { redirect } from "next/navigation";
import { AuthLayout, safeNext } from "@/components/auth/auth-layout";
import { LoginForm } from "@/components/auth/forms";
import { getCurrentUser } from "@/lib/server/auth/session";

export const metadata = { title: "Giriş yap" };

export default async function LoginPage({ searchParams }) {
  const params = await searchParams;
  const next = safeNext(params?.next);
  if (await getCurrentUser()) redirect(next);
  const notice = params?.next && params.next !== "/dashboard" ? { tone: "info", text: "Bu sayfayı görmek için giriş yapmanız gerekiyor." } : null;
  return <AuthLayout><LoginForm next={next} notice={notice} /></AuthLayout>;
}
