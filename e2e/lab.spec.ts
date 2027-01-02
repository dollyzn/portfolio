import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { faint } from "./legible";

// Sem placa de vídeo, um clique pode esperar vários quadros desenhados no processador.
test.use({ locale: "pt-BR", actionTimeout: process.env.CI ? 40_000 : 8000 });

const ALL = ["Papel vivo", "Fogueira", "Mesa de som", "Vaga-lumes", "Chamada desenhada", "Farol", "Teatro de sombras", "Mesmo vidro", "Grilos", "Disco desenhado", "Coisas com vida", "Não faça nada", "Retrato de uma linha", "Pingue-pongue no escuro", "Trem da madrugada", "Telefone de lata", "Dominó", "Sintetizador de caretas", "Kintsugi", "Não pisque", "Lanterna", "Janela", "Duas janelas", "Assobio", "Da sala à pista", "Corpo na pista", "Piano a dois", "Câmera do tempo", "Origami", "Céu de agora", "Cabine", "Banda de uma voz", "Bilhete no vidro", "Líquido", "Letras com peso", "Maestro", "Piano que responde", "Sopro", "Digital do teclado", "Outro lado do mundo", "Cor do mundo", "Cofre"];

/** Anota cada pedido de permissão e entrega uma câmera ou um microfone de mentira. */
async function fakeMedia(page: Page) {
  await page.addInitScript(() => {
    const seen = { asked: 0, tracks: [] as MediaStreamTrack[] };
    Object.assign(window, { __media: seen });
    navigator.mediaDevices.getUserMedia = async (wanted) => {
      seen.asked++;
      let stream: MediaStream;
      if (wanted?.audio) {
        // Um chiado forte e grave, como o de quem sopra no microfone.
        const audio = new AudioContext();
        await audio.resume();
        const noise = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate);
        const data = noise.getChannelData(0);
        for (let at = 1; at < data.length; at++) data[at] = data[at - 1] * 0.96 + (Math.random() * 2 - 1) * 0.28;
        const source = audio.createBufferSource();
        Object.assign(source, { buffer: noise, loop: true });
        const out = audio.createMediaStreamDestination();
        source.connect(out);
        source.start();
        stream = out.stream;
      } else {
        const canvas = Object.assign(document.createElement("canvas"), { width: 640, height: 480 });
        const paint = canvas.getContext("2d")!;
        const draw = () => {
          paint.fillStyle = "#d3212d";
          paint.fillRect(0, 0, 640, 480);
        };
        draw();
        setInterval(draw, 50);
        stream = canvas.captureStream(20);
      }
      seen.tracks.push(...stream.getTracks());
      return stream;
    };
  });
}
type Media = { asked: number; tracks: MediaStreamTrack[] };
const media = (page: Page) =>
  page.evaluate(() => {
    const { asked, tracks } = (window as unknown as { __media: Media }).__media;
    return { asked, live: tracks.filter(({ readyState }) => readyState === "live").length };
  });
const ready = (page: Page) => expect(page.locator(".lab-stage :is(canvas, svg)").first()).toBeVisible();

test("a galeria mostra todos e não carrega nenhum deles", async ({ page }) => {
  const heavy: string[] = [];
  let scripts = 0;
  page.on("response", async (response) => {
    const url = response.url();
    if (/\/lab\/(modelos|visao|terra|piano|gato|ceu|gravador)/.test(url)) heavy.push(url);
    if (!url.includes("/_next/static/chunks/")) return;
    scripts++;
    // Palavras que só existem no código dos experimentos.
    if (/gl_Position|FilesetResolver/.test(await response.text().catch(() => ""))) heavy.push(url);
  });
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  // Passar o cursor no cartão da home também não adianta nada do Lab.
  const early: string[] = [];
  page.on("request", (request) => new URL(request.url()).pathname.endsWith("/lab") && early.push(request.url()));
  await page.getByRole("link", { name: "Lab", exact: true }).hover();
  await page.waitForTimeout(500);
  expect(early).toEqual([]);
  await page.goto("/lab");
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("main").getByRole("heading", { level: 2 })).toHaveText(ALL);
  expect(scripts).toBeGreaterThan(3);
  expect(heavy).toEqual([]);
});

test("dá para percorrer todos pelo próximo, sem pedir permissão, e voltar com Esc", async ({ page }) => {
  test.slow();
  await fakeMedia(page);
  await page.addInitScript(() => {
    navigator.geolocation.getCurrentPosition = () => void (window as unknown as { __media: Media }).__media.asked++;
  });
  await page.goto("/lab");
  await page.getByRole("link", { name: ALL[0] }).first().click();
  for (const name of [...ALL.slice(1), ALL[0]]) {
    await ready(page);
    await page.getByRole("link", { name: `Próximo: ${name}` }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
  }
  expect((await media(page)).asked).toBe(0);
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/\/lab$/);
});

