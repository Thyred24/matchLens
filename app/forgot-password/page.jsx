import { AuthLayout } from "@/components/auth/auth-layout";
import { ForgotForm } from "@/components/auth/forms";
import { pageTitle } from "@/lib/i18n/server";

export const generateMetadata = () => pageTitle("meta.forgot");

export default function ForgotPasswordPage() {
  return <AuthLayout><ForgotForm /></AuthLayout>;
}
