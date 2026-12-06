import { AccountPanel } from "@/components/account";
import { requireUser } from "@/lib/server/auth/session";
import { toPublicUser } from "@/lib/server/auth/service.mjs";

export const metadata = { title: "Hesabım" };

export default async function AccountPage() {
  const user = await requireUser("/account");
  return <AccountPanel user={toPublicUser(user)} />;
}
