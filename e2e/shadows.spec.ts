import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { device, onPath, pairUp } from "./pair";

// Sem placa de vídeo, a parede é desenhada no processador.
test.describe.configure({ mode: "default", timeout: process.env.CI ? 180_000 : 60_000 });
test.use({ locale: "pt-BR", actionTimeout: process.env.CI ? 40_000 : 10_000 });
const LONG = { timeout: process.env.CI ? 45_000 : 15_000 };

type Real = { want: string | null; kind: string; p: number[]; w: number[] };
type Flat = { x: number; y: number; z?: number }[];
/** Os pontos de mãos de gente de verdade, lidos de fotos com licença livre, no lugar do modelo. */
async function handsOf() {
  const { hands } = JSON.parse(await readFile("src/lab/shadows/real-hands.json", "utf8")) as { hands: Real[] };
  return (kind: string, at: { x: number; y: number } = { x: 0.5, y: 0.5 }, size = 0.19, which = 0): Flat => {
    const { p, w } = hands.filter((hand) => hand.kind === kind)[which];
    const spots = Array.from({ length: 21 }, (_, one) => ({ x: p[one * 2], y: p[one * 2 + 1] }));
    const palm = Math.max(Math.hypot(spots[0].x - spots[9].x, spots[0].y - spots[9].y), 1);
    const middle = { x: (spots[0].x + spots[9].x) / 2, y: (spots[0].y + spots[9].y) / 2 };
    return [
      // A câmera não vem espelhada, e a dela tem quatro por três.
      ...spots.map(({ x, y }) => ({ x: 1 - (at.x + ((x - middle.x) / palm) * size), y: at.y + (((y - middle.y) / palm) * size) / 0.75 })),
      ...Array.from({ length: 21 }, (_, one) => ({ x: -w[one * 3], y: w[one * 3 + 1], z: w[one * 3 + 2] })),
      ...Array.from({ length: 6 }, () => ({ x: 1, y: 0 })),
    ];
  };
}
/** Uma câmera de mentira e um modelo de mentira: `show` diz quais mãos ele vê daqui em diante. */
async function camera(page: Page) {
  await page.addInitScript(() => {
    const canvas = Object.assign(document.createElement("canvas"), { width: 640, height: 480 });
    const paint = canvas.getContext("2d")!;
    let turn = 0;
    setInterval(() => {
      paint.fillStyle = turn++ % 2 ? "#345" : "#346";
      paint.fillRect(0, 0, 640, 480);
    }, 50);
    navigator.mediaDevices.getUserMedia = async () => canvas.captureStream(20);
    Object.assign(window, { __hands: [] });
    window.Worker = class extends EventTarget {
      onmessage: ((event: { data: unknown }) => void) | null = null;
      onerror = null;
      postMessage({ type, image }: { type: string; image?: ImageBitmap }) {
        image?.close();
        setTimeout(() => this.onmessage?.({ data: type === "load" ? { type: "ready" } : { type: "seen", groups: (window as unknown as { __hands: unknown[] }).__hands } }), 15);
      }
      terminate() {}
    } as unknown as typeof Worker;
  });
  await page.goto("/lab/teatro-de-sombras");
  const ask = page.locator("#lab-controls").getByRole("button", { name: "Ligar a câmera" });
  // Os botões só chegam com a parede já preparada, e sem placa de vídeo isso é o que mais demora.
  await expect(page.locator("#lab-controls section")).toContainText("Nada é enviado nem gravado", LONG);
  await ask.click();
  await expect(page.getByRole("button", { name: "Desligar a câmera" })).toBeVisible(LONG);
  return (...hands: Flat[]) => page.evaluate((next) => void Object.assign(window, { __hands: next }), hands);
}
const stage = (page: Page) => page.locator(".lab-shadows-stage");
const is = (page: Page, what: RegExp) => expect(stage(page)).toHaveAttribute("data-theatre", what, LONG);
/**
 * A história anda no relógio da cena: cada quadro vale no máximo um vigésimo de segundo. Em
 * máquina cheia os quadros rareiam, e esperar pelo relógio da parede cobra dela o que a cena ainda
 * não viveu. Aqui cada quadro vale sempre o mesmo, e a espera é contada em segundos da história.
 */
