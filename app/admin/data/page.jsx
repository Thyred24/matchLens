import { AdminData } from "@/components/admin/data";
import { Forbidden } from "@/components/ui";
import { requireAdminOrNull } from "@/lib/server/auth/session";
import { pageTitle } from "@/lib/i18n/server";

export const generateMetadata = () => pageTitle("meta.adminData");

export default async function AdminDataPage() {
  // Role is checked again here (not only in the layout) so the page never renders for non-admins.
  const admin = await requireAdminOrNull("/admin/data");
  if (!admin) return <Forbidden />;
  return <AdminData currentUserId={String(admin.id)} />;
}