test("o filtro mostra só o que usa aquele sensor, e continua lá na volta", async ({ page }) => {
  await page.goto("/lab");
  const titles = page.getByRole("main").getByRole("heading", { level: 2 });
  await page.getByRole("button", { name: "Sem permissão" }).click();
  await expect(titles).toHaveText(["Fogueira", "Vaga-lumes", "Farol", "Mesmo vidro", "Disco desenhado", "Não faça nada", "Trem da madrugada", "Dominó", "Kintsugi", "Lanterna", "Duas janelas", "Da sala à pista", "Piano a dois", "Origami", "Cabine", "Bilhete no vidro", "Letras com peso", "Piano que responde", "Digital do teclado"]);
  await page.getByRole("link", { name: "Letras com peso" }).click();
  await page.getByRole("link", { name: "Lab", exact: true }).click();
  await expect(page.getByRole("button", { name: "Sem permissão" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Movimento" }).click();
  await expect(titles).toHaveText(["Teatro de sombras", "Pingue-pongue no escuro", "Lanterna", "Corpo na pista", "Céu de agora", "Líquido", "Cofre"]);
  await page.getByRole("button", { name: "Para dois" }).click();
  await expect(titles).toHaveText(["Vaga-lumes", "Chamada desenhada", "Farol", "Teatro de sombras", "Mesmo vidro", "Grilos", "Pingue-pongue no escuro", "Telefone de lata", "Lanterna", "Duas janelas", "Piano a dois", "Bilhete no vidro"]);
  await page.getByRole("button", { name: "Conversas" }).click();
  await expect(titles).toHaveText(["Fogueira", "Chamada desenhada", "Farol", "Mesmo vidro", "Grilos", "Telefone de lata"]);
  // Só a prévia que está na tela se mexe.
  await page.getByRole("button", { name: "Todos" }).click();
  await expect(page.locator(".lab-poster").first()).toHaveAttribute("data-live", "");
  await expect(page.locator(".lab-poster").last()).not.toHaveAttribute("data-live", "");
});
test("a surpresa abre um experimento que a pessoa ainda não viu", async ({ page }) => {
  await page.addInitScript((ids) => localStorage.setItem("nsantos:lab", JSON.stringify(Object.fromEntries(ids.map((id) => [id, 1])))), ["paper", "table", "beacon", "fire", "fireflies", "call", "pane", "crickets", "window", "shadows", "liquid", "whistle", "blink", "band", "typing", "antipode", "pond", "conductor", "slit", "safe", "breath", "colour", "sky", "floor", "reply", "booth", "body", "oneline", "fold", "torch", "duet", "faces", "glass", "domino", "kintsugi", "train", "cans", "quiet", "vinyl", "living", "pong"]);
  await page.goto("/lab");
  await page.getByRole("button", { name: "Me surpreenda" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Letras com peso");
});
test("o que fica guardado só conta depois do uso, e dá para apagar", async ({ page }) => {
  const kept = () => page.evaluate(() => JSON.parse(localStorage.getItem("nsantos:lab") ?? "{}"));
  await page.goto("/lab/letras-com-peso");
  await ready(page);
  await expect.poll(kept).toEqual({ letters: 1 });
  await page.locator(".lab-stage").click({ position: { x: 200, y: 200 } });
  expect(await kept()).toEqual({ letters: 2 });
  await page.goto("/lab");
  await expect(page.locator("#achados")).toHaveCount(0);
  await page.evaluate(() => localStorage.setItem("nsantos:lab", JSON.stringify(Object.fromEntries(["fireflies", "window", "shadows", "liquid", "whistle", "blink", "band", "sky"].map((id) => [id, 2])))));
  await page.reload();
  const box = page.locator("section", { has: page.locator("#achados") });
  await expect(box.getByText("8 de 42")).toBeVisible();
  await box.getByRole("button", { name: "Sacudir" }).click();
  await box.getByRole("button", { name: "Esvaziar" }).click();
  await expect(box).toHaveCount(0);
  expect(await kept()).toEqual({});
});

const FOUND = ["fireflies", "window", "shadows", "liquid", "whistle", "blink", "band", "sky", "safe"];
test("a volta de um experimento cai no cartão dele, e a chegada pela home, no alto", async ({ page }) => {
  await page.addInitScript((ids) => localStorage.setItem("nsantos:lab", JSON.stringify(Object.fromEntries(ids.map((id) => [id, 2])))), FOUND);
  await page.goto("/lab");
  const scrolled = () => page.locator(".panel-body").evaluate((body) => body.scrollTop);
  const link = page.getByRole("link", { name: "Sopro" });
  await link.click();
  await expect(page).toHaveURL(/sopro$/);
  for (const back of [() => page.getByRole("link", { name: "Lab", exact: true }).click(), () => page.keyboard.press("Escape")]) {
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sopro");
    await back();
    await expect(page).toHaveURL(/lab$/);
    await expect(link).toBeFocused();
    // A caixa de achados chega depois, por cima, e não empurra o cartão.
    await expect(page.locator("#achados")).toBeAttached();
    await expect(link).toBeInViewport();
    expect(await scrolled()).toBeGreaterThan(1000);
    await link.click();
  }
  await page.getByRole("link", { name: "Lab", exact: true }).click();
  await expect(link).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/localhost:\d+\/$/);
  await page.locator("[data-morph=lab] a").click();
  await expect(page.locator("#achados")).toBeVisible();
  expect(await scrolled()).toBe(0);
});
test.describe("no celular", () => {
  test.use({ isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 } });
  test("sacudir o celular mexe na caixa de achados", async ({ page }) => {
    await page.addInitScript((ids) => {
      localStorage.setItem("nsantos:lab", JSON.stringify(Object.fromEntries(ids.map((id) => [id, 2]))));
      Object.assign(window, { __push: 0 });
      setInterval(() => {
        // Uma mão sacode para os dois lados, umas quatro vezes por segundo.
        const push = (window as unknown as { __push: number }).__push * (Math.sin(performance.now() / 40) > 0 ? 1 : -1);
        dispatchEvent(new DeviceOrientationEvent("deviceorientation", { alpha: 0, beta: 90, gamma: 0 }));
        dispatchEvent(new DeviceMotionEvent("devicemotion", { acceleration: { x: push, y: 0, z: 0 }, accelerationIncludingGravity: { x: push, y: 9.81, z: 0 } }));
      }, 16);
    }, FOUND);
    await page.goto("/lab");
    await page.locator("#achados").scrollIntoViewIfNeeded();
    await expect(page.getByText("Sacuda o celular: a caixa sente.")).toBeVisible();
    const spots = () => page.locator(".lab-box-pit > svg").evaluateAll((things) => things.map((thing) => new DOMMatrix(getComputedStyle(thing).transform).f));
    await page.waitForTimeout(2200);
    const before = await spots();
    await page.evaluate(() => void Object.assign(window, { __push: 20 }));
    await expect.poll(async () => Math.max(...(await spots()).map((y, at) => Math.abs(y - before[at])))).toBeGreaterThan(60);
  });
});

const DENIED = [
  ["/lab/janela", "Ligar a câmera", "A câmera não foi liberada"],
  ["/lab/maestro", "Ligar a câmera", "A câmera não foi liberada"],
  ["/lab/cor-do-mundo", "Ligar a câmera", "A câmera não foi liberada"],
  ["/lab/sopro", "Ligar o microfone", "O microfone não foi liberado"],
  ["/lab/outro-lado-do-mundo", "Usar onde estou", "A localização não foi liberada"],
  ["/lab/liquido", "Usar o movimento", "O sensor de movimento não foi liberado"],
  ["/lab/nao-pisque", "Ligar a câmera", "A câmera não foi liberada"],
  ["/lab/camera-do-tempo", "Ligar a câmera", "A câmera não foi liberada"],
  ["/lab/teatro-de-sombras", "Ligar a câmera", "A câmera não foi liberada"],
  ["/lab/banda-de-uma-voz", "Ligar o microfone", "O microfone não foi liberado"],
  ["/lab/assobio", "Ligar o microfone", "O microfone não foi liberado"],
  ["/lab/ceu-de-agora", "Usar onde estou", "A localização não foi liberada"],
  ["/lab/corpo-na-pista", "Ligar a câmera", "A câmera não foi liberada."],
  ["/lab/retrato-de-uma-linha", "Ligar a câmera", "A câmera não foi liberada"],
  ["/lab/caretas", "Ligar a câmera", "A câmera não foi liberada"],
  ["/lab/coisas-com-vida", "Ligar a câmera", "A câmera não foi liberada"],
] as const;
for (const [path, start, says] of DENIED)
  test(`permissão negada em ${path} deixa seguir sem o sensor`, async ({ page }) => {
    await page.addInitScript(() => {
      navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("não", "NotAllowedError"));
      navigator.geolocation.getCurrentPosition = (_, fail) => fail?.({ code: 1 } as GeolocationPositionError);
      // Como no iPhone, que pergunta antes de entregar o sensor de movimento.
      Object.assign(DeviceOrientationEvent, { requestPermission: () => Promise.resolve("denied") });
    });
    await page.goto(path);
    await ready(page);
    const card = page.locator("#lab-controls section");
    // Onde o sensor raramente existe no computador, o pedido começa recolhido.
    if (!(await card.count())) await page.locator("#lab-controls").getByRole("button", { name: start }).click();
    // Antes de perguntar, a tela diz para onde vai a imagem, o som ou a posição.
    await expect(card).toContainText(/neste aparelho/);
    await card.getByRole("button", { name: start }).click();
    await expect(card).toContainText(says);
    await card.getByRole("button", { name: "Seguir assim" }).click();
    await expect(card).toHaveCount(0);
    await expect(page.locator(".lab-stage :is(canvas, svg)").first()).toBeVisible();
  });

test("sem sensor de movimento, avisa; com ele, a tela inclina", async ({ page }) => {
  await page.addInitScript(() => Object.assign(DeviceOrientationEvent, { requestPermission: () => Promise.resolve("granted") }));
  await page.addInitScript(() => Object.assign(DeviceMotionEvent, { requestPermission: () => Promise.resolve("granted") }));
  await page.goto("/lab/liquido");
  await ready(page);
  const card = page.locator("#lab-controls section");
  await page.getByRole("button", { name: "Usar o movimento" }).click();
  await card.getByRole("button", { name: "Usar o movimento" }).click();
  await expect(card).toContainText("não tem sensor de movimento");
  await page.evaluate(() => {
    const tilt = () => dispatchEvent(new DeviceOrientationEvent("deviceorientation", { beta: 40, gamma: 30 }));
    setInterval(tilt, 50);
  });
  await card.getByRole("button", { name: "Tentar de novo" }).click();
  await expect(page.getByRole("button", { name: "Parar de usar o movimento" })).toBeVisible();
});

test("a câmera desliga ao trocar de aba e ao sair, e a página veste a cor que ela vê", async ({ page }) => {
  await fakeMedia(page);
  await page.goto("/lab/cor-do-mundo");
  await ready(page);
  await page.getByRole("button", { name: "Ligar a câmera" }).click();
  await expect(page.getByRole("button", { name: "Desligar a câmera" })).toBeVisible();
  expect((await media(page)).live).toBe(1);
  await expect(page.locator(".lab-colour-card")).toContainText(/vermelho/i);

  const hide = (hidden: boolean) =>
    page.evaluate((hidden) => {
      Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
      document.dispatchEvent(new Event("visibilitychange"));
    }, hidden);
  await hide(true);
  expect((await media(page)).live).toBe(0);
  await hide(false);
  await expect(page.getByText("A câmera foi desligada enquanto você estava fora.")).toBeVisible();

  await page.getByRole("button", { name: "Tentar de novo" }).click();
  await expect.poll(async () => (await media(page)).live).toBe(1);
  await page.getByRole("link", { name: /^Próximo/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(ALL[ALL.indexOf("Cor do mundo") + 1]);
  expect((await media(page)).live).toBe(0);
});

test("sem câmera, uma imagem veste a página e as cores são copiadas", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/lab/cor-do-mundo");
  await ready(page);
  const picture = await page.evaluate(() => {
    const canvas = Object.assign(document.createElement("canvas"), { width: 60, height: 60 });
    const paint = canvas.getContext("2d")!;
    paint.fillStyle = "#1565c0";
    paint.fillRect(0, 0, 60, 60);
    return canvas.toDataURL().split(",")[1];
  });
  // Sem foto, clicar na imagem troca o objeto da vitrine.
  const first = await page.locator(".lab-colour-card p").first().innerText();
  await page.getByRole("button", { name: "Trocar o objeto" }).click();
  await expect(page.locator(".lab-colour-card p").first()).not.toHaveText(first);
  await page.locator('input[type="file"]').setInputFiles({ name: "azul.png", mimeType: "image/png", buffer: Buffer.from(picture, "base64") });
  const card = page.locator(".lab-colour-card");
  await expect(card).toContainText(/azul/i);
  await card.getByRole("listitem").first().getByRole("button").click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/^#[0-9a-f]{6}$/i);
  await page.locator('input[type="file"]').setInputFiles({ name: "nada.png", mimeType: "image/png", buffer: Buffer.from("isto não é uma imagem") });
  await expect(page.locator("#lab-controls [role=alert]")).toBeVisible();
});

test("o maestro obedece ao cursor e às setas sem câmera, e o mudo vale para os próximos", async ({ page }) => {
  await page.goto("/lab/maestro");
  await ready(page);
  await page.getByRole("button", { name: "Começar", exact: true }).click();
  await expect(page.getByText("Suba o cursor: a orquestra cresce")).toBeVisible();
  const mark = page.locator(".lab-conductor-mark");
  await page.mouse.move(80, 800);
  await expect(mark).toHaveText("Força: p, Graves");
  // Em cima do botão de pular também vale: a mão não some no meio da tela.
  const skip = page.getByRole("button", { name: "Pular" });
  const box = (await skip.boundingBox())!;
  await page.mouse.move(box.x + box.width - 4, box.y + 8);
  await expect(mark).toHaveText(/Força: ff/);
  await skip.click();
  await expect(skip).toHaveCount(0);
  for (let press = 0; press < 9; press++) await page.keyboard.press("ArrowDown");
  await expect(mark).toHaveText(/Força: p,/);
  await page.getByRole("button", { name: "Desligar o som" }).click();
  await page.getByRole("link", { name: /^Próximo/ }).click();
  await expect(page.getByRole("button", { name: "Ligar o som" })).toBeVisible();
});

test("o diagnóstico do som só aparece quando pedem, e mostra as vozes e os picos", async ({ page }) => {
  await page.goto("/lab/maestro");
  await ready(page);
  await expect(page.getByRole("complementary", { name: "Diagnóstico do som" })).toHaveCount(0);
  await page.goto("/lab/maestro?diagnostico=1");
  const panel = page.getByRole("complementary", { name: "Diagnóstico do som" });
  await expect(panel).toContainText("O som ainda não começou");
  await page.getByRole("button", { name: "Começar" }).click();
  await expect(panel).toContainText(/[1-9]\d* máximo/);
  await expect(panel).toContainText("100% prontos, 0 ausentes", { timeout: 20_000 });
  const most = Number((await panel.textContent())!.match(/(\d+) máximo/)![1]);
  // Já foram mais de cem osciladores ao vivo: era o que fazia o celular estalar.
  expect(most).toBeLessThan(40);
  await panel.getByRole("button", { name: "Recolher" }).click();
  await expect(panel.getByRole("button", { name: "Diagnóstico" })).toHaveAttribute("aria-expanded", "false");
});

test("a peça do maestro chega ao fim e vira uma partitura para salvar", async ({ page }) => {
  test.slow();
  // O relógio do som corre mais rápido, para o teste não esperar a peça inteira.
  await page.addInitScript(() => {
    const { get } = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, "currentTime")!;
    Object.defineProperty(BaseAudioContext.prototype, "currentTime", { get() { return get!.call(this) * 8; } });
  });
  await page.goto("/lab/maestro");
  await ready(page);
  await page.getByRole("button", { name: "Começar", exact: true }).click();
  await expect(page.getByText("Bravo!")).toBeVisible({ timeout: 50_000 });
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Salvar a partitura" }).click()]);
  expect(file.suggestedFilename()).toBe("maestro.png");
  await page.getByRole("button", { name: "Reger de novo" }).click();
  await expect(page.getByText("Bravo!")).toHaveCount(0);
});

/** Quanto o centro da cena muda de cor entre dois momentos, de 0 a 1. */
async function changed(page: Page, act: () => Promise<void>) {
  const clip = { x: 420, y: 120, width: 600, height: 460 };
  const before = (await page.screenshot({ clip })).toString("base64");
  await act();
  const after = (await page.screenshot({ clip })).toString("base64");
  return page.evaluate(
    async (shots) => {
      const pixels = await Promise.all(
        shots.map(async (shot) => {
          const bytes = Uint8Array.from(atob(shot), (letter) => letter.charCodeAt(0));
          const picture = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
          const paint = new OffscreenCanvas(picture.width, picture.height).getContext("2d")!;
          paint.drawImage(picture, 0, 0);
          return paint.getImageData(0, 0, picture.width, picture.height).data;
        }),
      );
      let moved = 0;
      for (let at = 0; at < pixels[0].length; at += 4) if (Math.abs(pixels[0][at] - pixels[1][at]) + Math.abs(pixels[0][at + 1] - pixels[1][at + 1]) > 24) moved++;
      return moved / (pixels[0].length / 4);
    },
    [before, after],
  );
}

test.describe("com menos movimento", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });

  test("a janela só se mexe com o cursor", async ({ page }) => {
    test.slow();
    await page.goto("/lab/janela");
    await ready(page);
    await page.mouse.move(100, 450);
    await page.waitForTimeout(2500);
    const idle = await changed(page, () => page.waitForTimeout(800));
    const moved = await changed(page, async () => {
      await page.mouse.move(1300, 450);
      await page.waitForTimeout(2500);
    });
    expect(idle).toBeLessThan(0.02);
    expect(moved).toBeGreaterThan(0.08);
  });

  test("os três líquidos trocam de lugar, assentam e caem quando o copo vira", async ({ page }) => {
    test.slow();
    await page.goto("/lab/liquido");
    await ready(page);
    await page.waitForTimeout(1500);
    for (const name of ["Mel", "Metal", "Água"]) {
      const chosen = page.getByRole("button", { name, exact: true });
      const swapped = await changed(page, async () => {
        await chosen.click();
        await page.waitForTimeout(400);
      });
      await expect(chosen).toHaveAttribute("aria-pressed", "true");
      expect(swapped).toBeGreaterThan(0.2);
    }
    const turned = await changed(page, async () => {
      await page.getByRole("button", { name: "Virar o copo" }).click();
      await page.waitForTimeout(2500);
    });
    expect(turned).toBeGreaterThan(0.3);
  });

  test("segurar a barra de espaço sopra, e o microfone também", async ({ page }) => {
    test.slow();
    await fakeMedia(page);
    await page.goto("/lab/sopro");
    await ready(page);
    await page.waitForTimeout(1500);
    const byKey = await changed(page, async () => {
      await page.keyboard.down(" ");
      await page.waitForTimeout(3500);
      await page.keyboard.up(" ");
    });
    expect(byKey).toBeGreaterThan(0.02);

    await page.reload();
    await ready(page);
    await page.waitForTimeout(1500);
    const byMic = await changed(page, async () => {
      await page.getByRole("button", { name: "Ligar o microfone" }).click();
      await expect(page.getByRole("button", { name: "Desligar o microfone" })).toBeVisible();
      await page.waitForTimeout(3500);
    });
    expect(byMic).toBeGreaterThan(0.02);
  });
});

