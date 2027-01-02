import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

test.use({ locale: "pt-BR", actionTimeout: process.env.CI ? 40_000 : 8000 });
const PATH = "/lab/coisas-com-vida";
const LONG = { timeout: process.env.CI ? 30_000 : 10_000 };
type Face = { x: number; y: number; s: number; a: number; here: boolean; open: number; talking: boolean; mouth: [number, number]; nature: string };
const faces = async (page: Page) => JSON.parse((await page.locator(".lab-stage").getAttribute("data-faces")) ?? "[]") as Face[];
const count = (page: Page, many: number) => expect(page.locator(".lab-stage")).toHaveAttribute("data-cast", String(many), LONG);

/**
 * Uma câmera que anda devagar sobre uma parede com um quadro vermelho, e um microfone com alguém
 * falando. `__view` diz onde está o quadro vermelho na imagem da câmera.
 */
const sensors = (page: Page) =>
  page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async (wanted) => {
      if (wanted?.audio) {
        const audio = new AudioContext();
        await audio.resume();
        const [voice, syllables, gain] = [audio.createOscillator(), audio.createOscillator(), audio.createGain()];
        Object.assign(voice, { type: "sawtooth" });
        voice.frequency.value = 170;
        syllables.frequency.value = 3;
        gain.gain.value = 0.2;
        syllables.connect(gain.gain);
        const out = audio.createMediaStreamDestination();
        voice.connect(gain).connect(out);
        voice.start();
        syllables.start();
        return out.stream;
      }
      const canvas = Object.assign(document.createElement("canvas"), { width: 640, height: 480 });
      const c = canvas.getContext("2d")!;
      const wall = Array.from({ length: 160 }, (_, at) => ({ x: ((at * 97) % 1400) - 380, y: ((at * 61) % 900) - 210, r: 5 + (at % 7) * 4, tint: `hsl(${(at * 47) % 360} 30% ${30 + (at % 5) * 12}%)` }));
      const from = performance.now();
      setInterval(() => {
        const time = (performance.now() - from) / 1000;
        const view = { x: 320 + Math.sin(time * 0.7) * 90, y: 230 + Math.sin(time * 0.5) * 30 };
        Object.assign(window, { __view: view });
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.fillStyle = "#8fb5ae";
        c.fillRect(0, 0, 640, 480);
        c.translate(view.x - 320, view.y - 240);
        for (const { x, y, r, tint } of wall) {
          c.fillStyle = tint;
          c.beginPath();
          c.arc(x, y, r, 0, 7);
          c.fill();
        }
        c.fillStyle = "#c8402f";
        c.fillRect(250, 170, 140, 140);
        c.fillStyle = "#7d1f16";
        c.fillRect(250, 170, 140, 12);
      }, 40);
      return canvas.captureStream(25);
    };
  });

test("na mesa, um toque acorda, os olhos e a boca se arrastam, e cabem quatro", async ({ page }) => {
  await page.goto(PATH);
  await count(page, 2);
  const stage = page.locator(".lab-stage");
  const box = (await stage.boundingBox())!;
  await expect.poll(async () => (await faces(page)).length, LONG).toBe(2);
  const [mug] = await faces(page);
  // A chaleira está ao lado da caneca, e ainda dorme.
  await page.mouse.click(box.x + mug.x + mug.s * 5.2, box.y + mug.y + mug.s * 0.4);
  await count(page, 3);
  await expect.poll(async () => (await faces(page))[2]?.nature, LONG).toBe("grumpy");

  const at = (await faces(page))[0];
  await page.mouse.move(box.x + at.x, box.y + at.y + at.s * 0.72);
  await page.mouse.down();
  await page.mouse.move(box.x + at.x, box.y + at.y + at.s * 1.2, { steps: 5 });
  await page.mouse.up();
  await expect.poll(async () => (await faces(page))[0].mouth[1], LONG).toBeGreaterThan(1);

  // Só com o teclado: acorda mais dois, e o mais antigo volta a dormir.
  await page.keyboard.press("Enter");
  await count(page, 4);
  await page.keyboard.press("Enter");
  await count(page, 4);
  await expect.poll(async () => (await faces(page)).at(-1)!.nature, LONG).toBe("startled");
  const before = (await faces(page)).at(-1)!;
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("+");
  await expect.poll(async () => (await faces(page)).at(-1)!.y, LONG).toBeLessThan(before.y - 15);
  expect((await faces(page)).at(-1)!.s).toBeGreaterThan(before.s);
  await page.getByRole("button", { name: "Trocar de cara" }).click();
  await expect.poll(async () => (await faces(page)).at(-1)!.nature, LONG).not.toBe(before.nature);
  await page.getByRole("button", { name: "Tirar o rosto" }).click();
  await count(page, 3);
});

