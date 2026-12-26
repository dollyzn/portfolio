import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/*
 * Saiu uma versão nova com a aba aberta: tudo que a página ainda não baixou
 * sumiu do servidor. Sem o `quiet` das outras: aqui o console reclama mesmo.
 */
async function outdated(page: Page, path: string) {
  let loads = 0;
  page.on("domcontentloaded", () => loads++);
  const html = await (await page.request.get(path)).text();
  await page.route("https://challenges.cloudflare.com/**", (route) => route.fulfill({ contentType: "text/javascript", body: "" }));
  await page.route("**/_next/static/chunks/*.js", (route) => (loads < 2 && !html.includes(new URL(route.request().url()).pathname) ? route.fulfill({ status: 404, body: "" }) : route.continue()));
  await page.goto(path);
  return () => loads;
}

const contact = (page: Page) => page.locator('[data-home] a[href="/contato"]').first();
const justReloaded = (page: Page) => page.addInitScript(() => sessionStorage.setItem("nsantos:recarregou", String(Date.now())));

test("aba da versão anterior: a tela recarrega sozinha e abre", async ({ page }) => {
  const loads = await outdated(page, "/");
  await contact(page).click();
  await expect(page.getByLabel("Mensagem")).toBeVisible();
  await expect(page).toHaveURL("/contato");
  expect(loads()).toBe(2);
});

test("com o servidor reiniciando, espera ele voltar para recarregar", async ({ page }) => {
  let asked = 0;
  await outdated(page, "/");
  await page.route("**/contato", (route) => (route.request().method() === "HEAD" && ++asked < 2 ? route.fulfill({ status: 502 }) : route.fallback()));
  await contact(page).click();
  await expect(page.getByText("O site ganhou uma versão nova. Recarregando…")).toBeVisible();
  await expect(page.getByLabel("Mensagem")).toBeVisible();
  expect(asked).toBe(2);
});

test("se recarregar não adiantou, mostra a tela de erro em vez de insistir", async ({ page }) => {
  await justReloaded(page);
  const loads = await outdated(page, "/");
  await contact(page).click();
  await expect(page.getByRole("heading", { name: "Esta página não carregou" })).toBeVisible();
  // A tela terminou de abrir: antes disso o axe mede cores no meio da transição.
  await expect(page.locator("[data-panel]:not([data-moving])")).toBeVisible();
  expect((await new AxeBuilder({ page }).include("[data-panel]").analyze()).violations).toEqual([]);
  expect(loads()).toBe(1);
  await page.getByRole("button", { name: "Recarregar" }).click();
  await expect(page.getByLabel("Mensagem")).toBeVisible();
  expect(loads()).toBe(2);
});

test("da tela de erro dá para voltar para o início", async ({ page }) => {
  await justReloaded(page);
  await outdated(page, "/en");
  await page.locator('[data-home] a[href="/en/contact"]').first().click();
  await expect(page.getByRole("heading", { name: "This page didn't load" })).toBeVisible();
  await page.getByRole("link", { name: "Back to home", exact: true }).click();
  await expect(page).toHaveURL("/en");
  await expect(page.locator("[data-panel]")).toHaveCount(0);
});

test("sem o arquivo do Pipo, a home continua de pé", async ({ page }) => {
  const lost = page.waitForResponse((answer) => answer.status() === 404 && answer.url().includes("/_next/static/chunks/"));
  const loads = await outdated(page, "/");
  await lost;
  await page.locator("[data-morph=react-menu]").scrollIntoViewIfNeeded();
  // O Pipo só é pedido depois que a página assenta.
  await page.waitForTimeout(2000);
  await expect(page.locator("[data-home] h1")).toBeVisible();
  expect(loads()).toBe(1);
});

test("o jogo recarrega em vez de culpar o navegador", async ({ page }) => {
  test.slow();
  const loads = await outdated(page, "/mira");
  await expect.poll(loads).toBe(2);
  // O botão só aparece com o 3D montado, e sem placa de vídeo isso demora.
  await expect(page.getByRole("button", { name: "Começar" })).toBeVisible({ timeout: 40_000 });
  await expect(page.getByText("O 3D não abriu.")).toHaveCount(0);
  expect(loads()).toBe(2);
});
