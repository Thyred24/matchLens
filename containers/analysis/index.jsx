import { Suspense } from "react";
import Analysis from "@/components/analysis";
import { LoadingPage } from "@/components/ui";

export default function AnalysisContainer() {
  return (
    <Suspense fallback={<LoadingPage />}>
      <Analysis />
    </Suspense>
  );
}