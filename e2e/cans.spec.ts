import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { device, onPath, pairUp, press } from "./pair";

test.describe.configure({ timeout: process.env.CI ? 300_000 : 120_000 });
test.use({ locale: "pt-BR" });
const PATH = "/lab/telefone-de-lata";

/** Um microfone de mentira, que fala três sílabas e faz uma pausa. */
const voice = () => {
  Object.assign(window, { __tracks: [] as MediaStreamTrack[] });
  navigator.mediaDevices.getUserMedia = async () => {
    const audio = new AudioContext();
    await audio.resume();
    const [tone, gate, out] = [audio.createOscillator(), audio.createGain(), audio.createMediaStreamDestination()];
    Object.assign(tone, { type: "sawtooth" });
    tone.frequency.value = 180;
    gate.gain.value = 0;
    tone.connect(gate).connect(out);
    tone.start();
    for (let at = audio.currentTime; at < audio.currentTime + 90; at += 1.2)
      for (const syllable of [0, 0.3, 0.7]) {
        gate.gain.setValueAtTime(0.4, at + syllable);
        gate.gain.setValueAtTime(0, at + syllable + 0.2);
      }
    (window as unknown as { __tracks: MediaStreamTrack[] }).__tracks.push(...out.stream.getTracks());
    return out.stream;
  };
};
const live = (page: Page) => page.evaluate(() => (window as unknown as { __tracks: MediaStreamTrack[] }).__tracks.filter(({ readyState }) => readyState === "live").length);
const openMic = async (page: Page) => {
  const folded = page.getByRole("button", { name: "Usar o microfone" });
  if (await folded.isVisible()) await folded.click();
  await page.getByRole("button", { name: "Ligar o microfone" }).click();
  await expect(page.getByRole("button", { name: "Segure e fale" })).toBeVisible();
};
const talk = async (page: Page, ms: number) => {
  await page.keyboard.down("Space");
  await expect(page.getByRole("button", { name: /Solte para mandar/ })).toBeVisible();
  await page.waitForTimeout(ms);
  await page.keyboard.up("Space");
};

test("com o microfone negado, bater na lata basta: o papagaio devolve o ritmo", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      throw new DOMException("não", "NotAllowedError");
    };
  });
  await page.goto(PATH);
  const stage = page.locator(".lab-stage");
  await expect(stage.locator("canvas")).toBeVisible();
  await expect(page.getByText("Nada é gravado nem enviado.")).toBeVisible();
  await page.getByRole("button", { name: "Ligar o microfone" }).click();
  await expect(page.getByText("O microfone não foi liberado.")).toBeVisible();
  await expect(page.getByText("Dá para bater na lata e beliscar o fio.")).toBeVisible();
  // Duas batidas, uma no botão e outra no teclado.
  await page.getByRole("button", { name: "Bater na lata" }).click();
  await page.keyboard.press("Enter");
  await expect(stage).toHaveAttribute("data-knocks", "2", { timeout: process.env.CI ? 90_000 : 30_000 });
  // Puxar a lata para trás estica o fio, e a seta para a direita afrouxa.
  const wire = page.getByRole("slider", { name: "Fio" });
  const before = Number(await stage.getAttribute("data-taut"));
  const box = (await stage.boundingBox())!;
  const can = { x: box.x + box.width * 0.37, y: box.y + box.height * 0.6 };
  await page.mouse.move(can.x, can.y);
  await page.mouse.down();
  await page.mouse.move(can.x - 160, can.y + 60, { steps: 8 });
  await page.mouse.up();
  await expect.poll(async () => Number(await stage.getAttribute("data-taut"))).toBeGreaterThan(before + 0.2);
  await expect(wire).toHaveAttribute("aria-valuetext", "esticado");
  await wire.press("Home");
  await expect(wire).toHaveAttribute("aria-valuetext", "frouxo");
  await expect.poll(async () => Number(await stage.getAttribute("data-taut"))).toBeLessThan(0.4);
});

test("sozinho, a voz vai e o papagaio repete, e o microfone desliga na saída", async ({ page }) => {
  await page.addInitScript(voice);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(PATH);
  const stage = page.locator(".lab-stage");
  await openMic(page);
  await talk(page, 1300);
  await expect(stage).toHaveAttribute("data-sent", "1");
  // Uma fala de cada vez: enquanto o eco vem, a lata só escuta.
  await expect(page.getByRole("button", { name: "Escute" })).toBeDisabled();
  await expect(stage).toHaveAttribute("data-heard", "1", { timeout: process.env.CI ? 90_000 : 30_000 });
  await expect(page.getByRole("button", { name: "Segure e fale" })).toBeEnabled();
  expect(await live(page)).toBe(1);
  await page.getByRole("link", { name: "Lab", exact: true }).last().click();
  await expect(page).toHaveURL(/\/lab$/);
  expect(await live(page)).toBe(0);
});

test("dois aparelhos conversam, direto e pelo servidor, e a tela diz por onde a voz passa", async ({ browser }) => {
  const one = await device(browser, { viewport: { width: 1000, height: 760 } });
  const two = await device(browser, { viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true });
  for (const { page } of [one, two]) await page.addInitScript(voice);
  await pairUp(one.page, two.page, PATH);
  await onPath(one.page, "direct");
  const [here, there] = [one, two].map(({ page }) => page.locator(".lab-stage"));
  for (const stage of [here, there]) await expect(stage).toHaveAttribute("data-far", "person");
  await expect(one.page.getByText("A voz vai direto de um aparelho para o outro.")).toBeVisible();
  await openMic(one.page);
  await talk(one.page, 1800);
  await expect(there).toHaveAttribute("data-heard", "1", { timeout: process.env.CI ? 90_000 : 30_000 });
  await expect(here).toHaveAttribute("data-heard", "0");

  // Quem puxa de um lado estica o fio dos dois.
  const slack = Number(await there.getAttribute("data-taut"));
  await one.page.getByRole("slider", { name: "Fio" }).fill("100");
  await expect.poll(async () => Number(await there.getAttribute("data-taut"))).toBeGreaterThan(slack + 0.3);

  await press(one.page, "VPS");
  await onPath(two.page, "relay");
  await two.page.getByRole("button", { name: "Usar o microfone" }).click();
  await expect(two.page.getByText("A voz passa pelo servidor do site, que só repassa.")).toBeVisible();
  await openMic(two.page);
  await expect(two.page.locator("[data-way=relay]")).toBeVisible();
  await talk(two.page, 1800);
  await expect(here).toHaveAttribute("data-heard", "1", { timeout: process.env.CI ? 90_000 : 30_000 });
  // Uma batida também atravessa.
  await two.page.keyboard.press("Space");
  await expect(here).toHaveAttribute("data-knocks", "1");
  await one.page.getByRole("button", { name: "Desligar", exact: true }).click();
  await expect(here).toHaveAttribute("data-far", "echo");
  await expect(there).toHaveAttribute("data-far", "echo");
  for (const { noise } of [one, two]) expect(noise).toEqual([]);
});
