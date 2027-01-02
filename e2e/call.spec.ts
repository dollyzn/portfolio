import type { Page } from "@playwright/test";
import { drawnFace } from "./face";
import { expect, test } from "./fixtures";
import { device, onPath, pairUp, press } from "./pair";

test.describe.configure({ timeout: process.env.CI ? 180_000 : 60_000 });
test.use({ locale: "pt-BR" });
const PATH = "/lab/chamada-desenhada";
const SLOW = process.env.CI ? 45_000 : 15_000;

type Watch = { sent: string[]; odd: string[]; peers: RTCPeerConnection[]; tracks: MediaStreamTrack[] };
/** Uma câmera com um rosto desenhado, uma voz de mentira e um fiscal: guarda tudo que sai do aparelho. */
const watch = () => {
  const seen: Watch = { sent: [], odd: [], peers: [], tracks: [] };
  Object.assign(window, { __watch: seen });
  const note = (data: unknown) => (typeof data === "string" ? seen.sent.push(data) : seen.odd.push(Object.prototype.toString.call(data)));
  for (const kind of [WebSocket, RTCDataChannel]) {
    const { send } = kind.prototype;
    kind.prototype.send = function (data: string) {
      note(data);
      send.call(this, data);
    };
  }
  const Peer = window.RTCPeerConnection;
  if (Peer)
    window.RTCPeerConnection = class extends Peer {
      constructor(options?: RTCConfiguration) {
        super(options);
        seen.peers.push(this);
      }
    };
  navigator.mediaDevices.getUserMedia = async (wanted) => {
    let stream: MediaStream;
    if (wanted?.video) {
      stream = window.__face();
    } else {
      const audio = new AudioContext();
      await audio.resume();
      const [tone, out] = [audio.createOscillator(), audio.createMediaStreamDestination()];
      Object.assign(tone, { type: "sawtooth" });
      tone.frequency.value = 180;
      tone.connect(out);
      tone.start();
      stream = out.stream;
    }
    seen.tracks.push(...stream.getTracks());
    return stream;
  };
};
const eye = <T>(page: Page, read: (seen: Watch) => T) => page.evaluate(`(${read})(window.__watch)`) as Promise<Awaited<T>>;
const stage = (page: Page) => page.locator(".lab-stage");
const count = async (page: Page, name: string) => Number((await stage(page).getAttribute(`data-${name}`)) ?? 0);
const live = (page: Page) => eye(page, ({ tracks }) => tracks.filter(({ readyState }) => readyState === "live").length);
const open = async (page: Page, what: "a câmera" | "o microfone") => {
  await page.getByRole("button", { name: `Usar ${what}` }).click();
  await page.getByRole("button", { name: `Ligar ${what}` }).click();
};
/** A energia da voz que chegou pela conexão direta, somada desde o começo. */
const energy = (page: Page) =>
  eye(page, async ({ peers }) => {
    let sum = 0;
    for (const peer of peers) if (peer.connectionState === "connected") (await peer.getStats()).forEach((one) => void (one.type === "inbound-rtp" && one.kind === "audio" && (sum += one.totalAudioEnergy ?? 0)));
    return sum;
  });
/** Nada do que saiu é imagem: só texto curto, e a conexão não tem lugar para vídeo. */
async function noPicture(page: Page) {
  const { odd, longest, strange, kinds } = await eye(page, ({ sent, odd, peers }) => ({
    odd,
    longest: Math.max(0, ...sent.map((one) => one.length)),
    strange: sent.filter((one) => /data:image|data:video|blob:|m=video/.test(one)).length,
    kinds: peers.flatMap((peer) => peer.getTransceivers().flatMap(({ sender, receiver }) => [sender.track?.kind ?? "", receiver.track.kind])).filter((kind) => kind === "video").length,
  }));
  expect({ odd, strange, kinds }).toEqual({ odd: [], strange: 0, kinds: 0 });
  expect(longest).toBeLessThan(5000);
}

