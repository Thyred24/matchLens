import { AdminFeedback } from "@/components/admin/feedback";
import { Forbidden } from "@/components/ui";
import { requireAdminOrNull } from "@/lib/server/auth/session";
import { pageTitle } from "@/lib/i18n/server";

export const generateMetadata = () => pageTitle("meta.adminFeedback");

export default async function AdminFeedbackPage() {
  // Role is checked again here (not only in the layout) so the page never renders for non-admins.
  const admin = await requireAdminOrNull("/admin/feedback");
  if (!admin) return <Forbidden />;
  return <AdminFeedback currentUserId={String(admin.id)} />;
}
