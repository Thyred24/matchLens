import { NotFoundView } from "@/components/not-found-view";
import { pageTitle } from "@/lib/i18n/server";

export const generateMetadata = () => pageTitle("meta.notFound");

export default function NotFound() {
  return <NotFoundView />;
}
