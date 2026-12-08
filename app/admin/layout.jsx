import { AdminTabs } from "@/components/admin/shared";
import { notFound } from "next/navigation";
import { PageHead } from "@/components/ui";
import { Icon } from "@/components/ui/icons";
import { requireAdminOrNull } from "@/lib/server/auth/session";
import { getI18n } from "@/lib/i18n/server";

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: { template: t("meta.adminTemplate"), default: t("meta.admin") } };
}

export default async function AdminLayout({ children }) {
  const admin = await requireAdminOrNull("/admin");
  // Members never see that the admin area exists.
  if (!admin) notFound();
  const { t } = await getI18n();
  return (
    <div className="stack stack-lg">
      <PageHead
        eyebrow={t("admin.headEyebrow")}
        title="MatchLens"
        accent={t("admin.headAccent")}
        description={t("admin.headDesc")}
        actions={<span className="admin-badge"><Icon name="shield" /> {t("admin.session", { name: admin.name })}</span>}
      />
      <div className="admin-tabs-wrap"><AdminTabs /></div>
      {children}
    </div>
  );
}
