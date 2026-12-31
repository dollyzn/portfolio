import { ArrowUpRight, Play } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { AimFrame } from "@/components/home/aim-frame";
import { Avatar } from "@/components/home/avatar";
import { Expand, SwapIcon } from "@/components/home/expand";
import { GithubMap } from "@/components/home/github-map";
import { InspectGun } from "@/components/home/inspect-gun";
import { LabCard } from "@/components/home/lab-card";
import { MenuTabs } from "@/components/home/menu-tabs";
import { MotionButton } from "@/components/home/motion-button";
import { TechCard } from "@/components/home/tech-card";
import { ReciboCard } from "@/components/recibo/recibo-card";
import { RobotCard } from "@/components/robot/robot-card";
import { ConsoleButton } from "@/components/site/console";
import { LocaleLink } from "@/components/site/locale-link";
import { ThemeButton } from "@/components/site/theme-button";
import { LogoMark } from "@/components/ui/icons";
import { getContent } from "@/content";
import type { AppLocale } from "@/i18n/routing";
import { Link } from "@/i18n/navigation";
import { getContributions } from "@/lib/github/get-contributions";
import { site } from "@/lib/site";

const at = (index: number) => ({ "--at": index }) as React.CSSProperties;
/** Ordem de entrada na tela. */
const turn = (index: number) => ({ "--i": index }) as React.CSSProperties;

