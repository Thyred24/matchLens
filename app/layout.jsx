import { Provider } from "@/components/provider";
import { AppFrame } from "@/components/app-frame";
import { SpotlightProvider } from "@/components/spotlight";
import { getCurrentPublicUser } from "@/lib/server/auth/session";
import "./globals.css";

export const metadata = {
  title: { default: "MatchLens · Elo tabanlı futbol analitiği", template: "%s · MatchLens" },
  description: "Avrupa ligleri ve UEFA turnuvaları için Elo sıralaması, maç öncesi olasılık analizi ve ölçülebilir tahmin performansı.",
  applicationName: "MatchLens",
};

export const viewport = { themeColor: "#f3f5f1", width: "device-width", initialScale: 1 };

export default async function RootLayout({ children }) {
  const user = await getCurrentPublicUser();
  return (
    <html lang="tr" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <script dangerouslySetInnerHTML={{ __html: "document.documentElement.classList.add('js')" }} />
        <link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500..800&family=Geist:wght@400..700&family=Geist+Mono:wght@400..600&display=swap" rel="stylesheet" />
      </head>
      <body>
        <a className="skip-link" href="#main">İçeriğe geç</a>
        <div className="ml-backdrop" aria-hidden="true" />
        <SpotlightProvider />
        <Provider>
          <AppFrame user={user}>{children}</AppFrame>
        </Provider>
      </body>
    </html>
  );
}