const FRAME = 50;
const steadyFrames = (page: Page) =>
  page.addInitScript((each) => {
    const real = window.requestAnimationFrame.bind(window);
    const from = performance.now();
    let frames = 0;
    let shown = 0;
    window.requestAnimationFrame = (paint) =>
      real((now) => {
        // Quem pinta no mesmo quadro recebe a mesma hora.
        if (now !== shown) [shown, frames] = [now, frames + 1];
        paint(from + frames * each);
      });
    Object.assign(window, { __lived: () => (frames * each) / 1000 });
  }, FRAME);
/** Espera dentro da página, a cada quadro: perguntar de fora fotografa a tela inteira para o rastro do teste a cada vez, e isso é que atrasava a cena. */
async function lives(page: Page, what: RegExp, seconds: number) {
  const late = await page.evaluate(
    ({ source, seconds }) =>
      new Promise<string | null>((done) => {
        const lived = () => (window as unknown as { __lived(): number }).__lived();
        const [want, from] = [new RegExp(source), lived()];
        const look = () => {
          const told = document.querySelector<HTMLElement>(".lab-shadows-stage")?.dataset.theatre ?? "";
          if (want.test(told)) done(null);
          else if (lived() - from > seconds) done(told);
          else requestAnimationFrame(look);
        };
        look();
      }),
    { source: what.source, seconds },
  );
  expect(late, `${what} em ${seconds} s de história`).toBeNull();
}
const ready = (page: Page) => is(page, /"act":"play"/);

test("câmera negada: a tela explica, e a mão desenhada faz tudo do mesmo jeito", async ({ page }) => {
  await page.addInitScript(() => void (navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("não", "NotAllowedError"))));
  await page.goto("/lab/teatro-de-sombras");
  await ready(page);
  const card = page.locator("#lab-controls section");
  await card.getByRole("button", { name: "Ligar a câmera" }).click();
  await expect(card).toContainText("A câmera não foi liberada");
  await expect(card).toContainText("faz tudo do mesmo jeito");
  // Segurar faz o bicho; soltar dá vida a ele.
  await page.mouse.move(420, 260);
  await page.mouse.down();
  await is(page, /"held":\["\w+"\]/);
  await page.mouse.up();
  await is(page, /"held":\[\],"cast":[1-9]/);
});

test("uma mão: vira bicho, muda de bicho, floresce sem pose e some sem travar", async ({ page }) => {
  const hand = await handsOf();
  const show = await camera(page);
  await show(hand("peace"));
  await is(page, /"held":\["rabbit"\]/);
  await expect(page.getByRole("status").filter({ hasText: "Na sua mão: coelho. 1 de 9." })).toBeAttached();
  await show(hand("fist"));
  await is(page, /"held":\["turtle"\],"cast":[1-9]/);
  // Três dedos não são bicho nenhum.
  await show(hand("three", undefined, undefined, 1));
  await is(page, /"held":\[\].*"bloom":true/);
  // A mão sai da frente da câmera: nada fica preso, e os bichos continuam.
  await show();
  await is(page, /"held":\[\],"cast":[2-9],"hands":0,"bloom":false/);
  await show(hand("rock"));
  await is(page, /"held":\["ox"\]/);
  await page.getByRole("button", { name: "Desligar a câmera" }).click();
  await is(page, /"hands":0/);
});

test("duas mãos: juntas viram um bicho só, e perder uma delas o solta", async ({ page }) => {
  const hand = await handsOf();
  const show = await camera(page);
  await show(hand("peace", { x: 0.33, y: 0.5 }), hand("peace", { x: 0.67, y: 0.5 }));
  await is(page, /"held":\["crab"\],.*"hands":2/);
  await show(hand("rock", { x: 0.33, y: 0.5 }));
  await is(page, /"held":\["ox"\],.*"hands":1/);
  // Longe uma da outra, cada mão é um bicho.
  await show(hand("fist", { x: 0.12, y: 0.5 }, 0.1), hand("rock", { x: 0.88, y: 0.5 }, 0.1));
  await is(page, /"held":\["(turtle","ox|ox","turtle)"\]/);
});

