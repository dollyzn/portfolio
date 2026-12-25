import { expect, test } from "./fixtures";

test.use({ locale: "pt-BR" });

test("o comprovante vira recibo, e o que não dá para ler fica para completar", async ({ page }) => {
  await page.goto("/recibo-livre");
  const demo = page.getByRole("group", { name: "Do comprovante ao recibo" });
  const receipt = demo.getByRole("figure", { name: "Recibo montado" });
  const says = demo.getByRole("status");
  await expect(receipt).not.toContainText("R$ 180,00");

  await demo.getByRole("button", { name: "Ler o comprovante" }).click();
  await expect(says).toContainText("Pronto: valor, data", { timeout: 15_000 });
  for (const text of ["R$ 180,00", "21/10/2026, às 14:53", "Padaria Exemplo", "Maria Exemplo da Silva", "123.456.789-09"]) await expect(receipt).toContainText(text);

  await demo.getByRole("textbox", { name: /O recibo é de quê/ }).fill("Doces da festa");
  await expect(receipt).toContainText("Doces da festa");

  await demo.getByRole("button", { name: "Ler outro" }).click();
  await expect(says).toContainText("O app não adivinha", { timeout: 15_000 });
  await expect(receipt).toContainText("R$ 1.250,00");
  await expect(receipt.getByText("a completar")).toHaveCount(2);
});

test("o app aberto na página segue o tema do site", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  // Um app de mentira que avisa que acordou e mostra o tema que recebe.
  const app = `<!doctype html><html lang=pt-BR><title>Recibo Livre</title><main><h1>Tema</h1><p>nenhum</p></main>
    <script>addEventListener("message", (event) => (document.querySelector("p").textContent = event.data.tema)); parent.postMessage({ type: "recibo-livre:pronto" }, "*")</script></html>`;
  await page.route("https://dollyzn.github.io/**", (route) => route.fulfill({ contentType: "text/html", body: app }));
  await page.goto("/recibo-livre");
  const theme = page.frameLocator('iframe[title="Recibo Livre"]').locator("p");
  await expect(theme).toHaveText("light");
  await page.keyboard.press("Control+k");
  await page.keyboard.type("tema");
  await page.keyboard.press("Enter");
  await expect(theme).toHaveText("dark");
});

test.describe("com movimento reduzido", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });
  test("o cartão mostra o recibo pronto e a leitura é direta", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("[data-morph=recibo]").getByText("Recibo pronto")).toBeVisible();
    await page.goto("/recibo-livre");
    const demo = page.getByRole("group", { name: "Do comprovante ao recibo" });
    await demo.getByRole("button", { name: "Ler o comprovante" }).click();
    await expect(demo.getByRole("status")).toContainText("Pronto: valor, data", { timeout: 1000 });
  });
});
