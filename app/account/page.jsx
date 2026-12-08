import { AccountPanel } from "@/components/account";
import { requireUser } from "@/lib/server/auth/session";
import { toPublicUser } from "@/lib/server/auth/service.mjs";
import { pageTitle } from "@/lib/i18n/server";

export const generateMetadata = () => pageTitle("meta.account");

export default async function AccountPage() {
  const user = await requireUser("/account");
  return <AccountPanel user={toPublicUser(user)} />;
}
