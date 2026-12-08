import { AdminUsers } from "@/components/admin/users";
import { Forbidden } from "@/components/ui";
import { requireAdminOrNull } from "@/lib/server/auth/session";
import { pageTitle } from "@/lib/i18n/server";

export const generateMetadata = () => pageTitle("meta.adminUsers");

export default async function AdminUsersPage() {
  // Role is checked again here (not only in the layout) so the page never renders for non-admins.
  const admin = await requireAdminOrNull("/admin/users");
  if (!admin) return <Forbidden />;
  return <AdminUsers currentUserId={String(admin.id)} />;
}
