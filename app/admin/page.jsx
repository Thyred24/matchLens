import { AdminOverview } from "@/components/admin/overview";
import { Forbidden } from "@/components/ui";
import { requireAdminOrNull } from "@/lib/server/auth/session";

export const metadata = { title: "Genel bakış" };

export default async function AdminOverviewPage() {
  // Role is checked again here (not only in the layout) so the page never renders for non-admins.
  const admin = await requireAdminOrNull("/admin");
  if (!admin) return <Forbidden />;
  return <AdminOverview currentUserId={String(admin.id)} />;
}
