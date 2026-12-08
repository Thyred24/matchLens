import DashboardContainer from "@/containers/dashboard";
import { requireUser } from "@/lib/server/auth/session";
import { pageTitle } from "@/lib/i18n/server";

export const generateMetadata = () => pageTitle("meta.dashboard");

export default async function DashboardPage() {
  await requireUser("/dashboard");
  return <DashboardContainer />;
}