test("atravessa a Terra pelo globo, e o clima só é pedido com um clique e arredondado", async ({ page }) => {
  test.slow();
  const sent: string[] = [];
  page.on("request", (request) => request.url().includes("/api/clima") && sent.push(request.postData() ?? ""));
  await page.goto("/lab/outro-lado-do-mundo");
  await ready(page);
  await page.getByRole("button", { name: "Atravessar" }).click();
  const info = page.locator(".lab-antipode-info");
  await expect(info).toContainText("Você saiu aqui", { timeout: 20_000 });
  expect(sent).toEqual([]);
  await info.getByText("Clima de lá").click();
  await expect(info.getByText("Envia ao Open-Meteo")).toBeVisible();
  await info.getByRole("button", { name: "Consultar" }).click();
  await expect(info).toContainText("27 °C");
  await expect(info.getByRole("link", { name: "Open-Meteo" })).toBeVisible();
  expect(sent.map((body) => JSON.parse(body))).toEqual([{ lat: 15.8, lon: 132.1 }]);
});

test("quem troca o tema enquanto o globo carrega não fica com as cores antigas", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  const gate = Promise.withResolvers<void>();
  await page.route("**/lab/terra.webp", async (route) => {
    await gate.promise;
    await route.continue();
  });
  const asked = page.waitForRequest("**/lab/terra.webp");
  await page.goto("/lab/outro-lado-do-mundo");
  await asked;
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(page.locator("html")).toHaveClass(/dark/);
  gate.resolve();
  await expect(page.locator(".lab-stage canvas").first()).toBeVisible();
  await page.waitForTimeout(600);
  expect((await faint(page, "dark", [])).map(({ name }) => name)).toEqual([]);
});

