import { Provider } from "@/components/provider";
import { AppFrame } from "@/components/app-frame";
import { SpotlightProvider } from "@/components/spotlight";
import { getCurrentPublicUser } from "@/lib/server/auth/session";
import { I18nProvider } from "@/components/i18n";
import { getI18n } from "@/lib/i18n/server";
import "./globals.css";

export async function generateMetadata() {
  const { t } = await getI18n();
  return {
    title: { default: t("meta.siteTitle"), template: "%s · MatchLens" },
    description: t("meta.siteDescription"),
    applicationName: "MatchLens",
  };
}

export const viewport = { themeColor: "#f3f5f1", width: "device-width", initialScale: 1 };

export default async function RootLayout({ children }) {
  const [user, { locale, t }] = await Promise.all([getCurrentPublicUser(), getI18n()]);
  return (
    <html lang={locale} suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <script dangerouslySetInnerHTML={{ __html: "document.documentElement.classList.add('js')" }} />
        <link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500..800&family=Geist:wght@400..700&family=Geist+Mono:wght@400..600&display=swap" rel="stylesheet" />
      </head>
      <body>
        <a className="skip-link" href="#main">{t("meta.skip")}</a>
        <div className="ml-backdrop" aria-hidden="true" />
        <SpotlightProvider />
        <Provider>
          <I18nProvider locale={locale}>
            <AppFrame user={user}>{children}</AppFrame>
          </I18nProvider>
        </Provider>
      </body>
    </html>
  );
}
