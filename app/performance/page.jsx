import PerformanceContainer from "@/containers/performance";
import { requireUser } from "@/lib/server/auth/session";

export const metadata = { title: "Tahmin performansı" };

export default async function PerformancePage() {
  await requireUser("/performance");
  return <PerformanceContainer />;
}
