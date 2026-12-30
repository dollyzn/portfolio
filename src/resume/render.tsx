import { Document, Font, Link, Page, Path, renderToBuffer, StyleSheet, Svg, Text, View } from "@react-pdf/renderer";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { RESUME_GROUPS } from "@/components/tech/groups";
import { TECHS } from "@/components/tech/logos";
import { getContent } from "@/content";
import type { AppLocale } from "@/i18n/routing";
import { fontPath } from "@/fonts/path";
import { urlOf } from "@/lib/metadata";
import { site } from "@/lib/site";

Font.register({
  family: "Geist",
  fonts: [
    { src: fontPath("Regular"), fontWeight: 400 },
    { src: fontPath("Medium"), fontWeight: 500 },
  ],
});
// Palavra cortada no fim da linha atrapalha a leitura, e mais ainda os robôs de triagem.
Font.registerHyphenationCallback((word) => [word]);

// As cores do tema claro do site.
const INK = "#141416";
const SOFT = "#5a5a55";
const LINE = "#dcdcd7";
const ACCENT = "#1a5bd0";
/** Coluna das datas e dos títulos de seção. */
const SIDE = 118;

const style = StyleSheet.create({
  // Sem juntar "fi" e "ff" numa letra só: alguns leitores de PDF perdem uma delas ("confirma" virava "confrma").
  page: { fontFeatureSettings: { liga: 0 }, paddingHorizontal: 44, paddingTop: 36, paddingBottom: 28, fontFamily: "Geist", fontSize: 9.2, lineHeight: 1.42, color: INK },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
  name: { fontSize: 27, fontWeight: 500, letterSpacing: -1, lineHeight: 1.1 },
  role: { fontSize: 13, color: ACCENT, marginTop: 3, letterSpacing: -0.2 },
  // Os seis contatos cabem em uma linha só.
  contact: { flexDirection: "row", flexWrap: "wrap", columnGap: 10, marginTop: 9, fontSize: 8.4, color: SOFT },
  link: { color: INK, textDecoration: "none" },
  row: { flexDirection: "row" },
  side: { width: SIDE, paddingRight: 14, flexShrink: 0, color: SOFT },
  main: { flex: 1 },
  section: { borderTopWidth: 0.75, borderTopColor: LINE, paddingTop: 8, marginTop: 10 },
  heading: { fontSize: 12.5, fontWeight: 500, letterSpacing: -0.25, lineHeight: 1.2, marginBottom: 6 },
  strong: { fontSize: 10.2, fontWeight: 500 },
  soft: { color: SOFT },
  item: { flexDirection: "row", marginTop: 1.5 },
  dot: { width: 9, color: SOFT },
});

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={style.section}>
      <Text style={style.heading}>{title}</Text>
      {children}
    </View>
  );
}

/** Uma linha com a data, ou o rótulo, à esquerda. */
function Row({ side, first, children }: { side: string; first?: boolean; children: ReactNode }) {
  return (
    <View wrap={false} style={[style.row, { marginTop: first ? 0 : 7 }]}>
      <Text style={style.side}>{side}</Text>
      <View style={style.main}>{children}</View>
    </View>
  );
}

const Points = ({ items }: { items: string[] }) =>
  items.map((item) => (
    <View key={item} style={style.item}>
      <Text style={style.dot}>•</Text>
      <Text style={style.main}>{item}</Text>
    </View>
  ));

/** Só no currículo: nas páginas, o contato é o formulário e o e-mail. */
const PHONE = { pt: "(22) 99617-2040", en: "+55 22 99617-2040", href: "tel:+5522996172040" };

const bare = (url: string) => url.replace(/^https:\/\//, "");

export async function renderResume(locale: AppLocale) {
  const { jobs, education, resume } = getContent(locale);
  const [meta, experience, tech] = await Promise.all([
    getTranslations({ locale, namespace: "meta" }),
    getTranslations({ locale, namespace: "experience" }),
    getTranslations({ locale, namespace: "tech" }),
  ]);
  const home = urlOf(locale, "/");
  const contacts = [
    { text: PHONE[locale], href: PHONE.href },
    { text: site.email, href: `mailto:${site.email}` },
    { text: bare(home), href: home },
    { text: bare(site.github), href: site.github },
    { text: bare(site.linkedin), href: site.linkedin },
  ];
  return renderToBuffer(
    <Document title={`${site.name}, ${resume.title}`} author={site.name} subject={meta("role")} language={locale === "pt" ? "pt-BR" : "en"}>
      <Page size="A4" style={style.page}>
        <View style={style.header}>
          <View style={style.main}>
            <Text style={style.name}>{site.name}</Text>
            <Text style={style.role}>{meta("role")}</Text>
          </View>
          <Svg viewBox="300 120 690 1075" width={24} height={37.4}>
            {/* O mesmo desenho de `LogoMark`. */}
            <Path fill={INK} d="M311 191L312 883L419 960L419 419L883 840L882 1015L645 1016L645 1185L977 1018L977 783L524 370L311 191Z" />
            <Path fill={INK} d="M511 585L511 725L797 985L839 985L840 883L511 585Z" />
            <Path fill={INK} d="M649 129L649 253L868 415L869 606L977 701L978 365L649 129Z" />
          </Svg>
        </View>
        <View style={style.contact}>
          <Text>{resume.place}</Text>
          {contacts.map(({ text, href }) => (
            <Link key={href} src={href} style={style.link}>
              {text}
            </Link>
          ))}
        </View>
        <Text style={{ marginTop: 11, fontSize: 10.2 }}>{resume.summary}</Text>

        <Section title={experience("title")}>
          {jobs.map((job, index) => (
            <Row key={job.company} side={job.period} first={index === 0}>
              <Text>
                <Text style={style.strong}>{job.company}</Text>
                <Text style={style.soft}>{`, ${job.role}`}</Text>
              </Text>
              <Text style={{ marginTop: 2 }}>{job.summary}</Text>
              <Points items={job.highlights} />
            </Row>
          ))}
        </Section>

        <Section title={resume.projectsTitle}>
          {resume.projects.map((project, index) => (
            <Row key={project.name} side={project.name} first={index === 0}>
              <Text style={style.strong}>{project.what}</Text>
              <Points items={project.points} />
              <Text style={[style.soft, { marginTop: 2 }]}>
                {project.stack}
                {". "}
                <Link src={project.href} style={{ color: ACCENT, textDecoration: "none" }}>
                  {bare(project.href)}
                </Link>
              </Text>
            </Row>
          ))}
        </Section>

        <Section title={tech("title")}>
          {RESUME_GROUPS.map(({ group, techs }, index) => (
            <View key={group} style={[style.row, { marginTop: index ? 2 : 0 }]}>
              <Text style={style.side}>{tech(`groups.${group}`)}</Text>
              <Text style={style.main}>{techs.map((id) => TECHS[id].name).join(", ")}</Text>
            </View>
          ))}
        </Section>

        <Section title={resume.educationTitle}>
          {education.map((item, index) => (
            <View key={item.course} style={[style.row, { marginTop: index ? 2 : 0 }]}>
              <Text style={style.side}>{item.period}</Text>
              <Text style={style.main}>
                <Text style={{ fontWeight: 500 }}>{item.course}</Text>
                <Text style={style.soft}>{`, ${item.school}`}</Text>
              </Text>
            </View>
          ))}
          <View style={[style.row, { marginTop: 2 }]}>
            <Text style={style.side}>{resume.languagesTitle}</Text>
            <Text style={style.main}>{resume.languages}</Text>
          </View>
        </Section>
      </Page>
    </Document>,
  );
}
