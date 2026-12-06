import DashboardContainer from "@/containers/dashboard";
import { requireUser } from "@/lib/server/auth/session";

export const metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  await requireUser("/dashboard");
  return <DashboardContainer />;
}
