import PerformanceContainer from "@/containers/performance";
import { requireUser } from "@/lib/server/auth/session";
import { pageTitle } from "@/lib/i18n/server";

export const generateMetadata = () => pageTitle("meta.performance");

export default async function PerformancePage() {
  await requireUser("/performance");
  return <PerformanceContainer />;
}
