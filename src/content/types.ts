export type Job = {
  company: string;
  /** Nome e anos curtos, para o cartão da home. */
  short: string;
  years: string;
  role: string;
  period: string;
  summary: string;
  highlights: string[];
};

export type Decision = {
  id: string;
  title: string;
  problem: string;
  decision: string;
  discarded: string;
  cost: string;
  adr: string;
  adrNumber: string;
};

export type Screen = { image: string; tab: string; alt: string };

/** O que só o currículo em PDF diz. O resto dele vem das páginas. */
export type Resume = {
  title: string;
  place: string;
  summary: string;
  projectsTitle: string;
  projects: { name: string; what: string; points: string[]; stack: string; href: string }[];
  educationTitle: string;
  languagesTitle: string;
  languages: string;
};

export type LocaleContent = {
  jobs: Job[];
  education: { course: string; school: string; period: string }[];
  resume: Resume;
  screens: Screen[];
  decisions: Decision[];
  colophon: { title: string; body: string }[];
};
