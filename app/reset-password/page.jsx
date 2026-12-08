import { AuthLayout } from "@/components/auth/auth-layout";
import { ResetForm } from "@/components/auth/forms";
import { pageTitle } from "@/lib/i18n/server";

export async function generateMetadata() {
  return { ...(await pageTitle("meta.reset")), referrer: "no-referrer" };
}

export default async function ResetPasswordPage({ searchParams }) {
  const params = await searchParams;
  return <AuthLayout><ResetForm token={typeof params?.token === "string" ? params.token : ""} /></AuthLayout>;
}