test("do outro lado, a viagem continua por túneis retos, e o relógio leva o sol dos dois céus", async ({ page }) => {
  test.slow();
  await page.goto("/lab/outro-lado-do-mundo");
  await ready(page);
  await page.getByRole("button", { name: "Atravessar" }).click();
  const stage = page.locator(".lab-stage");
  const info = page.locator(".lab-antipode-info");
  await expect(stage).toHaveAttribute("data-phase", "arrived", { timeout: 25_000 });
  await expect(info).toContainText("Túnel reto de 12.740 km, a até 6.370 km de fundo.");
  // Os dois lados se ouvem, um de cada vez.
  const [here, there] = [info.getByRole("button", { name: /^Aqui/ }), info.getByRole("button", { name: /^Lá/ })];
  await expect(here).toHaveAttribute("aria-pressed", "true");
  await there.click();
  await expect(there).toHaveAttribute("aria-pressed", "true");
  const clock = await info.locator("time").innerText();
  await info.getByRole("slider").fill("180");
  await expect(info).toContainText("3 h depois");
  await expect(info.locator("time")).not.toHaveText(clock);
  await info.getByRole("button", { name: "Voltar para agora" }).click();
  await expect(info).toContainText("Agora. Arraste o sol");
  // O pôr do sol é o caso difícil: o sol desce enquanto a pessoa viaja, e ela ainda precisa chegar a tempo.
  await page.getByRole("button", { name: "Pôr do sol" }).click();
  await expect(stage).toHaveAttribute("data-phase", "crossing");
  await expect(stage).toHaveAttribute("data-phase", "arrived", { timeout: 25_000 });
  await expect(info).toContainText("O sol está baixo no horizonte.");
  await expect(info).toContainText("Já são 2 túneis");
  // Com as setas, a mira anda e o botão vai até ela.
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await page.getByRole("button", { name: "Ir até a mira" }).click();
  await expect(stage).toHaveAttribute("data-dug", "3");
  await expect(stage).toHaveAttribute("data-phase", "arrived", { timeout: 25_000 });
  await page.getByRole("button", { name: "Recomeçar" }).click();
  await expect(page.getByRole("button", { name: "Atravessar" })).toBeVisible();
});

test("com a localização liberada, sai do outro lado de onde a pessoa está", async ({ page, context }) => {
  test.slow();
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 40.4, longitude: -3.7 });
  await page.goto("/lab/outro-lado-do-mundo");
  await ready(page);
  await page.getByRole("button", { name: "Usar onde estou" }).click();
  await expect(page.locator(".lab-antipode-info")).toContainText("40,4° S, 176,3° L", { timeout: 20_000 });
});

test("os peixes passam para a segunda janela e continuam quando ela fecha", async ({ page, context }) => {
  test.slow();
  await page.goto("/lab/duas-janelas");
  await ready(page);
  const plate = page.locator(".lab-pond-plate");
  await expect(plate).toContainText("13");
  // No teste as janelas não têm lugar na tela: a segunda é posta ao lado da primeira.
  const [second] = await Promise.all([context.waitForEvent("page"), page.getByRole("button", { name: "Abrir a segunda janela" }).click()]);
  await second.locator(".lab-pond-plate").waitFor();
  await second.evaluate(() => void Object.defineProperty(window, "screenX", { get: () => 1500 }));
  await expect(plate).toContainText("aqui e na outra janela");
  const count = async (which: Page) => Number.parseInt(await which.locator(".lab-pond-plate").innerText());
  // A comida chama os peixes. Sem placa de vídeo, o lago anda bem mais devagar que o relógio.
  await second.getByRole("button", { name: "Jogar comida" }).click();
  await expect.poll(() => count(second), { timeout: process.env.CI ? 120_000 : 30_000 }).toBeGreaterThan(0);
  expect(await count(page)).toBeLessThan(13);
  await second.close();
  await expect(plate).toContainText("Abra outra janela");
});

test("janela bloqueada pelo navegador vira duas na mesma tela", async ({ page }) => {
  await page.addInitScript(() => (window.open = () => null));
  await page.goto("/lab/duas-janelas");
  await ready(page);
  await page.getByRole("button", { name: "Abrir a segunda janela" }).click();
  await expect(page.getByText("O navegador não deixou abrir outra janela.")).toBeVisible();
  await expect(page.locator(".lab-pond-plate")).toContainText("um número para cada recorte");
});

test("o ritmo vira uma digital que dá para salvar, sem guardar o texto", async ({ page }) => {
  test.slow();
  await page.goto("/lab/digital-do-teclado");
  await ready(page);
  await page.keyboard.type("xilofonista albanes tocando no poente azul", { delay: 25 });
  await expect(page.getByText("Pronta. Esta é a sua.")).toBeVisible();
  const kept = await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, document.body.innerHTML]));
  expect(kept).not.toMatch(/xilofonista|albanes/);
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Salvar imagem" }).click()]);
  expect(file.suggestedFilename()).toBe("digital-do-teclado.png");
  await page.getByRole("button", { name: "Fazer outra" }).click();
  await expect(page.getByText("Digite qualquer coisa")).toBeVisible();
  await page.keyboard.type("outra pessoa digitando de um jeito diferente", { delay: 60 });
  await expect(page.getByText(/\d+% igual à anterior/)).toBeVisible();
});

