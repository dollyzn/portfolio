import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

// O endereço sem idioma segue o do navegador.
test.use({ locale: "pt-BR" });

async function download(page: Page, act: () => Promise<void>) {
  const event = page.waitForEvent("download");
  await act();
  const file = await event;
  return { name: file.suggestedFilename(), pdf: await readFile(await file.path(), "latin1") };
}

for (const [path, button, name, lang] of [
  ["/experiencia", "Baixar currículo (PDF)", "nata-santos-curriculo.pdf", "pt-BR"],
  ["/sobre", "Baixar currículo (PDF)", "nata-santos-curriculo.pdf", "pt-BR"],
  ["/en/experience", "Download resume (PDF)", "nata-santos-resume.pdf", "en"],
])
  test(`${path} baixa o currículo no idioma da página, em uma folha só`, async ({ page }) => {
    await page.goto(path);
    const file = await download(page, () => page.getByRole("link", { name: button }).click());
    expect(file.name).toBe(name);
    expect(file.pdf.startsWith("%PDF")).toBe(true);
    // Um texto maior no site não pode empurrar o currículo para a segunda página sem ninguém ver.
    expect(file.pdf).toMatch(/\/Type \/Pages\s*\/Count 1\s/);
    expect(file.pdf).toContain(`/Lang (${lang})`);
    expect(file.pdf).toContain("/URI (mailto:contato@nsantos.dev)");
    expect(file.pdf).toContain("/URI (tel:+5522996172040)");
  });

test("o console também baixa o currículo", async ({ page }) => {
  await page.goto("/");
  const box = page.getByRole("dialog", { name: "Console" });
  await expect(async () => {
    await page.keyboard.press("Backquote");
    await expect(box).toBeVisible({ timeout: 500 });
  }).toPass();
  await box.getByLabel("Comando").fill("currículo");
  const file = await download(page, () => box.getByLabel("Comando").press("Enter"));
  expect(file.name).toBe("nata-santos-curriculo.pdf");
  await expect(box.getByText("Baixando o currículo.")).toBeVisible();
});
