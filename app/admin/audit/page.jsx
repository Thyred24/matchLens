import { AdminAudit } from "@/components/admin/audit";
import { Forbidden } from "@/components/ui";
import { requireAdminOrNull } from "@/lib/server/auth/session";

export const metadata = { title: "Denetim kaydı" };

export default async function AdminAuditPage() {
  // Role is checked again here (not only in the layout) so the page never renders for non-admins.
  const admin = await requireAdminOrNull("/admin/audit");
  if (!admin) return <Forbidden />;
  return <AdminAudit currentUserId={String(admin.id)} />;
}
