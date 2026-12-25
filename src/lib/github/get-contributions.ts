import snapshot from "@/content/contributions.json";
import { site } from "@/lib/site";
import { parseContributions, type Contributions } from "./contributions";

/** Atualiza uma vez por dia. Sem rede, ou se o GitHub mudar a página, vale a cópia do repositório. */
export async function getContributions(): Promise<Contributions> {
  try {
    const user = site.github.split("/").at(-1);
    const response = await fetch(`https://github.com/users/${user}/contributions`, {
      next: { revalidate: 86_400 },
      signal: AbortSignal.timeout(6_000),
    });
    if (response.ok) return parseContributions(await response.text()) ?? snapshot;
  } catch {
    // cai na cópia
  }
  return snapshot;
}
