import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Panel } from "@/components/site/panel";
import { ResumeLink } from "@/components/site/resume-link";
import { getContent } from "@/content";
import { localeOf, type LocaleParams } from "@/i18n/locale";
import { pageMetadata } from "@/lib/metadata";

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const locale = await localeOf(params);
  const t = await getTranslations({ locale, namespace: "experience" });
  return pageMetadata(locale, "/experiencia", t("title"), t("metaDescription"));
}

export default async function ExperiencePage({ params }: LocaleParams) {
  const locale = await localeOf(params);
  const { jobs, education } = getContent(locale);
  const t = await getTranslations({ locale, namespace: "experience" });
  return (
    <Panel name="experience" className="px-6 pb-12 pt-16 sm:p-12">
      <h1 className="text-[2.5rem] sm:pr-16">{t("title")}</h1>
      <p className="mt-2 text-lg text-soft">{t("lead")}</p>
      <ResumeLink locale={locale} className="button button-primary mt-6 w-fit" />
      <ol className="mt-10">
        {jobs.map((job) => (
          <li key={job.company} className="grid gap-x-10 gap-y-1 border-t py-6 md:grid-cols-[16rem_1fr]">
            <p className="text-soft">{job.period}</p>
            <div className="max-w-[44rem]">
              <h2 className="text-[1.375rem]">{job.company}</h2>
              <p className="text-soft">{job.role}</p>
              <p className="mt-3">{job.summary}</p>
              {job.highlights.length > 0 && (
                <ul className="mt-2 list-disc pl-5 text-soft">
                  {job.highlights.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              )}
            </div>
          </li>
        ))}
      </ol>
      <section aria-labelledby="formacao" className="mt-8">
        <h2 id="formacao" className="text-3xl">
          {t("education")}
        </h2>
        <ul className="mt-6">
          {education.map((item) => (
            <li key={item.course} className="grid gap-x-10 gap-y-1 border-t py-5 md:grid-cols-[16rem_1fr]">
              <p className="text-soft">{item.period}</p>
              <div>
                <h3 className="text-xl">{item.course}</h3>
                <p className="text-soft">{item.school}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </Panel>
  );
}
