import { notFound } from "next/navigation";
import { AdminPlanRequests } from "@/components/admin/plans";
import { requireAdminOrNull } from "@/lib/server/auth/session";

export const metadata = { title: "Premium talepleri" };

export default async function AdminPlansPage() {
  const admin = await requireAdminOrNull("/admin/plans");
  if (!admin) notFound();
  return <AdminPlanRequests />;
}
