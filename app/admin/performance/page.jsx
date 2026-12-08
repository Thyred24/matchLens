import { AdminPerformance } from "@/components/admin/performance";
import { Forbidden } from "@/components/ui";
import { requireAdminOrNull } from "@/lib/server/auth/session";
import { pageTitle } from "@/lib/i18n/server";

export const generateMetadata = () => pageTitle("meta.adminPerformance");

export default async function AdminPerformancePage() {
  // Role is checked again here (not only in the layout) so the page never renders for non-admins.
  const admin = await requireAdminOrNull("/admin/performance");
  if (!admin) return <Forbidden />;
  return <AdminPerformance currentUserId={String(admin.id)} />;
}
