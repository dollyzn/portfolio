import type { Page } from "@playwright/test";
import { compose, render } from "../src/lab/crickets/song";
import { write, type Word } from "../src/lab/crickets/words";
import { expect, test } from "./fixtures";
import { device } from "./pair";

test.describe.configure({ timeout: process.env.CI ? 180_000 : 60_000 });
test.use({ locale: "pt-BR" });
const PATH = "/lab/grilos";
const SLOW = process.env.CI ? 60_000 : 25_000;
const stage = (page: Page) => page.locator(".lab-stage");
const count = async (page: Page, name: string) => Number((await stage(page).getAttribute(`data-${name}`)) ?? 0);
const leaf = (page: Page, side: "mine" | "theirs") => page.locator(`[data-leaf=${side}]`);

/** O ar entre os celulares, de mentira: o que sai da caixa de um chega ao microfone do outro, mais baixo e um pouco depois. */
const air = () => {
  const wind = new BroadcastChannel("ar");
  const me = Math.random();
  Object.assign(window, { __tracks: [] as MediaStreamTrack[], __heard: null as null | ((block: Float32Array, rate?: number) => void) });
  const reach = window as unknown as { __tracks: MediaStreamTrack[]; __heard: ((block: Float32Array, rate?: number) => void) | null };
  const { connect } = AudioNode.prototype;
  const tapped = new WeakSet<BaseAudioContext>();
  AudioNode.prototype.connect = function (this: AudioNode, to: AudioNode | AudioParam, ...rest: number[]) {
    if (to instanceof AudioDestinationNode && to.context instanceof AudioContext && !(this.context as unknown as { __mic?: boolean }).__mic) {
      const from = this as AudioNode;
      const { context } = to;
      if (!tapped.has(context)) {
        tapped.add(context);
        void (context as AudioContext).audioWorklet.addModule("/lab/ouvido.js").then(() => {
          const ear = new AudioWorkletNode(context, "ouvido");
          ear.port.onmessage = ({ data }) => wind.postMessage({ me, data });
          connect.call(from, ear as never);
        });
      }
    }
    return connect.call(this, to as never, ...(rest as [])) as never;
  } as typeof AudioNode.prototype.connect;
  wind.onmessage = ({ data }) => data.me !== me && reach.__heard?.(data.data);
  navigator.mediaDevices.getUserMedia = async () => {
    const audio = Object.assign(new AudioContext(), { __mic: true });
    await audio.resume();
    const [out, far] = [audio.createMediaStreamDestination(), audio.createGain()];
    far.gain.value = 0.2;
    connect.call(far, out as never);
    let next = 0;
    reach.__heard = (block, rate = audio.sampleRate) => {
      const buffer = audio.createBuffer(1, block.length, rate);
      buffer.copyToChannel(new Float32Array(block), 0);
      const one = new AudioBufferSourceNode(audio, { buffer });
      connect.call(one, far as never);
      next = Math.max(next, audio.currentTime + 0.12);
      one.start(next);
      next += buffer.duration;
    };
    reach.__tracks.push(...out.stream.getTracks());
    return out.stream;
  };
};
/** Toca um canto pronto no microfone de mentira. `spoil` estraga um pedaço dele, de 0 a 1. */
async function play(page: Page, word: Word, spoil = 0) {
  const sound = render(compose(write(word, 5, 1)), 48_000);
  for (let at = Math.floor(sound.length * (1 - spoil)); at < sound.length; at++) sound[at] = 0;
  await page.evaluate(
    (samples) => {
      for (let at = 0; at < samples.length; at += 4800) (window as unknown as { __heard(block: Float32Array, rate: number): void }).__heard(Float32Array.from(samples.slice(at, at + 4800)), 48_000);
    },
    [...sound].map((value) => Math.round(value * 1e4) / 1e4),
  );
}
const listen = async (page: Page) => {
  await page.getByRole("button", { name: "Usar o microfone" }).click();
  await page.getByRole("button", { name: "Ligar o microfone" }).click();
  await expect(stage(page)).toHaveAttribute("data-far", "phone", { timeout: SLOW });
};