test("com tudo negado, o rosto desenhado sorri, a companhia sorri de volta e o retrato dos dois sai", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      throw new DOMException("não", "NotAllowedError");
    };
  });
  await page.goto(PATH);
  await expect(stage(page).locator("canvas")).toBeVisible();
  await page.getByRole("button", { name: "Usar a câmera" }).click();
  await expect(page.getByText("O vídeo nunca sai deste aparelho, e nada é gravado.")).toBeVisible();
  await page.getByRole("button", { name: "Ligar a câmera" }).click();
  await expect(page.getByText("A câmera não foi liberada.")).toBeVisible();
  await expect(page.getByText("Escolha um rosto desenhado")).toBeVisible();
  await page.getByRole("button", { name: "Seguir assim" }).click();
  await open(page, "o microfone");
  await expect(page.getByText("A chamada funciona sem voz, só com a cara.")).toBeVisible();

  // Pelo teclado: os dois sorriem, e a linha de ouro liga os desenhos.
  await page.keyboard.press("1");
  await expect(page.getByRole("button", { name: "Sorrir" })).toHaveAttribute("aria-pressed", "true");
  await expect(stage(page)).toHaveAttribute("data-ties", "1", { timeout: SLOW });
  await page.keyboard.press("3");
  await expect(page.getByRole("button", { name: "Espanto" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Gorro" }).click();
  await expect(page.getByRole("button", { name: "Gorro" })).toHaveAttribute("aria-pressed", "true");
  const [print] = await Promise.all([page.waitForEvent("download", { timeout: 30_000 }), page.getByRole("button", { name: "Retrato dos dois" }).click()]);
  expect(print.suggestedFilename()).toBe("nos-dois.png");
});

test("o rosto da câmera vira o desenho sozinho, e o sorriso dele liga os dois", async ({ page }) => {
  test.slow();
  await page.addInitScript(drawnFace);
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => window.__face();
  });
  await page.goto(PATH);
  await open(page, "a câmera");
  await expect(stage(page)).toHaveAttribute("data-sketched", "yes", { timeout: 60_000 });
  await expect(page.getByRole("button", { name: "Desenhar de novo" })).toBeVisible();
  await page.waitForTimeout(1500);
  expect(await count(page, "ties")).toBe(0);
  await page.evaluate(() => void (window.__smile = 1));
  await expect.poll(() => count(page, "ties"), { timeout: SLOW }).toBe(1);
});

test("dois aparelhos, ligados direto: sorriso, voz, mudo e retrato aceito, e nenhum vídeo sai", async ({ browser }) => {
  test.slow();
  const one = await device(browser, { viewport: { width: 1000, height: 760 } });
  const two = await device(browser, { viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true });
  for (const { page } of [one, two]) for (const script of [drawnFace, watch]) await page.addInitScript(script);
  await pairUp(one.page, two.page, PATH);
  await onPath(one.page, "direct");
  // O painel de diagnóstico abre por cima dos botões.
  await one.page.getByRole("complementary", { name: "Diagnóstico da conexão" }).getByRole("button", { name: "Recolher" }).dispatchEvent("click");
  for (const { page } of [one, two]) {
    await expect(stage(page)).toHaveAttribute("data-far", "person");
    // O desenho do outro chega inteiro, e depois só os pontos.
    await expect.poll(() => count(page, "drawn")).toBeGreaterThan(0);
    await expect.poll(() => count(page, "heard")).toBeGreaterThan(10);
  }
  // Com a câmera ligada também: é aí que um quadro poderia escapar.
  await open(one.page, "a câmera");
  await expect(stage(one.page)).toHaveAttribute("data-sketched", "yes", { timeout: 60_000 });
  await expect.poll(() => count(two.page, "drawn")).toBeGreaterThan(1);
  await noPicture(one.page);
  await one.page.getByRole("button", { name: "Desligar a câmera" }).click();
  expect(await live(one.page)).toBe(0);

  // Sorrir sozinho não liga nada. Os dois, liga nos dois.
  await one.page.keyboard.press("1");
  await one.page.waitForTimeout(900);
  expect(await count(one.page, "ties")).toBe(0);
  await two.page.keyboard.press("1");
  for (const { page } of [one, two]) await expect.poll(() => count(page, "ties")).toBe(1);

  await open(one.page, "o microfone");
  await expect(one.page.getByText("A voz vai direto de um aparelho para o outro.")).toBeVisible();
  const theirs = two.page.locator('[data-who="theirs"]');
  await expect(theirs).toContainText("Microfone aberto");
  await expect.poll(() => energy(two.page), { timeout: SLOW }).toBeGreaterThan(0.01);
  // O mudo cala de verdade: a energia para de somar.
  await one.page.getByRole("button", { name: "Ficar mudo" }).click();
  await expect(theirs).toContainText("Mudo");
  await two.page.waitForTimeout(700);
  const quiet = await energy(two.page);
  await two.page.waitForTimeout(900);
  expect((await energy(two.page)) - quiet).toBeLessThan(0.001);

  // O retrato: recusado, nada é salvo. Aceito, os dois ficam com ele.
  const ask = () => one.page.getByRole("button", { name: "Retrato dos dois" }).click();
  await ask();
  await two.page.getByRole("button", { name: "Não", exact: true }).click();
  await expect(one.page.getByText("Sem retrato desta vez.")).toBeVisible();
  expect(await count(one.page, "prints")).toBe(0);
  await expect(one.page.getByRole("button", { name: "Retrato dos dois" })).toBeVisible({ timeout: 10_000 });
  await ask();
  await two.page.getByRole("button", { name: "Aceitar" }).click();
  for (const { page } of [one, two]) await expect.poll(() => count(page, "prints"), { timeout: SLOW }).toBe(1);

  for (const { page } of [one, two]) await noPicture(page);
  await two.page.getByRole("button", { name: "Desligar", exact: true }).click();
  await expect(stage(one.page)).toHaveAttribute("data-far", "nobody");
  await expect(stage(two.page)).toHaveAttribute("data-far", "nobody");
  for (const { noise, context } of [one, two]) {
    expect(noise).toEqual([]);
    await context.close();
  }
});

