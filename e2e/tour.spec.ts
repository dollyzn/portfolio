import { EXPERIMENTS } from "../src/lab/experiments";
import { TOUR } from "../src/lab/tour";
import { expect, test } from "./fixtures";

const pathOf = (id: string) => EXPERIMENTS.find((one) => one.id === id)!.path;

test.describe("visita guiada", () => {
  test.use({ locale: "pt-BR" });

  test("começa na galeria, passa pelas cinco paradas e se despede", async ({ page }) => {
    test.slow();
    await page.goto("/lab");
    await page.getByRole("link", { name: "Visita de 3 minutos" }).click();
    for (const [at, stop] of TOUR.entries()) {
      await expect(page).toHaveURL(new RegExp(`${pathOf(stop)}\\?visita`));
      const guide = page.getByRole("complementary", { name: "Visita guiada" });
      await expect(guide).toContainText(`Parada ${at + 1} de ${TOUR.length}.`);
      await expect(page.locator(".lab-stage :is(canvas, svg)").first()).toBeVisible();
      if (at < TOUR.length - 1) await page.getByRole("link", { name: /^Seguir/ }).click();
    }
    await page.getByRole("button", { name: "Terminar" }).click();
    const end = page.getByRole("dialog", { name: "Foi a visita" });
    await expect(end.getByRole("link", { name: "Ver os projetos" })).toBeVisible();
    await end.getByRole("link", { name: "Ver o Lab inteiro" }).click();
    await expect(page).toHaveURL(/\/lab$/);
  });

  test("dá para sair no meio, e o experimento continua aberto", async ({ page }) => {
    await page.goto(`${pathOf("domino")}?visita`);
    await page.getByRole("button", { name: "Sair da visita" }).click();
    await expect(page).toHaveURL(new RegExp(`${pathOf("domino")}$`));
    await expect(page.getByRole("complementary", { name: "Visita guiada" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: /^Próximo/ })).toBeVisible();
  });

  test("quem não está na visita não vê nada dela", async ({ page }) => {
    await page.goto(pathOf("train"));
    await expect(page.getByRole("link", { name: /^Próximo/ })).toBeVisible();
    await expect(page.getByRole("complementary", { name: "Visita guiada" })).toHaveCount(0);
  });

  for (const width of [320, 390, 800])
    test(`em ${width} px, a faixa cabe e não cobre o título`, async ({ page }) => {
      await page.setViewportSize({ width, height: 720 });
      for (const stop of TOUR) {
        await page.goto(`${pathOf(stop)}?visita`);
        const guide = (await page.getByRole("complementary", { name: "Visita guiada" }).boundingBox())!;
        const title = (await page.getByRole("heading", { level: 1 }).boundingBox())!;
        expect(guide.x, stop).toBeGreaterThanOrEqual(0);
        expect(guide.x + guide.width, stop).toBeLessThanOrEqual(width);
        expect(guide.y + guide.height, stop).toBeLessThan(title.y);
        const back = (await page.getByRole("link", { name: "Lab", exact: true }).boundingBox())!;
        const tools = (await page.locator("[data-lab-tools]").boundingBox())!;
        expect(back.x + back.width, stop).toBeLessThanOrEqual(tools.x);
      }
    });
});

test("em inglês, a visita fica em inglês", async ({ page }) => {
  await page.goto("/en/lab");
  await page.getByRole("link", { name: "3-minute tour" }).click();
  await expect(page).toHaveURL(/\/en\/lab\/drawn-record\?visita/);
  await expect(page.getByRole("link", { name: /^Continue/ })).toBeVisible();
});
