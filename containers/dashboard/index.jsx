import Dashboard from "@/components/dashboard";

export default function DashboardContainer({ accuracy = null }) {
  return <Dashboard accuracy={accuracy} />;
}