test("achar a escrita da janela muda a hora do dia", async ({ page }) => {
  test.slow();
  await page.goto("/lab/janela");
  await ready(page);
  const room = page.locator(".lab-window");
  await expect(room).not.toHaveAttribute("data-hour");
  await page.mouse.move(700, 400);
  await page.mouse.move(10, 450);
  await expect(room).toHaveAttribute("data-hour", "sunset", { timeout: 20_000 });
});

test("o susto é avisado, acontece em alguma piscada e dá para trocar pela calma", async ({ page }) => {
  await page.goto("/lab/nao-pisque");
  await expect(page.getByText("Esta história pode ter um susto.")).toBeVisible();
  // Antes de escolher, nada anda.
  await page.keyboard.press(" ");
  await page.getByRole("button", { name: "Quero o susto" }).click();
  const scene = page.locator(".lab-stage");
  await expect(scene).toHaveAttribute("data-scene", "0");
  const face = page.locator(".lab-blink-fright");
  await expect(face).toBeHidden();
  await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  await expect(async () => {
    await page.keyboard.press(" ");
    await expect(page.getByRole("button", { name: "Voltar ao começo" })).toBeVisible({ timeout: 700 });
  }).toPass({ timeout: 45_000 });
  await page.getByRole("button", { name: "Versão calma" }).click();
  await expect(scene).toHaveAttribute("data-scene", "0");
  await expect(face).toHaveCount(0);
});
test("quem prefere menos movimento começa na versão calma", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/lab/nao-pisque");
  await expect(page.getByRole("button", { name: "Piscar" })).toBeVisible();
  await expect(page.getByText("Esta história pode ter um susto.")).toHaveCount(0);
  await page.getByRole("button", { name: "Versão com susto" }).click();
  await expect(page.getByText("Esta história pode ter um susto.")).toBeVisible();
});
test("na versão calma, piscar com calma vai até o fim, e piscar depressa faz passar o ano", async ({ page }) => {
  test.slow();
  await page.goto("/lab/nao-pisque");
  await ready(page);
  await page.getByRole("button", { name: "Versão calma" }).click();
  const scene = page.locator(".lab-stage");
  const blink = page.getByRole("button", { name: "Piscar" });
  await blink.click();
  await expect(scene).toHaveAttribute("data-scene", "1");
  await expect(page.getByRole("status").filter({ hasText: "o pássaro saiu da árvore" })).toHaveCount(1);
  // Depressa: cada piscada é uma estação, e a tela espera o olho abrir antes de fechar de novo.
  await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  for (const tell of ["As árvores floriram.", "As árvores estão cheias de folhas.", "É outono", "Neva"]) {
    await page.waitForTimeout(760);
    await page.keyboard.press(" ");
    await expect(page.getByRole("status").filter({ hasText: tell })).toHaveCount(1);
  }
  await page.waitForTimeout(760);
  await page.keyboard.press(" ");
  await expect(page.getByText("Você piscou, e passou um ano.")).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText("1 de 4 finais")).toBeVisible();
  await expect(page.getByText("E se você piscar com calma até o fim?")).toBeVisible();
  // Com calma, a visita chega, e a conta dos finais fica guardada.
  await page.getByRole("button", { name: "Voltar ao começo" }).click();
  await expect(scene).toHaveAttribute("data-scene", "0");
  await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  for (let at = 1; at <= 10; at++) {
    await page.waitForTimeout(2000);
    await page.keyboard.press(" ");
    await expect(scene).toHaveAttribute("data-tell", String(at));
  }
  await expect(page.getByText("Agora é você quem espera.")).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText("2 de 4 finais")).toBeVisible();
});
test("duas piscadas seguidas respondem a quem está olhando, e o susto não vem", async ({ page }) => {
  test.slow();
  await page.goto("/lab/nao-pisque");
  await ready(page);
  await page.getByRole("button", { name: "Quero o susto" }).click();
  await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  const scene = page.locator(".lab-stage");
  const tell = () => scene.getAttribute("data-tell");
  for (let at = 0; at < 14 && !["wave", "knock", "tea"].includes((await tell())!); at++) {
    await page.waitForTimeout(2100);
    await page.keyboard.press(" ");
    // A primeira do par pode levar a outra cena: só responde quem ainda tem alguém na frente.
    await page.waitForTimeout(350);
    if (["closer", "beside", "window", "corner", "behind"].includes((await tell())!)) await page.keyboard.press(" ");
    await page.waitForTimeout(900);
  }
  for (let at = 0; at < 3 && (await tell()) !== "tea"; at++) {
    await page.waitForTimeout(2100);
    await page.keyboard.press(" ");
    await page.waitForTimeout(600);
  }
  await expect(page.getByText("Ele só queria companhia.")).toBeVisible({ timeout: 10_000 });
});
test("a câmera do tempo começa cheia, muda de direção, guarda a foto e recusa um vídeo ruim", async ({ page }) => {
  await fakeMedia(page);
  await page.goto("/lab/camera-do-tempo");
  await ready(page);
  await page.getByRole("button", { name: "Do centro para fora" }).click();
  await expect(page.getByText("3 s atrás")).toBeVisible();
  await page.getByRole("slider", { name: "Atraso" }).fill("1");
  await expect(page.getByText("4 s atrás")).toBeVisible();

  /** O canto de baixo da foto é o quadro mais velho: não pode sair preto. */
  const corner = async () => {
    const [saved] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Tirar foto" }).click()]);
    expect(saved.suggestedFilename()).toBe("camera-do-tempo.png");
    const url = `data:image/png;base64,${(await readFile(await saved.path())).toString("base64")}`;
    return page.evaluate(async (url) => {
      const image = Object.assign(new Image(), { src: url });
      await image.decode();
      const paint = new OffscreenCanvas(image.width, image.height).getContext("2d")!;
      paint.drawImage(image, 0, 0);
      return [...paint.getImageData(image.width - 4, image.height - 4, 1, 1).data].slice(0, 3);
    }, url);
  };
  expect(Math.max(...(await corner()))).toBeGreaterThan(80);

  /** Um segundo de verde, gravado pelo próprio navegador. */
  const green = await page.evaluate(async () => {
    const canvas = Object.assign(document.createElement("canvas"), { width: 160, height: 120 });
    const paint = canvas.getContext("2d")!;
    const drawing = setInterval(() => {
      paint.fillStyle = "#1fa84a";
      paint.fillRect(0, 0, 160, 120);
    }, 40);
    const recorder = new MediaRecorder(canvas.captureStream(25), { mimeType: "video/webm" });
    const parts: Blob[] = [];
    recorder.ondataavailable = ({ data }) => parts.push(data);
    const done = new Promise((resolve) => (recorder.onstop = resolve));
    recorder.start();
    await new Promise((resolve) => setTimeout(resolve, 1000));
    recorder.stop();
    await done;
    clearInterval(drawing);
    return [...new Uint8Array(await new Blob(parts).arrayBuffer())];
  });
  await page.locator('input[type="file"]').setInputFiles({ name: "verde.webm", mimeType: "video/webm", buffer: Buffer.from(green) });
  await expect(page.getByRole("button", { name: "Tirar o vídeo" })).toBeVisible();
  await expect
    .poll(
      async () => {
        const [red, tint] = await corner();
        return tint - red;
      },
      { timeout: 20_000 },
    )
    .toBeGreaterThan(80);

  await page.locator('input[type="file"]').setInputFiles({ name: "nada.mp4", mimeType: "video/mp4", buffer: Buffer.from("isto não é um vídeo") });
  await expect(page.locator("#lab-controls [role=alert]")).toBeVisible();

  await page.getByRole("button", { name: "Usar a câmera" }).click();
  await page.getByRole("button", { name: "Ligar a câmera" }).click();
  await expect(page.getByRole("button", { name: "Desligar a câmera" })).toBeVisible();
  // A câmera de mentira é toda vermelha. A tela guarda quatro segundos: o prazo de cinco era curto com a máquina cheia.
  await expect
    .poll(
      async () => {
        const [red, green] = await corner();
        return red - green;
      },
      { timeout: 20_000 },
    )
    .toBeGreaterThan(100);
});

