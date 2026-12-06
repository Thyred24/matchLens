import EloContainer from "@/containers/elo";
import { requireUser } from "@/lib/server/auth/session";

export const metadata = { title: "Elo sıralaması" };

export default async function EloPage() {
  await requireUser("/elo");
  return <EloContainer />;
}
