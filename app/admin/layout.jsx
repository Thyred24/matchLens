import { AdminTabs } from "@/components/admin/shared";
import { notFound } from "next/navigation";
import { PageHead } from "@/components/ui";
import { Icon } from "@/components/ui/icons";
import { requireAdminOrNull } from "@/lib/server/auth/session";

export const metadata = { title: { template: "%s · Yönetim · MatchLens", default: "Yönetim paneli" } };

export default async function AdminLayout({ children }) {
  const admin = await requireAdminOrNull("/admin");
  // Members never see that the admin area exists.
  if (!admin) notFound();
  return (
    <div className="stack stack-lg">
      <PageHead
        eyebrow="Yönetim paneli"
        title="MatchLens"
        accent="kontrol merkezi"
        description="Kullanıcılar ve üyelikler, Premium talepleri, veri yönetimi, model performansı ve denetim kaydı. Elo ve model kodu buradan değiştirilmez."
        actions={<span className="admin-badge"><Icon name="shield" /> {admin.name} · yönetici oturumu</span>}
      />
      <div className="admin-tabs-wrap"><AdminTabs /></div>
      {children}
    </div>
  );
}
