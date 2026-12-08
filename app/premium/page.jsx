import PremiumPage from "@/components/premium";
import { requireUser } from "@/lib/server/auth/session";
import { pageTitle } from "@/lib/i18n/server";

export const generateMetadata = () => pageTitle("meta.premium");

export default async function Page() {
  await requireUser("/premium");
  return <PremiumPage />;
}
