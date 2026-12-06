import PremiumPage from "@/components/premium";
import { requireUser } from "@/lib/server/auth/session";

export const metadata = { title: "Planlar" };

export default async function Page() {
  await requireUser("/premium");
  return <PremiumPage />;
}
