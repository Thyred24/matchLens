import { redirect } from "next/navigation";
import { AuthLayout, safeNext } from "@/components/auth/auth-layout";
import { RegisterForm } from "@/components/auth/forms";
import { registrationOpen } from "@/lib/server/auth/service.mjs";
import { getCurrentUser } from "@/lib/server/auth/session";

export const metadata = { title: "Hesap oluştur" };

export default async function RegisterPage({ searchParams }) {
  const params = await searchParams;
  const next = safeNext(params?.next);
  if (await getCurrentUser()) redirect(next);
  return (
    <AuthLayout aside={{ eyebrow: "İlk 7 gün Premium", title: <>Takımları tek <span className="gradient-text">ölçekte</span> karşılaştırın.</>, text: "Hesabınızla dashboard, maç takvimi, detaylı maç analizi ve tahmin performansı ekranlarına erişirsiniz." }}>
      <RegisterForm next={next} open={registrationOpen()} plan={params?.plan === "premium" ? "premium" : "free"} />
    </AuthLayout>
  );
}
