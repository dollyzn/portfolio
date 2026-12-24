import { expect, test } from "./fixtures";

// O Playwright esconde a barra de rolagem; no computador de verdade ela ocupa espaço.
test.use({ locale: "pt-BR", viewport: { width: 700, height: 800 }, launchOptions: { ignoreDefaultArgs: ["--hide-scrollbars"] } });

test("abrir, fechar e desistir no meio não criam rolagem para o lado nem empurram a página", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  await page.evaluate(() => {
    document.documentElement.removeAttribute("data-intro");
    const seen = { sideways: 0, frames: 0, widths: [] as number[] };
    Object.assign(window, { seen });
    const look = () => {
      const { scrollWidth, clientWidth } = document.documentElement;
      seen.sideways = Math.max(seen.sideways, scrollWidth - clientWidth);
      const page = document.body.offsetWidth;
      if (!seen.widths.includes(page)) seen.widths.push(page);
      if (document.querySelector("[style*=clip-path]")) seen.frames++;
      requestAnimationFrame(look);
    };
    look();
  });
  expect(await page.evaluate(() => innerWidth - document.documentElement.clientWidth)).toBeGreaterThan(0);
  const box = (await page.locator("[data-morph=react-menu]").boundingBox())!;
  for (const wait of [1500, 150, 150]) {
    await page.mouse.click(box.x + 80, box.y + 50);
    await expect(page.locator("[data-panel]")).toBeAttached();
    await page.waitForTimeout(wait);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(wait);
  }
  await expect(page).toHaveURL("/");
  await expect(page.locator("[data-panel]")).toHaveCount(0);
  const seen = await page.evaluate(() => (window as unknown as { seen: { sideways: number; frames: number; widths: number[] } }).seen);
  expect(seen.frames).toBeGreaterThan(5);
  expect(seen.sideways).toBe(0);
  expect(seen.widths).toHaveLength(1);
});