test("um som vira a banda inteira, com o microfone ou sem, e baixa em áudio", async ({ page }) => {
  await fakeMedia(page);
  await page.goto("/lab/banda-de-uma-voz");
  const drums = page.getByRole("button", { name: "Bateria", exact: true });
  await expect(page.getByRole("button", { name: "Baixar" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Samba" })).toBeDisabled();
  await page.getByRole("button", { name: "Copo" }).click();
  // Um sino afinado pede piano; a batida na mesa, deep house. O andamento muda junto.
  const story = page.getByRole("region", { name: "O que a banda ouviu e no que virou" });
  await expect(story).toContainText("Som de sino");
  await expect(story).toContainText("House com piano");
  const beats = async () => Number((await story.textContent())!.match(/(\d+) bpm/)![1]);
  const piano = await beats();
  await page.getByRole("button", { name: "Toc-toc" }).click();
  await expect(story).toContainText("Batida");
  await expect(story).toContainText("3 toques");
  await expect(story).toContainText("Deep house");
  expect(await beats()).not.toBe(piano);
  await page.getByRole("button", { name: "Samba" }).click();
  await expect(story).toContainText("Samba");
  const chords = await story.getByRole("list", { name: "Acordes" }).textContent();
  await page.getByRole("button", { name: "Outra versão" }).click();
  await expect(story.getByRole("list", { name: "Acordes" })).not.toHaveText(chords!);
  await drums.click();
  await expect(drums).toHaveAttribute("aria-pressed", "false");
  const [saved] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Baixar" }).click()]);
  expect(saved.suggestedFilename()).toBe("banda-de-uma-voz.wav");
  const file = await readFile(await saved.path());
  expect(file.subarray(0, 4).toString()).toBe("RIFF");
  // Os doze compassos do samba, em estéreo de 16 bits.
  expect(file.length / (file.readUInt32LE(24) * 4)).toBeCloseTo((12 * 4 * 60) / (await beats()), 1);

  // Com o microfone, ouve sozinho, desliga e já toca com o som novo.
  await page.getByRole("button", { name: "Usar o microfone" }).click();
  await page.getByRole("button", { name: "Ligar o microfone" }).click();
  await expect(page.getByRole("button", { name: "Outra versão" })).toBeVisible({ timeout: 12_000 });
  await expect(story).toBeVisible();
  expect(await media(page)).toEqual({ asked: 1, live: 0 });
});

test("sem microfone, as setas voam até a linha virar uma serra para salvar; chiado não é assobio", async ({ page }) => {
  test.slow();
  await fakeMedia(page);
  await page.goto("/lab/assobio");
  await ready(page);
  const scene = page.locator(".lab-stage");
  await page.getByRole("button", { name: "Ligar o microfone" }).click();
  await expect(page.getByText("Assobie")).toBeVisible();
  await page.waitForTimeout(800);
  await expect(scene).toHaveAttribute("data-state", "waiting");
  await page.getByRole("button", { name: "Desligar o microfone" }).click();
  expect((await media(page)).live).toBe(0);

  await page.keyboard.down("ArrowUp");
  await expect(scene).toHaveAttribute("data-state", "flying");
  await page.waitForTimeout(500);
  await page.keyboard.up("ArrowUp");
  // Sem som, o pássaro espera no lugar.
  await expect(scene).toHaveAttribute("data-state", "resting");
  await page.keyboard.down("ArrowDown");
  await expect(scene).toHaveAttribute("data-state", "over", { timeout: 40_000 });
  await page.keyboard.up("ArrowDown");
  const [saved] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Salvar a imagem" }).click()]);
  expect(saved.suggestedFilename()).toBe("assobio.png");
  await page.getByRole("button", { name: "Voar outra vez" }).click();
  await expect(scene).toHaveAttribute("data-state", "waiting");
});

/** Gira até o botão dizer que é ali, e espera o pino cair. */
async function crack(page: Page, step: () => Promise<void>) {
  const dial = page.getByRole("slider", { name: "Botão do cofre" });
  for (let pin = 0; pin < 3; pin++) {
    for (let turns = 0; turns < 75; turns++) {
      if (/pare aqui/.test((await dial.getAttribute("aria-valuetext")) ?? "")) break;
      await step();
      await page.waitForTimeout(40);
    }
    await expect(page.locator(".lab-safe-pin[data-on]")).toHaveCount(pin + 1);
  }
}
test("o cofre abre pelas setas, o gato acorda e outro segredo tranca", async ({ page }) => {
  test.slow();
  // A reação ao abrir é sorteada: aqui, ele está sempre dormindo.
  await page.addInitScript(() => {
    const read = Storage.prototype.getItem;
    Storage.prototype.getItem = function (key) {
      if (key !== "nsantos:lab-gato") return read.call(this, key);
      const random = Math.random;
      Math.random = () => ((Math.random = random), 0.6);
      return null;
    };
  });
  await page.goto("/lab/cofre");
  await ready(page);
  await page.getByRole("slider", { name: "Botão do cofre" }).focus();
  await crack(page, () => page.keyboard.press("ArrowRight"));
  await expect(page.getByText("O cofre abriu.")).toBeAttached();
  await expect(page.locator(".lab-safe-tale")).toHaveText("Ele está dormindo.");
  const pet = page.getByRole("button", { name: "Fazer carinho no gato" });
  await pet.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(".lab-safe-tale")).toHaveText("Abriu um olho.");
  // Insistir tem limite: ele reclama e vira de costas.
  await expect(async () => {
    await page.keyboard.press("Enter");
    await expect(page.locator(".lab-safe-tale")).toHaveText("Chega de carinho.", { timeout: 60 });
  }).toPass({ timeout: 20_000, intervals: [60] });
  await page.getByRole("button", { name: "Trancar com outro segredo" }).click();
  await expect(page.locator(".lab-safe-pin[data-on]")).toHaveCount(0);
});
test("o cofre abre arrastando o botão com o cursor", async ({ page }) => {
  test.slow();
  await page.goto("/lab/cofre");
  await ready(page);
  const dial = page.getByRole("slider", { name: "Botão do cofre" });
  const box = (await dial.boundingBox())!;
  const reach = Math.min(120, box.width * 0.25);
  let angle = 0;
  const at = () => [box.x + box.width / 2 + reach * Math.sin(angle), box.y + box.height / 2 - reach * Math.cos(angle)] as const;
  await page.mouse.move(...at());
  await page.mouse.down();
  await crack(page, () => page.mouse.move(...((angle += (4 * Math.PI) / 180), at())));
  await page.mouse.up();
  await expect(page.getByText("O cofre abriu.")).toBeAttached();
});
test("girar o celular gira o botão do cofre", async ({ page }) => {
  test.slow();
  await page.addInitScript(() => {
    for (const event of [DeviceOrientationEvent, DeviceMotionEvent]) Object.assign(event, { requestPermission: () => Promise.resolve("granted") });
    Object.assign(window, { __turn: 0 });
    // Deitado na mesa: girar para a direita diminui o alfa.
    setInterval(() => dispatchEvent(new DeviceOrientationEvent("deviceorientation", { alpha: (3600 - (window as unknown as { __turn: number }).__turn) % 360, beta: 0, gamma: 0 })), 16);
  });
  await page.goto("/lab/cofre");
  await ready(page);
  const card = page.locator("#lab-controls");
  if (!(await card.locator("section").count())) await card.getByRole("button", { name: "Usar o movimento" }).click();
  await card.getByRole("button", { name: "Usar o movimento" }).click();
  await expect(page.getByRole("button", { name: "Parar de usar o movimento" })).toBeVisible();
  await crack(page, () => page.evaluate(() => void ((window as unknown as { __turn: number }).__turn += 4)));
  await expect(page.getByText("O cofre abriu.")).toBeAttached();
});

test("o céu muda de cidade, de hora e de dia, e leva até um astro", async ({ page }) => {
  await page.goto("/lab/ceu-de-agora");
  await ready(page);
  const picture = page.locator(".lab-stage canvas");
  await page.getByRole("combobox", { name: "O céu sobre" }).selectOption({ label: "Tóquio" });
  const clock = page.locator(".lab-sky-head time");
  const before = await clock.innerText();
  await page.getByRole("slider", { name: "Hora" }).fill("300");
  await expect(clock).not.toHaveText(before);
  await page.getByRole("button", { name: "Próximo astro" }).click();
  await expect(page.locator(".lab-sky-tag")).toContainText(/Sol|Lua|Mercúrio|Vênus|Marte|Júpiter|Saturno/);
  await page.getByLabel("Ver o céu de outro dia").fill("1999-08-11");
  await expect(page.getByLabel("Ver o céu de outro dia")).toHaveValue("1999-08-11");
  await page.getByRole("button", { name: "Voltar para agora" }).click();
  await expect(page.getByRole("button", { name: "Voltar para agora" })).toHaveCount(0);
  await expect(picture).toBeVisible();
});
test("com a localização, o céu é o de onde a pessoa está, e nada sai do aparelho", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 40.4, longitude: -3.7 });
  await page.goto("/lab/ceu-de-agora");
  await ready(page);
  const sent: string[] = [];
  page.on("request", (request) => /40\.4|clima/.test(request.url() + (request.postData() ?? "")) && sent.push(request.url()));
  const card = page.locator("#lab-controls");
  await card.getByRole("button", { name: "Usar onde estou" }).click();
  await card.getByRole("button", { name: "Usar onde estou" }).click();
  await expect(page.getByRole("combobox", { name: "O céu sobre" })).toHaveValue("here");
  await card.getByRole("button", { name: "Escolher outro lugar" }).click();
  await expect(page.getByRole("combobox", { name: "O céu sobre" })).not.toHaveValue("here");
  expect(sent).toEqual([]);
});
test("apontar o celular vira o céu", async ({ page }) => {
  // O céu muda com a hora: nesta, há o que ver para os dois lados.
  await page.clock.setFixedTime(new Date("2026-06-15T23:00:00Z"));
  await page.addInitScript(() => {
    for (const event of [DeviceOrientationEvent, DeviceMotionEvent]) Object.assign(event, { requestPermission: () => Promise.resolve("granted") });
    Object.assign(window, { __alpha: 0 });
    setInterval(() => dispatchEvent(new DeviceOrientationEvent("deviceorientationabsolute", { absolute: true, alpha: (window as unknown as { __alpha: number }).__alpha, beta: 120, gamma: 0 })), 16);
  });
  await page.goto("/lab/ceu-de-agora");
  await ready(page);
  const card = page.locator("#lab-controls");
  await card.getByRole("button", { name: "Usar o movimento" }).click();
  await card.getByRole("button", { name: "Usar o movimento" }).click();
  await expect(page.getByRole("button", { name: "Parar de usar o movimento" })).toBeVisible();
  const tag = page.locator(".lab-sky-tag");
  await expect(tag).toContainText(/norte|noroeste|nordeste|oeste/);
  await page.evaluate(() => void Object.assign(window, { __alpha: 160 }));
  await expect(tag).toContainText(/para o su|Abaixo/);
});

