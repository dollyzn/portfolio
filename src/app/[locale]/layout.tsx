import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import { ThemeProvider } from "@wrksz/themes/next";
import { Home } from "@/components/home/home";
import { Console } from "@/components/site/console";
import { Party } from "@/components/site/party";
import { HomeLayer } from "@/components/site/home-layer";
import { IntroGate } from "@/components/site/intro-gate";
import { LookScript } from "@/components/site/look-script";
import { Visits } from "@/components/site/visits";
import { localeOf, type LocaleParams } from "@/i18n/locale";
import { routing } from "@/i18n/routing";
import { site } from "@/lib/site";
import "../globals.css";

const sans = Geist({ variable: "--font-geist", subsets: ["latin"] });
const mono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"], preload: false });

export const generateStaticParams = () => routing.locales.map((locale) => ({ locale }));

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f3f3f1" },
    { media: "(prefers-color-scheme: dark)", color: "#0e0e10" },
  ],
  colorScheme: "light dark",
};

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const t = await getTranslations({ locale: await localeOf(params), namespace: "meta" });
  return {
    metadataBase: new URL(site.url),
    title: { default: t("titleDefault"), template: t("titleTemplate") },
    description: t("description"),
    authors: [{ name: site.name, url: site.github }],
    // Por tema do navegador, não do site: é a cor da aba que decide se o símbolo aparece.
    icons: {
      icon: [
        { url: "/icon-on-light.png", type: "image/png", sizes: "256x256", media: "(prefers-color-scheme: light)" },
        { url: "/icon-on-dark.png", type: "image/png", sizes: "256x256", media: "(prefers-color-scheme: dark)" },
      ],
      apple: { url: "/apple-icon.png", type: "image/png", sizes: "180x180" },
    },
  };
}

/** O que os componentes de cliente usam; o resto do texto fica no servidor. */
const CLIENT_MESSAGES = ["nav", "home", "contact", "demos", "aim", "console", "notFound", "broken"] as const;

export default async function LocaleLayout({ children, params }: LocaleParams & { children: React.ReactNode }) {
  const locale = await localeOf(params);
  const messages = await getMessages({ locale });
  const t = await getTranslations({ locale, namespace: "meta" });
  const person = {
    "@context": "https://schema.org",
    "@type": "Person",
    name: site.name,
    jobTitle: t("role"),
    email: `mailto:${site.email}`,
    url: site.url,
    sameAs: [site.github, site.linkedin],
    address: { "@type": "PostalAddress", addressLocality: "Brasília", addressRegion: "DF", addressCountry: "BR" },
  };

  return (
    <html
      lang={locale === "pt" ? "pt-BR" : "en"}
      className={`${sans.variable} ${mono.variable} antialiased`}
      suppressHydrationWarning
      data-scroll-behavior="smooth"
      data-intro=""
    >
      <body>
        <LookScript />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(person).replace(/</g, "\\u003c") }}
        />
        <NextIntlClientProvider messages={Object.fromEntries(CLIENT_MESSAGES.map((key) => [key, messages[key]]))}>
          <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
            <HomeLayer>
              <Home locale={locale} />
            </HomeLayer>
            {children}
            <Console />
            <Party />
            <IntroGate />
            <Visits />
          </ThemeProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
