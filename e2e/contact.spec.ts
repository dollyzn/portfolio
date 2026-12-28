import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

test.use({ locale: "pt-BR", permissions: ["clipboard-read", "clipboard-write"] });

const MESSAGE = "Queria conversar sobre um sistema de pedidos.\nPode ser na segunda?";

/** A resposta de um envio que deu certo, no formato das ações do Next. */
const DELIVERED = '0:{"a":"$@1","f":"","b":"x"}\n1:{"ok":true}\n';

/** Preenche tudo, com uma verificação de mentira no lugar da Cloudflare, e responde ao envio com `answer`. */
async function fillIn(page: Page, answer: { contentType: string; body: string }) {
  await page.addInitScript(() => {
    const turnstile = {
      render: (_box: unknown, options: { callback(token: string): void }) => {
        setTimeout(() => {
          options.callback("token-de-teste");
          document.documentElement.dataset.verified = "";
        }, 50);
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
  await page.route("**/contato", (route) => (route.request().method() === "POST" ? route.fulfill(answer) : route.fallback()));
  await page.getByLabel("Nome", { exact: true }).fill("Ana & Bia");
  await page.getByLabel("E-mail", { exact: true }).fill("ana@exemplo.com");
  await page.getByLabel("Mensagem").fill(MESSAGE);
  await page.locator("[data-verified]").waitFor();
}

/** O servidor responde outra coisa: a mensagem não foi entregue. */
async function sendToNowhere(page: Page) {
  await fillIn(page, { contentType: "text/plain", body: "" });
  await page.getByRole("button", { name: "Enviar mensagem" }).click();
  await expect(page.getByText("Sua mensagem não se perdeu.")).toBeVisible();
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

test("a carta escreve junto, e troca o selo com o assunto", async ({ page }) => {
  await fillIn(page, { contentType: "text/plain", body: "" });
  const letter = page.locator("[data-letter=idle]");
  await expect(letter).toContainText("ana@exemplo.com");
  await expect(letter).toContainText("Pode ser na segunda?");
  await expect(letter.locator(".stamp")).toHaveText("Projeto");
  await page.getByRole("radio", { name: "Vaga" }).check();
  await expect(letter.locator(".stamp")).toHaveText("Vaga");
});

test("a mensagem comprida mostra a última linha, sem sair da folha", async ({ page }) => {
  await page.goto("/contato");
  await page.getByLabel("Mensagem").fill(`${"Uma linha a mais.\n".repeat(40)}Fim.`);
  const [body, text] = await Promise.all([page.locator(".sheet-body").boundingBox(), page.locator(".sheet-body p").boundingBox()]);
  expect(text!.height).toBeGreaterThan(body!.height);
  expect(Math.abs(text!.y + text!.height - (body!.y + body!.height))).toBeLessThan(12);
});

for (const width of [1440, 390])
  test(`em ${width}px, a carta entregue vira envelope carimbado, e dá para escrever outra`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await fillIn(page, { contentType: "text/x-component", body: DELIVERED });
    if (width < 640) await expect(page.locator("[data-letter]")).toBeHidden();
    await page.getByRole("button", { name: "Enviar mensagem" }).click();
    await expect(page.getByRole("heading", { name: "Chegou." })).toBeFocused();
    await expect(page.locator("[data-letter=sent] .postmark")).toBeVisible();
    await page.getByRole("button", { name: "Enviar outra" }).click();
    await expect(page.getByRole("radio", { name: "Projeto" })).toBeFocused();
    await expect(page.getByLabel("Mensagem")).toHaveValue("");
    await expect(page.locator("[data-letter=idle]")).not.toContainText("ana@exemplo.com");
  });

test("se não entrega, o envelope reabre e a mesma folha volta, sem mudar de tamanho", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await fillIn(page, { contentType: "text/plain", body: "" });
  const sheet = page.locator(".letter-paper .sheet");
  await page.waitForTimeout(900);
  const before = await sheet.boundingBox();
  await sheet.evaluate((node) => node.setAttribute("data-same", ""));
  await page.getByRole("button", { name: "Enviar mensagem" }).click();
  await expect(page.locator(".envelope")).toBeAttached();
  await expect(page.getByText("Sua mensagem não se perdeu.")).toBeVisible();
  // O aviso já está na tela, e o envelope ainda volta o filme.
  expect(await page.locator(".packet").evaluate((node) => node.getAnimations()[0].playState)).toBe("paused");
  await expect(page.locator(".envelope")).toHaveCount(0);
  await expect(page.locator(".letter-paper .sheet[data-same]")).toBeVisible();
  const after = await sheet.boundingBox();
  expect(Math.abs(after!.width - before!.width)).toBeLessThan(3);
});

test("com menos movimento, a falha e o envio trocam direto", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await sendToNowhere(page);
  await expect(page.locator(".envelope")).toHaveCount(0);
  await expect(page.locator(".letter-paper")).toBeVisible();
});

test("o botão ao lado do endereço copia o e-mail", async ({ page }) => {
  await page.goto("/contato");
  await page.getByRole("button", { name: "Copiar e-mail" }).click();
  await expect(page.getByText("E-mail copiado.")).toBeAttached();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("contato@nsantos.dev");
});
