import { AuthLayout } from "@/components/auth/auth-layout";
import { ResetForm } from "@/components/auth/forms";

export const metadata = { title: "Parola sıfırla", referrer: "no-referrer" };

export default async function ResetPasswordPage({ searchParams }) {
  const params = await searchParams;
  return <AuthLayout><ResetForm token={typeof params?.token === "string" ? params.token : ""} /></AuthLayout>;
}
