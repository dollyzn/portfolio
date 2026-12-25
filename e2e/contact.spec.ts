import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

test.use({ locale: "pt-BR", permissions: ["clipboard-read", "clipboard-write"] });

const MESSAGE = "Queria conversar sobre um sistema de pedidos.\nPode ser na segunda?";

/** Preenche tudo, com uma verificação de mentira no lugar da Cloudflare, e envia para um servidor que responde outra coisa. */
async function sendToNowhere(page: Page) {
  await page.addInitScript(() => {
    const turnstile = {
      render: (_box: unknown, options: { callback(token: string): void }) => {
        setTimeout(() => options.callback("token-de-teste"), 50);
        return "teste";
      },
      reset() {},
      remove() {},
      getResponse: () => "token-de-teste",
      isExpired: () => false,
      execute() {},
      ready: (run: () => void) => run(),
    };
    Object.assign(window, { turnstile });
  });
  await page.goto("/contato");
  await page.route("**/contato", (route) => (route.request().method() === "POST" ? route.fulfill({ contentType: "text/plain", body: "" }) : route.fallback()));
  await page.getByLabel("Nome", { exact: true }).fill("Ana & Bia");
  await page.getByLabel("E-mail", { exact: true }).fill("ana@exemplo.com");
  await page.getByLabel("Mensagem").fill(MESSAGE);
  await expect(async () => {
    await page.getByRole("button", { name: "Enviar mensagem" }).click();
    await expect(page.getByText("Sua mensagem não se perdeu.")).toBeVisible({ timeout: 1500 });
  }).toPass();
}

test("se o site não entrega, a mensagem continua ali e pode sair pelo e-mail da pessoa", async ({ page }) => {
  await sendToNowhere(page);
  await expect(page.getByLabel("Mensagem")).toHaveValue(MESSAGE);
  const href = await page.getByRole("link", { name: "Abrir no meu e-mail" }).getAttribute("href");
  const letter = new URL(href!);
  expect(letter.pathname).toBe("contato@nsantos.dev");
  expect(letter.searchParams.get("subject")).toBe("Projeto: Ana & Bia");
  expect(letter.searchParams.get("body")).toBe(`${MESSAGE}\n\nAna & Bia`.replaceAll("\n", "\r\n"));
  await page.getByRole("button", { name: "Copiar mensagem" }).click();
  await expect(page.getByText("Copiada.")).toBeVisible();
  expect((await page.evaluate(() => navigator.clipboard.readText())).replaceAll("\r\n", "\n")).toBe(`${MESSAGE}\n\nAna & Bia`);
});
