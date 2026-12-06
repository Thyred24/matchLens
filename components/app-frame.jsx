"use client";

import { usePathname } from "next/navigation";
import { StoreProvider } from "@/components/store";
import { AppShell } from "@/components/app-shell";
import { MembershipProvider } from "@/components/membership";

// Public pages (landing and account screens) render without the data store or the app chrome.
// Signed-in pages share one StoreProvider so match data stays loaded while moving between sections.
const PUBLIC_PATHS = new Set(["/", "/login", "/register", "/forgot-password", "/reset-password"]);

export function AppFrame({ user, children }) {
  const pathname = usePathname() || "/";
  if (PUBLIC_PATHS.has(pathname) || !user) return children;
  return (
    <StoreProvider>
      <MembershipProvider user={user}>
        <AppShell user={user}>{children}</AppShell>
      </MembershipProvider>
    </StoreProvider>
  );
}
