import type { TechId } from "./logos";

/** A ordem e os grupos da página de tecnologias, que o currículo também usa. */
export const TECH_GROUPS = {
  interface: ["react", "next", "typescript", "javascript", "tailwind", "three", "html", "css"],
  server: ["node", "adonis", "postgres", "redis"],
  tools: ["docker", "git", "grafana", "wordpress", "python"],
} as const satisfies Record<string, readonly TechId[]>;

export const TECH_GROUP_IDS = Object.keys(TECH_GROUPS) as (keyof typeof TECH_GROUPS)[];
