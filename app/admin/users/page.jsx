import { AdminUsers } from "@/components/admin/users";
import { Forbidden } from "@/components/ui";
import { requireAdminOrNull } from "@/lib/server/auth/session";

export const metadata = { title: "Kullanıcılar" };

export default async function AdminUsersPage() {
  // Role is checked again here (not only in the layout) so the page never renders for non-admins.
  const admin = await requireAdminOrNull("/admin/users");
  if (!admin) return <Forbidden />;
  return <AdminUsers currentUserId={String(admin.id)} />;
}
