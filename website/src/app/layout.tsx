import type { Metadata, Viewport } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { legacyLocaleScript } from "@/i18n/legacy-locale";
import { Providers } from "@/components/providers";
import { themePreferenceScript } from "@/lib/theme";
import "./globals.css";

const domain =
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : undefined);

export async function generateMetadata(): Promise<Metadata> {
  const [locale, t] = await Promise.all([getLocale(), getTranslations("Metadata")]);
  return {
    metadataBase: new URL(domain || "http://localhost:3000"),
    ...(domain ? { alternates: { canonical: "/" } } : {}),
    title: t("title"),
    description: t("description"),
    applicationName: "NSGo Iconify",
    keywords: t("keywords").split(","),
    openGraph: {
      title: t("title"),
      description: t("socialDescription"),
      type: "website",
      locale: locale === "zh-CN" ? "zh_CN" : "en_US",
      siteName: "NSGo Iconify",
    },
    twitter: {
      card: "summary_large_image",
      title: t("title"),
      description: t("socialDescription"),
    },
    icons: { icon: "/favicon.svg" },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f8faf7" },
    { media: "(prefers-color-scheme: dark)", color: "#111813" },
  ],
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const locale = await getLocale();
  return (
    <html lang={locale} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themePreferenceScript }} />
        <script dangerouslySetInnerHTML={{ __html: legacyLocaleScript }} />
      </head>
      <body>
        <NextIntlClientProvider>
          <Providers>{children}</Providers>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
