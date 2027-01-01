import { expect, test } from "./fixtures";

test.use({ locale: "pt-BR", permissions: ["clipboard-read", "clipboard-write"] });
test.describe.configure({ timeout: process.env.CI ? 180_000 : 60_000 });
const PATH = "/lab/bilhete-no-vidro";

test("o bilhete vira link, não passa pelo servidor e só aparece com o sopro", async ({ page, browser }) => {
  await page.goto(PATH);
  const stage = page.locator(".lab-stage");
  await expect(stage.locator("canvas")).toBeVisible();
  const make = page.getByRole("button", { name: "Criar o link" });
  await expect(make).toBeDisabled();
  await page.mouse.move(400, 240);
  await page.mouse.down();
  for (let step = 0; step < 12; step++) await page.mouse.move(400 + step * 30, 240 + (step % 2) * 40);
  await page.mouse.up();
  await expect(stage).toHaveAttribute("data-strokes", "1");
  await page.getByPlaceholder("Ou digite aqui").fill("<b>volto já</b>");
  await make.click();
  await expect(page.getByText("Qualquer pessoa com o link consegue ler")).toBeVisible();
  await page.getByRole("button", { name: "Copiar o link" }).click();
  await expect(page.getByText("Copiado")).toBeVisible();
  const link = await page.evaluate(() => navigator.clipboard.readText());
  expect(link).toMatch(/\/lab\/bilhete-no-vidro#bilhete=[\w-]+$/);

  // Outra pessoa, em outro navegador e em uma tela menor.
  const other = await browser.newContext({ locale: "pt-BR", viewport: { width: 390, height: 760 } });
  const reader = await other.newPage();
  const asked: string[] = [];
  reader.on("request", (request) => void asked.push(request.url() + (request.postData() ?? "")));
  await reader.goto(link);
  const glass = reader.locator(".lab-stage");
  await expect(glass).toHaveAttribute("data-mode", "read");
  await expect(glass).toHaveAttribute("data-seen", "0.0");
  await expect(reader.getByText("volto já")).toHaveCount(0);
  await reader.getByRole("button", { name: "Soprar" }).click();
  // O que veio no link é só texto: nada dele vira página.
  await expect(reader.getByText("O bilhete diz: <b>volto já</b>")).toBeAttached({ timeout: 20_000 });
  await expect(reader.getByText("Quem escreveu foi a pessoa que mandou o link")).toBeVisible();
  const secret = link.split("bilhete=")[1];
  expect(asked.filter((url) => url.includes(secret))).toEqual([]);
  await reader.getByRole("button", { name: "Responder" }).click();
  await expect(glass).toHaveAttribute("data-mode", "write");
  expect(new URL(reader.url()).hash).toBe("");
  await other.close();
});

test("o cursor também revela, e link estragado avisa", async ({ page }) => {
  await page.goto(`${PATH}#bilhete=AQJvaQA`);
  const stage = page.locator(".lab-stage");
  await expect(stage).toHaveAttribute("data-mode", "read");
  await page.mouse.move(500, 200);
  await page.mouse.down();
  for (let step = 0; step < 90 && (await stage.getAttribute("data-seen")) !== "1.0"; step++) await page.mouse.move(640 + Math.sin(step / 2) * 260, 130 + step * 4);
  await page.mouse.up();
  await expect(page.getByText("O bilhete diz: oi")).toBeAttached({ timeout: 20_000 });
  await page.goto("/lab");
  await page.goto(`${PATH}#bilhete=AQJvaQ`);
  await expect(page.getByText("Este link chegou incompleto.")).toBeVisible();
  await expect(stage).toHaveAttribute("data-mode", "write");
});

test("com o microfone negado, o botão Soprar lê o bilhete", async ({ page }) => {
  await page.addInitScript(() => void (navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("não", "NotAllowedError"))));
  await page.goto(`${PATH}#bilhete=AQJvaQA`);
  const card = page.locator("#lab-controls section");
  await expect(card).toContainText("O som é ouvido neste aparelho");
  await card.getByRole("button", { name: "Ligar o microfone" }).click();
  await expect(card).toContainText("O microfone não foi liberado");
  await page.getByRole("button", { name: "Soprar" }).click();
  await expect(page.getByText("O bilhete diz: oi")).toBeAttached({ timeout: 20_000 });
});
