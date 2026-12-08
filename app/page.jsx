import { Landing } from "@/components/landing";
import { getLandingData } from "@/lib/server/landing-data";
import { getCurrentPublicUser } from "@/lib/server/auth/session";
import { getI18n, getLocale } from "@/lib/i18n/server";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: { absolute: t("meta.siteTitle") } };
}

export default async function HomePage() {
  const [user, snapshot, locale] = await Promise.all([getCurrentPublicUser(), Promise.resolve().then(getLandingData), getLocale()]);
  return <Landing snapshot={snapshot} signedIn={Boolean(user)} locale={locale} />;
}
