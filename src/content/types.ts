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

export type Screen = { image: string; tab: string; title: string; body: string; alt: string };

export type LocaleContent = {
  jobs: Job[];
  education: { course: string; school: string; period: string }[];
  screens: Screen[];
  decisions: Decision[];
  colophon: { title: string; body: string }[];
};
