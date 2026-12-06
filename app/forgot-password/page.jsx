import { AuthLayout } from "@/components/auth/auth-layout";
import { ForgotForm } from "@/components/auth/forms";

export const metadata = { title: "Parolamı unuttum" };

export default function ForgotPasswordPage() {
  return <AuthLayout><ForgotForm /></AuthLayout>;
}