test("pelo servidor, a voz vira recado, a rede ruim e a queda não desfazem a chamada, e nada do que passa é imagem", async ({ browser }) => {
  test.slow();
  const one = await device(browser, { viewport: { width: 1000, height: 760 } }, { direct: false });
  const two = await device(browser, { viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true }, { direct: false });
  for (const { page } of [one, two]) for (const script of [drawnFace, watch]) await page.addInitScript(script);
  await pairUp(one.page, two.page, PATH);
  await onPath(one.page, "relay");
  await open(one.page, "o microfone");
  await expect(one.page.getByText("Os recados passam pelo servidor do site, que só repassa.")).toBeVisible();
  const talk = one.page.getByRole("button", { name: "Segure e fale" });
  await talk.hover();
  await one.page.mouse.down();
  await expect(one.page.getByRole("button", { name: /Solte para mandar/ })).toBeVisible();
  await expect(two.page.locator('[data-who="theirs"]')).toContainText("Gravando o recado");
  await one.page.waitForTimeout(1500);
  await one.page.mouse.up();
  await expect.poll(() => count(two.page, "voices"), { timeout: SLOW }).toBe(1);
  expect(await count(one.page, "voices")).toBe(0);

  // Rede ruim: os sorrisos ainda se encontram.
  await press(one.page, "Ruim");
  await one.page.keyboard.press("1");
  await two.page.keyboard.press("1");
  for (const { page } of [one, two]) await expect.poll(() => count(page, "ties"), { timeout: SLOW }).toBeGreaterThan(0);
  await press(one.page, "Boa");

  // Queda: volta sozinha, e o desenho continua o mesmo.
  await two.page.evaluate(() => window.__cut(1500));
  await expect(one.page.getByText("A conexão caiu. Voltando.")).toBeVisible();
  const before = await count(two.page, "heard");
  await expect(stage(two.page)).toHaveAttribute("data-far", "person", { timeout: 20_000 });
  await expect.poll(() => count(two.page, "heard"), { timeout: 20_000 }).toBeGreaterThan(before + 10);
  for (const { page } of [one, two]) await noPicture(page);

  await one.page.getByRole("link", { name: "Lab", exact: true }).last().click();
  await expect(one.page).toHaveURL(/\/lab$/);
  expect(await live(one.page)).toBe(0);
  await expect(stage(two.page)).toHaveAttribute("data-far", "nobody", { timeout: 30_000 });
  for (const { noise, context } of [one, two]) {
    expect(noise).toEqual([]);
    await context.close();
  }
});
