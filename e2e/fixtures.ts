import { test as base, expect } from "@playwright/test";

/** Avisos do widget da Cloudflare, dentro do iframe dela. O resto é problema nosso. */
const theirs = (url: string) => url.includes("challenges.cloudflare.com");

/** Um endereço que não existe de propósito: o navegador avisa do 404, e está certo. */
export const MISSING = "/nao-existe";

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
      // Os testes não dependem de outros sites nem mandam nada para eles.
      await page.route("https://challenges.cloudflare.com/**", (route) => route.fulfill({ contentType: "text/javascript", body: "" }));
      await page.route("https://dollyzn.github.io/**", (route) => route.fulfill({ contentType: "text/html", body: "<!doctype html><html lang=pt-BR><title>Recibo Livre</title><main><h1>Recibo</h1></main></html>" }));
      await use();
      expect(noise).toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