test("escrever sem clicar no campo solta a palavra, e a palavra seguinte começa do zero", async ({ page }) => {
  await page.goto("/lab/letras-com-peso");
  await ready(page);
  const stage = page.locator(".lab-stage");
  await page.keyboard.type("Balao", { delay: 40 });
  await expect(stage).toHaveAttribute("data-trait", "balloon");
  await expect(page.locator("main").getByRole("status").first()).toContainText("as letras sobem");
  const field = page.getByRole("textbox", { name: "Escreva uma palavra" });
  await expect(field).toBeFocused();
  // Passado um tempo, a letra nova não emenda na palavra velha.
  await page.waitForTimeout(1700);
  await page.keyboard.type("xis", { delay: 40 });
  await expect(field).toHaveValue("xis");
  await expect(stage).toHaveAttribute("data-trait", "alive");
  await page.getByRole("button", { name: "gelo" }).click();
  await expect(stage).toHaveAttribute("data-trait", "ice");
  const before = await page.getByRole("button", { name: "foguete" }).count();
  await page.getByRole("button", { name: "Outras palavras" }).click();
  expect(before).toBe(1);
  await expect(page.getByRole("button", { name: "foguete" })).toHaveCount(0);
});

test("sem WebGL, cada experimento avisa em vez de quebrar", async ({ page }) => {
  await page.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
      return kind.startsWith("webgl") ? null : (real as (...all: unknown[]) => unknown).call(this, kind, ...rest);
    } as typeof real;
  });
  for (const path of ["/lab/liquido", "/lab/outro-lado-do-mundo", "/lab/duas-janelas", "/lab/digital-do-teclado", "/lab/camera-do-tempo", "/lab/janela"]) {
    await page.goto(path);
    await expect(page.getByText("precisa de gráficos 3D")).toBeVisible();
  }
});

/** Toca letras do teclado, cada uma por um instante. */
async function tap(page: Page, codes: string, gap = 160) {
  for (const code of codes) {
    await page.keyboard.down(`Key${code}`);
    await page.waitForTimeout(gap * 0.6);
    await page.keyboard.up(`Key${code}`);
    await page.waitForTimeout(gap * 0.4);
  }
}
test("uma frase no piano vira pista, e dá para voltar para a sala", async ({ page }) => {
  test.slow();
  await page.goto("/lab/da-sala-a-pista");
  await ready(page);
  const call = page.locator(".lab-floor-call");
  await expect(call).toHaveText("Toque uma frase", { timeout: 20_000 });
  await tap(page, "DF");
  await expect(call).toHaveText("Mais 2 notas");
  await tap(page, "HGF");
  // Em máquina lenta a frase já terminou quando o teste olha: vale qualquer recado de depois dela.
  await expect(call).toHaveText(/Pare quando quiser|Essa é a sua|Ouve só|Tem algo aí do lado/);
  await expect(page.getByRole("button", { name: "Voltar para a sala" })).toBeVisible({ timeout: 10_000 });
  await expect(call).toHaveText("Entrou o baixo", { timeout: 20_000 });
  await page.getByRole("button", { name: "Voltar para a sala" }).click();
  await expect(call).toHaveText("Toque uma frase");
  // Sem ajuda, o teclado inteiro aparece, e poucas notas seguidas de silêncio não valem como frase.
  await page.getByRole("button", { name: "Ajuda ligada" }).click();
  await expect(page.getByRole("button", { name: "Ajuda desligada" })).toHaveAttribute("aria-pressed", "false");
  await tap(page, "A");
  await expect(call).toHaveText("Mais 3 notas");
  await expect(call).toHaveText("Toque uma frase", { timeout: 8000 });
});
test("o piano escuta, responde no humor pedido e guarda a conversa", async ({ page }) => {
  test.slow();
  await page.goto("/lab/piano-que-responde");
  await ready(page);
  const line = page.locator(".lab-reply-line");
  await expect(line).toHaveText("Diga alguma coisa", { timeout: 20_000 });
  await tap(page, "DFGK", 260);
  await expect(line).toHaveText("Curioso", { timeout: 6000 });
  // Falar por cima faz o piano parar e escutar.
  await page.keyboard.press("KeyS");
  await expect(line).toHaveText("Estou ouvindo");
  await expect(line).toHaveText("Sua vez", { timeout: 20_000 });
  await page.getByRole("combobox", { name: "Humor" }).selectOption("stubborn");
  await page.locator(".lab-stage").click({ position: { x: 200, y: 300 } });
  await expect(line).toHaveText("Teimoso", { timeout: 6000 });
  const [saved] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Salvar" }).click()]);
  expect(saved.suggestedFilename()).toBe("conversa.png");
  await page.getByRole("button", { name: "Começar de novo" }).click();
  await expect(line).toHaveText("Diga alguma coisa");
});