export async function Home({ locale }: { locale: AppLocale }) {
  const { jobs } = getContent(locale);
  const t = await getTranslations({ locale, namespace: "home" });
  const nav = await getTranslations({ locale, namespace: "nav" });
  const words = t.raw("words") as string[];

  return (
    <div className="mx-auto flex max-w-[73rem] flex-col gap-7 px-5 pb-5 pt-4.5 sm:gap-6 sm:px-6">
      <a href="#inicio" className="button button-primary fixed left-4 top-4 z-50 not-focus:sr-only">
        {nav("skip")}
      </a>
      <header className="rise flex items-center justify-between gap-2">
        <Link href="/" className="flex min-h-11 items-center">
          <LogoMark className="h-9 w-auto" />
          <span className="sr-only">
            {site.name}, {nav("home")}
          </span>
        </Link>
        <nav aria-label={nav("main")} className="flex items-center text-[0.9375rem] text-soft">
          <Link href="/sobre" className="px-2 py-3 hover:text-ink sm:px-3">
            {nav("about")}
          </Link>
          <LocaleLink className="px-2 py-3 hover:text-ink sm:mr-2 sm:px-3" />
          <ThemeButton />
        </nav>
      </header>

      <main id="inicio" tabIndex={-1} className="flex flex-col gap-4.5 outline-none">
        <div className="flex flex-col gap-3">
          <h1 className="rise text-[clamp(1.5rem,7.6*var(--vw),2.125rem)] sm:text-[clamp(2.125rem,4*var(--vw),3.5rem)] tracking-[-0.045em] text-quiet" style={turn(1)}>
            {/* Passar o mouse no nome mostra quem está por trás do avatar. */}
            <span data-me className="group/me text-ink">
              {t("greeting")}{" "}
              <Link href="/sobre" aria-label={nav("about")} className="mx-[0.06em] inline-block rounded-full align-[-0.24em] transition-transform duration-500 ease-out-expo group-hover/me:scale-115">
                <Avatar />
              </Link>{" "}
              {site.name}.
            </span>
            <br />
            {t("build")} <span className="sr-only">{t("wordsSpoken")}</span>
            {/* As palavras passam por cima da linha de cima ao girar: sem isto, roubariam o mouse do nome. */}
            <span aria-hidden className="words pointer-events-none text-ink">
              {words.map((word, index) => (
                <span key={word} style={at(index)}>
                  {word}
                </span>
              ))}
            </span>
            <br />
            {t("latest")}{"\u00a0"}
            <Link href="/react-menu" className="whitespace-nowrap text-accent underline decoration-accent/45 decoration-[0.05em] underline-offset-[0.14em] transition-colors hover:decoration-accent">
              react-menu.
            </Link>
          </h1>
          <div className="rise flex flex-wrap items-center justify-between gap-x-2 sm:gap-x-6" style={turn(3)}>
            <ul className="flex gap-3.5 text-lg min-[22rem]:gap-6">
              <li>
                <Link href="/contato" data-morph="contact" className="link inline-block py-2">
                  {t("contact")}
                </Link>
              </li>
              <li>
                <a href={site.github} className="link inline-block py-2">
                  GitHub
                </a>
              </li>
            </ul>
            <div className="ml-auto flex items-center gap-1">
              <MotionButton pause={t("pause")} play={t("play")} />
              <ConsoleButton label={t("console")} />
            </div>
          </div>
        </div>

        <div className="bento">
            <article data-morph="react-menu" className="card group bento-big rise flex h-[24.5rem] flex-col px-5 pt-4.5 sm:h-[27.5rem] sm:px-6 sm:pt-5 lg:h-auto" style={turn(5)}>
              <div className="mb-2.5 flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-[1.375rem]">
                    <Link href="/react-menu" className="card-link">
                      react-menu
                    </Link>
                  </h2>
                  <p className="mt-1.5 max-w-md text-[0.9375rem] leading-snug text-soft">{t("reactMenu.body")}</p>
                </div>
                <SwapIcon icon={ArrowUpRight} className="size-11 bg-ink text-page" />
              </div>
              <MenuTabs label={t("reactMenu.tabs")} />
            </article>

            <article data-morph="experience" className="card group rise flex flex-col justify-between gap-3 px-4.5 py-4 sm:px-5.5 sm:py-4.5" style={turn(6)}>
              <Expand />
              <div>
                <h2 className="text-lg tracking-tight">
                  <Link href="/experiencia" className="card-link">
                    {t("experience.title")}
                  </Link>
                </h2>
                <p className="mt-1 text-sm leading-snug text-soft">{t("experience.body")}</p>
              </div>
              <ul className="grid gap-1.5 text-sm">
                {jobs.map((job, index) => (
                  <li
                    key={job.company}
                    className="flex justify-between gap-3 transition-transform duration-400 ease-out-expo group-hover:translate-x-1.5"
                    style={{ transitionDelay: `${index * 50}ms` }}
                  >
                    <span>{job.short}</span>
                    <span className="whitespace-nowrap text-soft max-sm:hidden">{job.years}</span>
                  </li>
                ))}
              </ul>
            </article>

          <article data-morph="recibo" className="card group rise flex flex-col justify-between" style={turn(7)}>
            <Expand />
            <div className="px-4.5 pb-3 pt-4 sm:px-5.5 sm:pt-4.5">
              <h2 className="text-lg tracking-tight">
                <Link href="/recibo-livre" className="card-link">
                  {t("recibo.title")}
                </Link>
              </h2>
              <p className="mt-1 text-sm leading-snug text-soft max-sm:sr-only">{t("recibo.body")}</p>
            </div>
            <div className="ml-4.5 h-28 overflow-hidden max-sm:rounded-tr-none max-sm:border-r-0 sm:mx-5.5 sm:h-20 rounded-t-xl border border-b-0 transition-transform duration-500 ease-out-expo group-hover:-translate-y-1.5 group-hover:scale-103">
              <ReciboCard />
            </div>
          </article>

          <article data-morph="robots" className="card group rise flex flex-col justify-between" style={turn(8)}>
            <Expand />
            <div className="px-4.5 pb-2.5 pt-4 sm:px-5.5 sm:pt-4.5">
              <h2 className="text-lg tracking-tight">
                <Link href="/robos" className="card-link">
                  {t("robots.title")}
                </Link>
              </h2>
              <p className="sr-only">{t("robots.body")}</p>
            </div>
            <div className="isolate mx-3.5 mb-3.5 h-24 transition-transform duration-500 ease-out-expo group-hover:-translate-y-1.5 group-hover:scale-103 sm:mx-4.5 sm:mb-4">
              <RobotCard />
            </div>
          </article>

          <article data-morph="aim" className="card group rise" style={turn(9)}>
              <div className="absolute inset-0 overflow-hidden rounded-[inherit]">
                <div className="absolute inset-0 transition-transform duration-700 ease-out-expo group-hover:scale-106">
                  <AimFrame sizes="(width >= 60rem) 18rem, 50vw" />
                </div>
              </div>
            <h2 className="m-3.5 text-sm tracking-normal">
              <Link href="/mira" className="card-link inline-block">
                <span className="relative block rounded-full bg-raised px-3.5 py-2">{t("aim.title")}</span>
              </Link>
            </h2>
            <SwapIcon icon={Play} className="absolute! bottom-3.5 right-3.5 size-10 bg-raised group-hover:bg-ink group-hover:text-page" />
            <InspectGun />
          </article>

          <LabCard style={turn(10)} />

          <TechCard title={t("tech.title")} />

          <GithubMap {...await getContributions()} />
        </div>
      </main>
    </div>
  );
}
