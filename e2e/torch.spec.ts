import { expect, test } from "./fixtures";
import { device, onPath, pairUp } from "./pair";

test.describe.configure({ mode: "default", timeout: process.env.CI ? 180_000 : 60_000 });
test.use({ locale: "pt-BR" });

test("sozinho, as setas movem a luz, e o farol aceso conta como achado", async ({ page }) => {
  await page.goto("/lab/lanterna");
  const stage = page.locator(".lab-stage");
  await expect(stage.locator("canvas")).toBeVisible();
  await expect(page.getByText("Seis coisas aqui só aparecem para quem procura.")).toBeVisible();
  // A luz fica na parede, perto do quadro das luas, e não em cima do farol.
  await page.mouse.move(430, 560);
  for (let time = 0; time < 3; time++) await page.keyboard.press("ArrowLeft");
  await expect(page.getByText("O farol só acende quando ninguém olha.")).toBeVisible({ timeout: 30_000 });
  await expect(stage).toHaveAttribute("data-found", /[1-6]/);
  const lamp = page.getByRole("button", { name: "Lanterna", exact: true });
  await expect(lamp).toHaveAttribute("aria-pressed", "true");
  await lamp.click();
  await expect(lamp).toHaveAttribute("aria-pressed", "false");
});

test("o celular vira a lanterna do museu no computador, com o sensor negado ou não", async ({ browser }) => {
  const screen = await device(browser, { viewport: { width: 900, height: 620 } });
  const phone = await device(browser, { viewport: { width: 390, height: 760 }, screen: { width: 390, height: 760 }, hasTouch: true, isMobile: true });
  await phone.page.addInitScript(() => Object.assign(DeviceOrientationEvent, { requestPermission: async () => "denied" }));
  await pairUp(screen.page, phone.page, "/lab/lanterna");
  await onPath(screen.page, "direct");
  const lens = phone.page.locator(".lab-torch-lens");
  await expect(lens).toBeVisible();
  await expect(screen.page.locator(".lab-stage canvas")).toBeVisible();
  // O celular não desenha o museu, só a lente.
  await expect(phone.page.locator(".lab-stage canvas")).toHaveCount(0);
  await phone.page.getByRole("button", { name: "Usar o movimento" }).click();
  await expect(phone.page.getByText("O sensor de movimento não foi liberado.")).toBeVisible();
  // Sem o sensor, o dedo na lente leva a luz até o mar, e o achado aparece nos dois.
  const box = (await lens.boundingBox())!;
  await phone.page.mouse.move(box.x + 60, box.y + 120);
  await phone.page.mouse.down();
  await phone.page.mouse.move(box.x + 215, box.y + 96, { steps: 12 });
  await phone.page.mouse.up();
  await expect(screen.page.locator(".lab-stage")).toHaveAttribute("data-found", /[1-6]/, { timeout: 40_000 });
  await expect(phone.page.getByRole("status").filter({ hasText: /farol|baleia|pássaro|uvas|tela guardou/ })).toBeVisible();
  for (const { noise } of [screen, phone]) expect(noise).toEqual([]);
});
