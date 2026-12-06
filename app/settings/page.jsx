import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/server/auth/session";

// Veri yönetimi moved into the admin panel. Members get a 404; administrators are forwarded.
export default async function SettingsPage() {
  const user = await requireUser("/settings");
  if (user.role === "admin") redirect("/admin/settings");
  notFound();
}
