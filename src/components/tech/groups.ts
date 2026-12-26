import type { TechId } from "./logos";

/** A ordem e os grupos da página de tecnologias. */
export const TECH_GROUPS = {
  interface: ["react", "next", "vue", "tailwind", "three", "electron"],
  server: ["node", "adonis", "rails", "laravel", "wordpress", "postgres", "redis"],
  languages: ["typescript", "javascript", "ruby", "php", "python", "java", "html", "css"],
  components: ["shadcn", "lucide", "animate", "magic", "bits", "aceternity"],
  tools: ["docker", "git", "grafana", "vite"],
} as const satisfies Record<string, readonly TechId[]>;

export const TECH_GROUP_IDS = Object.keys(TECH_GROUPS) as (keyof typeof TECH_GROUPS)[];

/**
 * O currículo lista só nomes e tem uma folha: ficam de fora os componentes prontos e
 * o que, sem dizer onde nem quanto, pareceria mais do que é.
 */
const NOT_IN_RESUME: readonly TechId[] = ["java", "vite"];
export const RESUME_GROUPS = (["languages", "interface", "server", "tools"] as const).map((group) => ({
  group,
  techs: TECH_GROUPS[group].filter((id: TechId) => !NOT_IN_RESUME.includes(id)),
}));
