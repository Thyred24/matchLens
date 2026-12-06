import { notFound } from "next/navigation";
import SettingsContainer from "@/containers/settings";
import { requireAdminOrNull } from "@/lib/server/auth/session";

export const metadata = { title: "Veri yönetimi" };

export default async function AdminSettingsPage() {
  const admin = await requireAdminOrNull("/admin/settings");
  if (!admin) notFound();
  return <SettingsContainer />;
}