test("na câmera, o rosto nasce no objeto tocado e anda com ele", async ({ page }) => {
  await sensors(page);
  await page.goto(PATH);
  await count(page, 2);
  await page.getByRole("button", { name: "Ligar a câmera" }).click();
  await expect(page.getByText("Aponte para uma coisa e toque nela.")).toBeVisible(LONG);
  const box = (await page.locator(".lab-stage").boundingBox())!;
  /** Do quadro da câmera para a tela: a imagem cobre o palco inteiro. */
  const fit = Math.max(box.width / 640, box.height / 480);
  const thing = () => page.evaluate(() => (window as unknown as { __view: { x: number; y: number } }).__view);
  const place = ({ x, y }: { x: number; y: number }) => ({ x: box.width / 2 + (x - 320) * fit, y: box.height / 2 + (y - 240) * fit });
  const first = place(await thing());
  await page.mouse.click(box.x + first.x, box.y + first.y);
  await count(page, 1);
  const gaps: number[] = [];
  const places: number[] = [];
  for (let look = 0; look < 12; look++) {
    await page.waitForTimeout(300);
    const [[face], now] = await Promise.all([faces(page), thing()]);
    const real = place(now);
    gaps.push(Math.hypot(face.x - real.x, face.y - real.y) / fit);
    places.push(now.x);
    expect(face.here).toBe(true);
  }
  // A câmera andou, e o rosto não ficou para trás. A folga é o atraso de ler a tela de fora.
  expect(Math.max(...places) - Math.min(...places)).toBeGreaterThan(40);
  gaps.sort((one, two) => one - two);
  expect(gaps[6]).toBeLessThan(34);
  await page.getByRole("button", { name: "Desligar a câmera" }).click();
  await count(page, 2);
});

test("ele repete a fala da pessoa com a própria voz, e outro repete depois", async ({ page }) => {
  await sensors(page);
  await page.goto(PATH);
  await count(page, 2);
  await page.getByRole("button", { name: "Falar por ela" }).click();
  await expect(page.getByText("A voz fica neste aparelho")).toBeVisible();
  await page.getByRole("button", { name: "Ligar o microfone" }).click();
  const hold = page.getByRole("button", { name: "Segure e fale" });
  const spot = (await hold.boundingBox())!;
  await page.mouse.move(spot.x + 20, spot.y + 20);
  await page.mouse.down();
  // Enquanto a pessoa fala, a boca dele já acompanha.
  await expect.poll(async () => (await faces(page))[0].open, LONG).toBeGreaterThan(0.2);
  await page.waitForTimeout(900);
  await page.mouse.up();
  await expect.poll(async () => (await faces(page))[0].talking, LONG).toBe(true);
  await expect.poll(async () => (await faces(page))[0].talking, LONG).toBe(false);
  await page.keyboard.press("v");
  await page.getByRole("button", { name: "Repetir" }).click();
  await expect.poll(async () => (await faces(page))[1].talking, LONG).toBe(true);
});

test("uma foto serve no lugar da câmera, e o vídeo sai pronto do aparelho", async ({ page }) => {
  await page.goto(PATH);
  await count(page, 2);
  await page.locator("input[type=file]").setInputFiles({ name: "nada.png", mimeType: "image/png", buffer: Buffer.from("isto não é uma imagem") });
  await expect(page.getByRole("alert").filter({ hasText: "Não consegui abrir" })).toBeVisible();
  const photo = await page.evaluate(() => {
    const canvas = Object.assign(document.createElement("canvas"), { width: 1200, height: 900 });
    const c = canvas.getContext("2d")!;
    c.fillStyle = "#dfe6c8";
    c.fillRect(0, 0, 1200, 900);
    c.fillStyle = "#335c94";
    c.fillRect(420, 260, 360, 400);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  await page.locator("input[type=file]").setInputFiles({ name: "foto.png", mimeType: "image/png", buffer: Buffer.from(photo, "base64") });
  await expect(page.locator(".lab-stage")).toHaveAttribute("data-kind", "photo");
  await count(page, 0);
  const box = (await page.locator(".lab-stage").boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await count(page, 1);
  // O rosto coube no objeto: nem um ponto, nem a foto inteira.
  const fit = Math.max(box.width / 1200, box.height / 900);
  await expect.poll(async () => (await faces(page))[0]?.s / fit, LONG).toBeGreaterThan(100);
  expect((await faces(page))[0].s / fit).toBeLessThan(230);

  await page.getByRole("button", { name: "Gravar vídeo" }).click();
  await page.waitForTimeout(2000);
  await page.getByRole("button", { name: "Parar de gravar" }).click();
  await expect(page.getByText("Feito neste aparelho")).toBeVisible(LONG);
  const [video] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Guardar", exact: true }).click()]);
  expect(video.suggestedFilename()).toMatch(/^coisas-com-vida\.(webm|mp4)$/);
  expect((await readFile(await video.path())).length).toBeGreaterThan(5000);
  await page.getByRole("button", { name: "Descartar" }).click();
  await page.getByRole("button", { name: "Voltar para a mesa" }).click();
  await count(page, 2);
});