/** O Teatro em tela pequena e com o tempo contado em quadros. Aqui importa a história, e não o tamanho da parede: menor, ela custa menos para quem desenha no processador. */
async function told(page: Page) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 720, height: 520 });
  await steadyFrames(page);
  await page.goto("/lab/teatro-de-sombras");
  await ready(page);
}
// Dois testes, e não um: cada história tem o seu tempo, e a soma das duas não cabia no limite com a máquina cheia.
test("a história anda sozinha", async ({ page }) => {
  await told(page);
  await lives(page, /"scene":"forest".*"part":1/, 20);
});

test("no modo livre, todos os bichos saem da mão, terminam em desfile, e a história seguinte começa", async ({ page }) => {
  await told(page);
  await page.getByRole("button", { name: "Com história" }).click();
  await is(page, /"act":"play".*"part":-1/);
  const said = page.getByRole("status").filter({ hasText: "Na sua mão" });
  for (const beast of ["pássaro", "boi", "cachorro", "girafa", "tartaruga", "coruja, com as duas mãos", "caranguejo, com as duas mãos", "caracol, com as duas mãos"]) {
    // O próximo clique vem com o bicho ainda saindo da mão, e não pode se perder.
    await page.getByRole("button", { name: `Fazer: ${beast}` }).click();
    await expect(said).toContainText(beast.split(",")[0], LONG);
  }
  await expect(said).toContainText("9 de 9");
  await page.getByRole("button", { name: "Soltar" }).click();
  await lives(page, /"act":"parade"/, 20);
  await page.getByRole("button", { name: /^Outra história/ }).click(LONG);
  await lives(page, /"act":"play","scene":"sea"/, 30);
});

test("a imagem e o vídeo saem prontos do aparelho", async ({ page }) => {
  await page.goto("/lab/teatro-de-sombras");
  await ready(page);
  const [picture] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Salvar imagem" }).click()]);
  expect(picture.suggestedFilename()).toBe("teatro-de-sombras.png");
  expect((await readFile(await picture.path())).length).toBeGreaterThan(20_000);
  await page.getByRole("button", { name: "Gravar vídeo" }).click();
  await page.waitForTimeout(2500);
  await page.getByRole("button", { name: "Parar de gravar" }).click();
  await expect(page.getByText("só com a parede e a música")).toBeVisible(LONG);
  const [video] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Salvar", exact: true }).click()]);
  expect(video.suggestedFilename()).toMatch(/^teatro-de-sombras\.(webm|mp4)$/);
  expect((await readFile(await video.path())).length).toBeGreaterThan(5000);
  await page.getByRole("button", { name: "Descartar" }).click();
  await expect(page.getByText("só com a parede e a música")).toHaveCount(0);
});

test("o celular vira a vela: mexer nela anda com a luz do computador", async ({ browser }) => {
  const screen = await device(browser, { viewport: { width: 900, height: 620 } });
  const phone = await device(browser, { viewport: { width: 390, height: 760 }, screen: { width: 390, height: 760 }, hasTouch: true, isMobile: true });
  await pairUp(screen.page, phone.page, "/lab/teatro-de-sombras");
  await onPath(screen.page, "direct");
  const flame = phone.page.locator(".lab-shadows-hold");
  await expect(flame).toBeVisible();
  // O celular só segura a vela: a parede fica na outra tela.
  await expect(phone.page.locator(".lab-shadows-stage")).toHaveCount(0);
  await is(screen.page, /"lamp":0[,}]/);
  await phone.page.mouse.move(195, 300);
  await phone.page.mouse.down();
  await phone.page.mouse.move(330, 300, { steps: 8 });
  await phone.page.mouse.up();
  await is(screen.page, /"lamp":(0\.[6-9]|1)[,}]/);
  // O celular sai, e a vela volta para o lugar dela.
  await phone.page.getByRole("button", { name: "Desligar", exact: true }).click();
  await is(screen.page, /"lamp":-?0(\.1)?[,}]/);
  for (const { noise } of [screen, phone]) expect(noise).toEqual([]);
});
