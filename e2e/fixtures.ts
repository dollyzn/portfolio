import { test as base, expect } from "@playwright/test";
import { AIRS, type Kind, type Report } from "../src/island/weather";
import { opened } from "./pair";

/** Avisos do widget da Cloudflare, dentro do iframe dela. O resto é problema nosso. */
const theirs = (url: string) => url.includes("challenges.cloudflare.com");

/** Um endereço que não existe de propósito: o navegador avisa do 404, e está certo. */
export const MISSING = "/nao-existe";

/** O tempo de um lugar inventado, com o dia das 6 às 18. */
export const weather = (kind: Kind = "clear", more: Partial<Report> = {}): Report => ({ temperature: 27, kind, air: AIRS[kind], offset: -10_800, sunrise: 6, sunset: 18, ...more });

/** Todo teste falha se a página deixar erro ou aviso no console. */
export const test = base.extend<{ quiet: void }>({
  quiet: [
    async ({ page }, use) => {
      const noise: string[] = [];
      page.on("pageerror", (error) => noise.push(error.message));
      page.on("console", (message) => {
        if (["error", "warning"].includes(message.type()) && !theirs(message.location().url) && !message.location().url.endsWith(MISSING) && !/GPU stall|No available adapters/.test(message.text()))
          noise.push(message.text());
      });
      // Olhar a página por código conta como um clique para o navegador, e o Lab começaria a tocar sozinho:
      // aqui toda visita é a de quem abriu o link direto e ainda não tocou em nada.
      await page.addInitScript(() => Object.defineProperty(Navigator.prototype, "userActivation", { configurable: true, get: () => ({ hasBeenActive: false, isActive: false }) }));
      // Os testes não dependem de outros sites nem mandam nada para eles.
      await page.route("https://challenges.cloudflare.com/**", (route) => route.fulfill({ contentType: "text/javascript", body: "" }));
      await page.route("https://dollyzn.github.io/**", (route) => route.fulfill({ contentType: "text/html", body: "<!doctype html><html lang=pt-BR><title>Recibo Livre</title><main><h1>Recibo</h1></main></html>" }));
      // Nem do serviço de encontro: aqui a Fogueira fica sem ligação. Com gente, quem testa é `fire.spec.ts`.
      await page.routeWebSocket("**/encontro/fogueira", (line) => line.close());
      await page.route("**/api/clima", (route) => route.fulfill({ json: weather() }));
      await use();
      await Promise.all([...opened].map((context) => context.close()));
      opened.clear();
      expect(noise).toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
