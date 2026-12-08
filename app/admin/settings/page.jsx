import { notFound } from "next/navigation";
import SettingsContainer from "@/containers/settings";
import { requireAdminOrNull } from "@/lib/server/auth/session";
import { pageTitle } from "@/lib/i18n/server";

export const generateMetadata = () => pageTitle("meta.adminSettings");

export default async function AdminSettingsPage() {
  const admin = await requireAdminOrNull("/admin/settings");
  if (!admin) notFound();
  return <SettingsContainer />;
}
