import { expect, test } from "./fixtures";
import { faint, type Faint } from "./legible";
import { TOGETHER } from "./pair";
import { EXPERIMENTS } from "../src/lab/experiments";

// Uma tela menor basta para ler, e poupa quem desenha sem placa de vídeo.
test.use({ locale: "pt-BR", viewport: { width: 1024, height: 720 } });
test.describe.configure({ timeout: process.env.CI ? 180_000 : 60_000 });
/** Quantos botões diferentes apertar em cada um. Cada aperto pode revelar outros. */
const MOST = 9;

for (const { id, path } of EXPERIMENTS)
  test(`dá para ler tudo o que aparece em ${id}, nos dois temas e depois de mexer`, async ({ page }) => {
    // Uma segunda janela aberta ficaria desenhando até o fim, e é outra página: aqui só interessa esta.
    page.on("popup", (other) => void other.close());
    await page.goto(TOGETHER + path);
    const buttons = page.locator("[data-panel] button:visible:enabled");
    await expect(buttons.first()).toBeVisible();
    const [pressed, bad] = [new Set<string>(), [] as Faint[]];
    const known: Record<"light" | "dark", string[]> = { light: [], dark: [] };
    const look = async () => {
      for (const tone of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme: tone });
        await page.waitForTimeout(120);
        // Texto no meio da entrada ainda não é para ler.
        await page.evaluate(() => document.getAnimations().forEach((one) => Number.isFinite(one.effect?.getComputedTiming().endTime) && one.finish()));
        const before = [...known[tone]];
        let found = await faint(page, tone, known[tone]);
        // A cena pode ainda estar com as cores do tema anterior: o que acusou é olhado de novo depois de ela se pintar.
        for (let again = 0; again < 3 && found.length; again++) {
          await page.evaluate(() => new Promise((ready) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(ready, 250)))));
          const next = await faint(page, tone, [...before]);
          found = found.filter(({ name }) => next.some((one) => one.name === name));
        }
        bad.push(...found);
      }
    };
    await look();
    for (let turn = 0; turn < MOST; turn++) {
      const names = await buttons.evaluateAll((all) => all.map((one) => (one.textContent || one.getAttribute("aria-label") || "").trim().replace(/\d+/g, "0")));
      const at = names.findIndex((name) => !pressed.has(name));
      if (at < 0) break;
      pressed.add(names[at]);
      // Um botão que some no meio do caminho não é assunto deste teste.
      await buttons.nth(at).dispatchEvent("click", {}, { timeout: 2000 }).catch(() => {});
      await page.waitForTimeout(450);
      await look();
    }
    expect(bad, bad.map(({ name, tone, ratio, colour, under }) => `${tone}: "${name}" ${ratio}:1 (${colour} sobre ${under})`).join("\n")).toEqual([]);
  });

test("a conferência pega um botão ilegível, mesmo em cima de um desenho", async ({ page }) => {
  await page.goto("/lab/trem-da-madrugada");
  await expect(page.getByRole("button", { name: "Partir" })).toBeVisible();
  await page.addStyleTag({ content: ".lab-train .button-primary { background: #1c1a26; color: #3a3650; transition: none }" });
  const bad = await faint(page, "light", []);
  expect(bad.map(({ name }) => name)).toEqual(["Partir"]);
});