test("com o microfone negado, o grilo do mato entende e responde, e às vezes pede para repetir", async ({ page }) => {
  test.slow();
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      throw new DOMException("não", "NotAllowedError");
    };
  });
  await page.goto(PATH);
  await expect(stage(page).locator("canvas")).toBeVisible();
  await expect(page.getByText("Qualquer aparelho por perto pode ouvir e entender.")).toBeVisible();
  await page.getByRole("button", { name: "Usar o microfone" }).click();
  await expect(page.getByText("Nada é gravado nem enviado.")).toBeVisible();
  await page.getByRole("button", { name: "Ligar o microfone" }).click();
  await expect(page.getByText("O grilo do mato responde, e o seu canto")).toBeVisible();

  await page.getByRole("button", { name: "Oi!" }).click();
  await expect(leaf(page, "mine")).toHaveText("Oi!");
  await expect.poll(() => count(page, "got"), { timeout: SLOW }).toBe(1);
  await expect.poll(() => count(page, "replies"), { timeout: SLOW }).toBe(1);
  await expect(page.locator("[data-now=idle]")).toContainText("O outro grilo cantou:");
  // Só cabe o que o canto sabe dizer, e no máximo 14 letras.
  const box = page.getByLabel("Até 14 letras");
  await box.fill("pão de queijo quentinho");
  expect((await box.inputValue()).length).toBeLessThanOrEqual(14);
  await box.fill("pão de queijo");
  await box.press("Enter");
  await expect.poll(() => count(page, "replies"), { timeout: SLOW }).toBe(2);
  // Na terceira passa um vento: ele faz cara de dúvida, pede de novo, e só então mostra.
  await page.getByRole("button", { name: "Que fome" }).click();
  await expect.poll(() => count(page, "doubts"), { timeout: SLOW }).toBe(1);
  expect(await count(page, "got")).toBe(2);
  await expect(leaf(page, "theirs")).toHaveCount(0);
  await expect.poll(() => count(page, "got"), { timeout: SLOW }).toBe(3);
});

test("com o microfone, ele escreve só o que entendeu inteiro, e o que chega pela metade vira dúvida", async ({ page }) => {
  await page.addInitScript(air);
  await page.goto(PATH);
  await listen(page);
  await play(page, { kind: "text", text: "pao de queijo" }, 0.45);
  await expect.poll(() => count(page, "doubts"), { timeout: SLOW }).toBe(1);
  await expect(leaf(page, "theirs")).toHaveCount(0);
  await page.waitForTimeout(3500);
  await play(page, { kind: "text", text: "bolo de milho" });
  await expect(leaf(page, "theirs")).toHaveText("bolo de milho", { timeout: SLOW });
  expect(await count(page, "replies")).toBe(1);
  const live = () => page.evaluate(() => (window as unknown as { __tracks: MediaStreamTrack[] }).__tracks.filter(({ readyState }) => readyState === "live").length);
  expect(await live()).toBe(1);
  await page.getByRole("link", { name: "Lab", exact: true }).last().click();
  await expect(page).toHaveURL(/\/lab$/);
  expect(await live()).toBe(0);
});

test("dois celulares conversam só pelo som: nenhuma conexão é aberta entre eles", async ({ browser }) => {
  const { page: one, context, noise } = await device(browser, { viewport: { width: 1000, height: 760 } });
  const two = await context.newPage();
  const calls: string[] = [];
  for (const page of [one, two]) {
    await page.addInitScript(air);
    page.on("websocket", (line) => void calls.push(line.url()));
    page.on("request", (request) => void (request.method() === "POST" && calls.push(request.url())));
    await page.goto(PATH);
    await listen(page);
  }
  await one.bringToFront();
  await one.getByRole("button", { name: "Vem cá" }).click();
  await expect(leaf(two, "theirs")).toHaveText("Vem cá", { timeout: SLOW });
  // O outro canta de volta que entendeu.
  await expect.poll(() => count(one, "got"), { timeout: SLOW }).toBe(1);
  expect(await count(one, "doubts")).toBe(0);
  expect(calls).toEqual([]);
  expect(noise).toEqual([]);
  await context.close();
});
