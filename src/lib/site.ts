const reactMenu = "https://github.com/dollyzn/react-menu";

export const site = {
  name: "Natã Santos",
  email: "contato@nsantos.dev",
  github: "https://github.com/dollyzn",
  linkedin: "https://linkedin.com/in/natasantos",
  repo: "https://github.com/dollyzn/portfolio",
  url: process.env.NEXT_PUBLIC_SITE_URL ?? "https://nsantos.dev",
} as const;

export const projects = {
  reactMenu,
  decisions: `${reactMenu}/tree/main/docs/decisions`,
  adr: (file: string) => `${reactMenu}/blob/main/docs/decisions/${file}.md`,
  source: (path: string) => `${reactMenu}/blob/main/${path}`,
  chatwoot: "https://github.com/chatwoot/chatwoot/pulls?q=author%3Adollyzn",
  recibo: { repo: "https://github.com/dollyzn/recibo-livre", app: "https://dollyzn.github.io/recibo-livre/gerar/" },
} as const;