test("a cabine toca, vira no compasso e grava um arquivo com som", async ({ page }) => {
  // O tempo da gravação é o do som: com a máquina cheia ele atrasa, e o relógio do sistema, no WSL, anda aos saltos.
  await page.addInitScript(() => {
    const Real = window.AudioContext;
    window.AudioContext = class extends Real {
      constructor(options?: AudioContextOptions) {
        super(options);
        Object.assign(window, { __heard: () => this.currentTime });
      }
    };
  });
  const heard = () => page.evaluate(() => (window as unknown as { __heard(): number }).__heard());
  await page.goto("/lab/cabine");
  await ready(page);
  const beat = page.getByRole("button", { name: /^Batida/ });
  await expect(beat).toHaveAccessibleName("Batida, desligada");
  await beat.click();
  await expect(beat).toHaveAccessibleName("Batida, versão 1 de 3");
  await page.keyboard.press("2");
  await expect(page.getByRole("button", { name: /^Baixo/ })).toHaveAccessibleName("Baixo, versão 1 de 3");
  await page.getByRole("button", { name: "Gravar 1 minuto" }).click();
  const began = await heard();
  const filter = page.getByRole("slider", { name: "Filtro" });
  await filter.fill("-0.5");
  await expect(filter).toHaveAttribute("aria-valuetext", /Só o grave, 50/);
  await filter.fill("0");
  await expect(filter).toHaveAttribute("aria-valuetext", "Aberto");
  const climb = page.getByRole("button", { name: "Segure a subida" });
  await climb.focus();
  await page.keyboard.down("Enter");
  await expect(page.locator(".lab-booth-line")).toHaveText("Segura");
  await page.waitForTimeout(700);
  await page.keyboard.up("Enter");
  await expect(page.locator(".lab-booth-line")).toHaveText("Virou", { timeout: 9000 });
  // A virada espera o compasso, então quanto se grava varia: o arquivo tem de ter o tempo que passou, e não um número fixo.
  const passed = (await heard()) - began;
  await page.getByRole("button", { name: /^Parar/ }).click();
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Baixar" }).click()]);
  expect(file.suggestedFilename()).toBe("cabine.wav");
  const wav = await readFile(await file.path());
  expect(wav.toString("latin1", 0, 4)).toBe("RIFF");
  let top = 0;
  for (let at = 44; at + 1 < wav.length; at += 2) top = Math.max(top, Math.abs(wav.readInt16LE(at)));
  expect((wav.length - 44) / (2 * 2 * 44_100)).toBeGreaterThan(passed - 0.4);
  expect(top).toBeGreaterThan(6000);
  expect(top).toBeLessThan(32_700);
});

test("na pista, mexer traz as camadas e segurar os braços traz a virada", async ({ page }) => {
  await page.goto("/lab/corpo-na-pista");
  await ready(page);
  const words = page.locator(".lab-body-words li[data-on]");
  await expect(words).toHaveCount(0);
  await page.getByRole("button", { name: "Começar" }).click();
  await expect(words).toHaveCount(1);
  await expect(words).toHaveText(/^clima/);
  const shake = async () => {
    for (let at = 0; at < 6; at++) await page.keyboard.press(at % 2 ? "ArrowLeft" : "ArrowRight");
    return words.count();
  };
  await page.locator(".lab-stage").evaluate(() => (document.activeElement as HTMLElement).blur());
  await expect.poll(shake, { timeout: 12000, intervals: [60] }).toBeGreaterThan(2);
  await page.keyboard.down("Space");
  await expect(page.locator(".lab-body-line")).toHaveText("Segura e solta");
  await page.waitForTimeout(1900);
  await page.keyboard.up("Space");
  await expect(page.locator(".lab-body-line")).toHaveText("Dança!", { timeout: 5000 });
  await expect(words).toHaveCount(5);
  await page.getByRole("button", { name: "Parar" }).click();
  await expect(words).toHaveCount(0);
});

test("uma foto vira uma linha só, que sai em SVG e em PNG", async ({ page }) => {
  await page.goto("/lab/retrato-de-uma-linha");
  await ready(page);
  await expect(page.locator(".lab-oneline-says")).toHaveText("Este não é ninguém");
  await page.locator("#lab-controls input[type=file]").setInputFiles("public/lab/terra.webp");
  await page.getByRole("button", { name: "Terminar" }).click({ timeout: 25000 });
  await expect(page.locator(".lab-oneline-says")).toHaveText(/^Uma linha só de \d/);
  const [vector] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "SVG" }).click()]);
  const svg = await readFile(await vector.path(), "utf8");
  // Um traço só, e a caneta só desce uma vez.
  expect(svg.match(/stroke=/g)).toHaveLength(1);
  expect(svg.match(/d="M[^"]*"/g)?.at(-1)?.match(/M/g)).toHaveLength(1);
  const [picture] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "PNG" }).click()]);
  expect(picture.suggestedFilename()).toBe("retrato-de-uma-linha.png");
  await expect(page.getByRole("group", { name: "Quatro versões do mesmo momento" }).getByRole("button")).toHaveText(["Mínima", "Solta", "Detalhada", "Cheia"]);
  await page.getByRole("button", { name: "Cheia" }).click();
  await expect(page.getByRole("button", { name: "Terminar" })).toBeVisible();
  await page.getByRole("button", { name: "Terminar" }).click();
  await page.getByRole("button", { name: "Tentar de novo" }).click();
  await expect(page.locator(".lab-oneline-says")).toHaveText("Este não é ninguém");
});

test("no origami, o canto puxado dobra, desfaz, e os passos acordam um bicho", async ({ page }) => {
  await page.goto("/lab/origami");
  await ready(page);
  const says = page.locator(".lab-fold-says");
  await expect(says).toHaveText("Puxe um canto");
  const undo = page.getByRole("button", { name: "Desfazer" });
  await expect(undo).toBeDisabled();
  // Do canto de cima ao de baixo, à mão.
  const box = (await page.locator(".lab-stage").boundingBox())!;
  const dock = (await page.locator(".lab-dock").boundingBox())!;
  const [left, tall] = [box.x + box.width / 2, dock.y - box.y - 58];
  const middle = box.y + 58 + tall / 2;
  const reach = Math.min(tall * 0.46, box.width * 0.45);
  await page.waitForTimeout(900);
  await page.mouse.move(left, middle - reach + 6);
  await page.mouse.down();
  await page.mouse.move(left + 30, middle, { steps: 8 });
  await page.mouse.move(left + 4, middle + reach - 8, { steps: 8 });
  await page.mouse.up();
  await expect(says).toHaveText("");
  await expect(undo).toBeEnabled();
  await undo.click();
  await expect(says).toHaveText("Puxe um canto");
  const dog = page.getByRole("button", { name: /^Cachorro/ });
  await expect(dog).toHaveAccessibleName(/ainda no papel/);
  await dog.click();
  for (let at = 1; at <= 4; at++) {
    await expect(says).toHaveText(`Cachorro, dobra ${at} de 4`);
    await page.getByRole("button", { name: "Dobrar por mim" }).click();
  }
  await expect(says).toHaveText("Ele gostou de você");
  await expect(dog).toHaveAccessibleName(/já dobrado/);
  await page.getByRole("button", { name: "Folha nova" }).click();
  await expect(says).toHaveText("Puxe um canto");
});
