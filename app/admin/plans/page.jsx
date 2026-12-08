import { notFound } from "next/navigation";
import { AdminPlanRequests } from "@/components/admin/plans";
import { requireAdminOrNull } from "@/lib/server/auth/session";
import { pageTitle } from "@/lib/i18n/server";

export const generateMetadata = () => pageTitle("meta.adminPlans");

export default async function AdminPlansPage() {
  const admin = await requireAdminOrNull("/admin/plans");
  if (!admin) notFound();
  return <AdminPlanRequests />;
}
