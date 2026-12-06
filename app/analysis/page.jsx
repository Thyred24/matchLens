import AnalysisContainer from "@/containers/analysis";
import { requireUser } from "@/lib/server/auth/session";

export const metadata = { title: "Maç analizi" };

export default async function AnalysisPage({ searchParams }) {
  const params = await searchParams;
  await requireUser(params?.id ? `/analysis?id=${encodeURIComponent(params.id)}` : "/matches");
  return <AnalysisContainer />;
}
