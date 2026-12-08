import AnalysisContainer from "@/containers/analysis";
import { requireUser } from "@/lib/server/auth/session";
import { pageTitle } from "@/lib/i18n/server";

export const generateMetadata = () => pageTitle("meta.analysis");

export default async function AnalysisPage({ searchParams }) {
  const params = await searchParams;
  await requireUser(params?.id ? `/analysis?id=${encodeURIComponent(params.id)}` : "/matches");
  return <AnalysisContainer />;
}
