import PredictionsPage from "@/components/predictions";
import { requireUser } from "@/lib/server/auth/session";

export const metadata = { title: "Kişisel Tahminlerim" };

export default async function Page() {
  await requireUser("/predictions");
  return <PredictionsPage />;
}
