import { expect, test } from "./fixtures";

// O Playwright esconde a barra de rolagem; no computador de verdade ela ocupa espaço, e o `vw` do Chrome a desconta.
test.use({ locale: "pt-BR", viewport: { width: 700, height: 800 }, launchOptions: { ignoreDefaultArgs: ["--hide-scrollbars"], args: ["--enable-experimental-web-platform-features"] } });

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

for (const [path, width] of [["/", 700], ["/", 1280], ["/", 1440], ["/react-menu", 1100], ["/experiencia", 1440]] as const)
  test(`o console vai de ponta a ponta e não mexe na página: ${path} em ${width}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width, height: 1000 });
    await page.goto(path, { waitUntil: "networkidle" });
    const places = () =>
      page.locator("h1, h2, article, [data-panel]").evaluateAll((all) =>
        all.filter((one) => !one.closest("dialog")).map((one) => {
          const { x, y, width, height } = one.getBoundingClientRect();
          return [x, y, width, height].map((value) => Math.round(value * 10) / 10).join(" ");
        }),
      );
    const before = await places();
    const box = page.getByRole("dialog", { name: "Console" });
    await expect(async () => {
      await page.keyboard.press("Control+k");
      await expect(box).toBeVisible({ timeout: 500 });
    }).toPass();
    expect(await box.evaluate((one) => [one.getBoundingClientRect().left, innerWidth - one.getBoundingClientRect().right])).toEqual([0, 0]);
    expect(await places()).toEqual(before);
    await page.keyboard.press("Escape");
    await expect(page.locator("html")).not.toHaveAttribute("data-wide");
    expect(await places()).toEqual(before);
  });

for (const kind of ["flash", "smoke"])
  test(`a ${kind} cobre a tela inteira, também no meio da troca de tema`, async ({ page }) => {
    // Mais alta que a página: a foto da troca de tema para onde a página acaba.
    await page.setViewportSize({ width: 1440, height: 1400 });
    await page.addInitScript(() => localStorage.setItem("nsantos:mira", '{"sound":false}'));
    await page.goto("/", { waitUntil: "networkidle" });
    const place = () => page.locator("h1").first().evaluate((one) => one.getBoundingClientRect().x);
    const before = await place();
    const box = page.getByRole("dialog", { name: "Console" });
    await expect(async () => {
      await page.keyboard.press("Control+k");
      await expect(box).toBeVisible({ timeout: 500 });
    }).toPass();
    await box.getByLabel("Comando").fill(kind);
    await page.keyboard.press("Enter");
    await page.keyboard.press("Escape");
    const layer = page.locator(`[data-grenade=${kind}][data-burst]`);
    await layer.waitFor({ timeout: 15_000 });
    expect(await layer.evaluate((one) => [one.clientWidth - innerWidth, one.clientHeight - innerHeight])).toEqual([0, 0]);
    expect(await place()).toBeCloseTo(before, 1);
    // Na troca, a camada é uma peça só dela, do tamanho da tela.
    const piece = await page.evaluate(async () => {
      const change = document.startViewTransition(() => {});
      await change.ready;
      const { width, height } = getComputedStyle(document.documentElement, "::view-transition-group(granada)");
      return [parseFloat(width) - innerWidth, parseFloat(height) - innerHeight];
    });
    expect(piece).toEqual([0, 0]);
    await expect(page.locator("[data-grenade]")).toHaveCount(0, { timeout: 15_000 });
    await expect(page.locator("html")).not.toHaveAttribute("data-wide");
    expect(await place()).toBeCloseTo(before, 1);
  });

test("na troca de tema a foto pega a página de ponta a ponta, e nada sai do lugar", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/", { waitUntil: "networkidle" });
  await page.waitForTimeout(1500);
  const place = () => page.locator("h1").first().evaluate((one) => one.getBoundingClientRect().x);
  const before = await place();
  const height = await page.locator("h1").first().evaluate((one) => one.getBoundingClientRect().height);
  for (const name of ["Usar tema escuro", "Usar tema claro"]) {
    const seen = await page.getByRole("button", { name }).evaluate(async (button) => {
      const start = document.startViewTransition.bind(document);
      const change = new Promise<ViewTransition>((done) => {
        document.startViewTransition = (update) => {
          const change = start(update);
          done(change);
          return change;
        };
      });
      (button as HTMLElement).click();
      const { ready, finished } = await change;
      document.startViewTransition = start;
      await ready;
      const half = { width: document.documentElement.getBoundingClientRect().width - innerWidth, x: document.querySelector("h1")!.getBoundingClientRect().x, height: document.querySelector("h1")!.getBoundingClientRect().height };
      await finished;
      return half;
    });
    expect(seen.width).toBe(0);
    expect(seen.x).toBeCloseTo(before, 1);
    expect(seen.height).toBeCloseTo(height, 1);
    await expect(page.locator("html")).not.toHaveAttribute("data-wide");
    expect(await place()).toBeCloseTo(before, 1);
  }
});
