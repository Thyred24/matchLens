import { Suspense } from "react";
import Analysis from "@/components/analysis";

export default function AnalysisContainer() {
  return (
    <Suspense fallback={<p>Maç analizi yükleniyor…</p>}>
      <Analysis />
    </Suspense>
  );
}