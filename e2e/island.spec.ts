import type { Page } from "@playwright/test";
import { expect, test, weather } from "./fixtures";

test.use({ locale: "pt-BR", timezoneId: "America/Sao_Paulo" });

const island = (page: Page) => page.locator(".island");
const timeline = (page: Page) => page.getByRole("slider", { name: "Dia do ano" });
const opener = (page: Page) => page.getByRole("button", { name: "Linha do tempo", exact: true });
const sky = (page: Page) => page.getByRole("button", { name: /^Clima e hora do céu/ });
const at = (page: Page, time: string) => page.clock.setFixedTime(new Date(`2026-12-30T${time}:00-03:00`));

test("o cartão do GitHub abre a ilha, e o ano nasce do mar", async ({ page }) => {
  test.slow();
  await page.goto("/");
  await page.getByRole("link", { name: /contribuições no GitHub$/ }).click();
  await expect(page).toHaveURL("/github");
  await expect(page.getByRole("heading", { level: 1, name: "Tudo o que construí no último ano" })).toBeVisible();
  await expect(island(page).getByText(/^\d+ contribuições\. Maior sequência: \d+ dias\.$/)).toBeVisible();
  // No teste não há placa de vídeo: a ilha abre pronta, e o filme começa no botão.
  await expect(opener(page)).toHaveAttribute("aria-expanded", "false");
  await page.getByRole("button", { name: "Ver de novo" }).click({ timeout: 30_000 });
  await page.getByRole("button", { name: "Pausar" }).click();
  const day = Number(await timeline(page).inputValue());
  expect(day).toBeLessThan(Number(await timeline(page).getAttribute("max")));
  await page.waitForTimeout(500);
  expect(Number(await timeline(page).inputValue())).toBe(day);
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect.poll(async () => Number(await timeline(page).inputValue())).toBeGreaterThan(day);
});

test("a abertura já mostra o mar, e o 3D só aparece depois de desenhado", async ({ page }) => {
  test.slow();
  await page.addInitScript(() => {
    const seen = { drawn: false, early: false };
    Object.assign(window, { seen });
    const draw = WebGL2RenderingContext.prototype.drawElements;
    WebGL2RenderingContext.prototype.drawElements = function (...all) {
      seen.drawn = true;
      draw.apply(this, all);
    };
    new MutationObserver(() => {
      if (!seen.drawn && document.querySelector(".island [role=img].opacity-100")) seen.early = true;
    }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["class"] });
  });
  await at(page, "12:00");
  await page.goto("/github");
  const colors = () =>
    page.evaluate(async () => {
      const ocean = new Image();
      ocean.src = getComputedStyle(document.querySelector(".island")!).backgroundImage.match(/^url\("(.+)"\)$/)?.[1] ?? "";
      await ocean.decode().catch(() => {});
      const paper = Object.assign(document.createElement("canvas"), { width: 100, height: 100 }).getContext("2d", { willReadFrequently: true })!;
      if (ocean.naturalWidth) paper.drawImage(ocean, 0, 0, 100, 100);
      return [2, 60].map((row) => [...paper.getImageData(50, row, 1, 1).data.slice(0, 3)]);
    });
  // Ao meio-dia: céu claro em cima, água azul embaixo.
  await expect.poll(async () => (await colors())[0][2]).toBeGreaterThan(200);
  const [, [red, , blue]] = await colors();
  expect(blue).toBeGreaterThan(red + 60);
  await expect(opener(page)).toBeEnabled({ timeout: 30_000 });
  expect(await page.evaluate(() => (window as unknown as { seen: object }).seen)).toEqual({ drawn: true, early: false });
});

test("no cartão, cada pico conta a sua semana", async ({ page }) => {
  // Sem a entrada, o cartão já está no lugar quando é medido.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const card = page.locator("[data-morph=github]");
  await expect(card.getByRole("img", { name: /serra de blocos/ })).toBeVisible();
  const box = (await card.boundingBox())!;
  // O céu não conta nada; a terra, sim.
  await page.mouse.move(box.x + box.width * 0.6, box.y + 20);
  await expect(page.getByText(/^semana de/)).toHaveCount(0);
  await expect(async () => {
    for (let away = 12; away < 400; away += 14) {
      await page.mouse.move(box.x + box.width - away, box.y + box.height - 20);
      await page.waitForTimeout(60);
      if (await page.getByText(/^semana de \d+ de \p{L}+$/u).count()) return;
    }
    throw new Error("nenhuma semana com código");
  }).toPass({ timeout: 10_000 });
  await expect(page.getByText(/^\d+ contribuiç(ão|ões)$/)).toBeVisible();
  await page.mouse.move(10, 10);
  await expect(page.getByText(/^semana de/)).toHaveCount(0);
});

for (const [how, once] of [["recusa o 3D", "refuse"], ["derruba o 3D na abertura", "lose"]] as const)
  test(`quando o navegador ${how} uma vez, a ilha tenta de novo sozinha`, async ({ page }) => {
    test.slow();
    await page.addInitScript((once) => {
      const real = HTMLCanvasElement.prototype.getContext;
      let asked = 0;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
        const first = kind === "webgl2" && !asked++;
        if (first && once === "refuse") return null;
        const context = (real as (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) => unknown).call(this, kind, ...rest) as WebGL2RenderingContext;
        if (first) setTimeout(() => context.getExtension("WEBGL_lose_context")!.loseContext());
        return context;
      } as typeof real;
    }, once);
    await page.goto("/github");
    await expect(opener(page)).toBeEnabled({ timeout: 40_000 });
    await expect(island(page).locator("[role=img] canvas")).toHaveCount(1);
    await expect(island(page).getByText("O 3D não abriu")).toHaveCount(0);
  });

test("a ilha nasce com som, a música entra no fim, e dá para desligar", async ({ page }) => {
  test.slow();
  // Conta o que toca, sem depender de caixa de som.
  await page.addInitScript(() => {
    // O Playwright conta como toque cada vez que lê a página: aqui só vale clique de verdade.
    let touched = false;
    window.addEventListener("click", () => (touched = true), true);
    Object.defineProperty(navigator, "userActivation", { get: () => ({ hasBeenActive: touched, isActive: touched }) });
    const seen = { notes: 0, contexts: [] as AudioContext[] };
    Object.assign(window, { seen });
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (...when) {
      seen.notes++;
      start.apply(this, when);
    };
    window.AudioContext = class extends AudioContext {
      constructor(options?: AudioContextOptions) {
        super(options);
        seen.contexts.push(this);
      }
    };
  });
  const seen = () => page.evaluate(() => {
    const { notes, contexts } = (window as unknown as { seen: { notes: number; contexts: AudioContext[] } }).seen;
    return { notes, contexts: contexts.length, open: contexts.filter(({ state }) => state !== "closed").length };
  });
  await page.goto("/github");
  await expect(opener(page)).toBeEnabled({ timeout: 30_000 });
  // Ninguém clicou em nada: silêncio.
  expect(await seen()).toEqual({ notes: 0, contexts: 0, open: 0 });
  // O primeiro clique acorda a música, porque a ilha já está completa.
  await opener(page).click();
  await expect.poll(async () => (await seen()).notes).toBeGreaterThan(3);

  await page.getByRole("button", { name: "Som" }).click();
  await page.getByRole("switch", { name: "Música" }).uncheck();
  await expect(page.getByRole("slider", { name: "Volume: Música" })).toBeDisabled();
  await page.waitForTimeout(1200);
  const { notes } = await seen();
  await page.waitForTimeout(1500);
  expect((await seen()).notes).toBe(notes);
  await page.keyboard.press("Escape");

  // Com a música desligada, quem toca é o filme.
  await page.getByRole("button", { name: "Ver de novo" }).click();
  await expect.poll(async () => (await seen()).notes, { timeout: 30_000 }).toBeGreaterThan(notes);
  await page.getByRole("link", { name: "Fechar" }).click();
  await expect.poll(async () => (await seen()).open).toBe(0);
});

test("sem WebGL, a página avisa e continua útil", async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  // Rede lenta: a home monta antes de a foto dela chegar.
  await page.route(/avatar/, async (route) => {
    await new Promise((done) => setTimeout(done, 1500));
    await route.continue().catch(() => {});
  });
  await page.goto("/github");
  const notice = island(page).getByRole("status");
  await expect(notice).toHaveText("O 3D não abriu. Recarregar costuma resolver.");
  await expect(island(page).getByRole("button", { name: "Recarregar" })).toBeVisible();
  // A home chega por trás um pouco depois, e os efeitos dela também usam canvas.
  await page.locator("[data-home] [data-morph=github]").waitFor({ state: "attached" });
  await page.waitForTimeout(300);
  await expect(notice).toBeAttached();
  await expect(page.getByRole("link", { name: "Ver o perfil" })).toHaveAttribute("href", /github\.com/);
});

test.describe("com movimento reduzido", () => {
  // Aqui o 3D é desenhado pelo processador.
  test.slow();
  test.use({ contextOptions: { reducedMotion: "reduce" } });

  test("a ilha já aparece pronta, e o céu segue o relógio de quem abriu", async ({ page }) => {
    await at(page, "22:10");
    await page.goto("/github");
    await expect(island(page)).toHaveAttribute("data-ink", "light");
    await expect(page.getByRole("button", { name: "Ver de novo" })).toBeEnabled({ timeout: 30_000 });

    await expect(sky(page)).toContainText("27°");
    await expect(sky(page)).toContainText("Brasília");
    await expect(sky(page)).toContainText("22:10");
    await sky(page).click();
    const hours = page.getByRole("group", { name: "Hora" });
    await hours.getByRole("button", { name: "Meio-dia" }).click();
    await expect(sky(page)).toContainText("12:00");
    await expect(island(page)).toHaveAttribute("data-ink", "dark");
    await hours.getByRole("button", { name: "Agora" }).click();
    await expect(sky(page)).toContainText("22:10");
    // O primeiro Esc fecha só o menu.
    await page.keyboard.press("Escape");
    await expect(hours).toBeHidden();
    await expect(sky(page)).toBeFocused();
    await expect(page).toHaveURL("/github");
  });

  test("o céu muda com o tempo, e dá para espiar os outros", async ({ page }) => {
    await at(page, "12:00");
    await page.route("**/api/clima", (route) => route.fulfill({ json: weather("storm", { temperature: 19 }) }));
    await page.goto("/github");
    await expect(sky(page)).toBeEnabled({ timeout: 30_000 });
    await expect(sky(page)).toContainText("19°");
    await expect(sky(page)).toContainText("Tempestade");
    await sky(page).click();
    await page.getByRole("group", { name: "Clima" }).getByRole("button", { name: "Neve" }).click();
    await expect(sky(page)).toContainText("Neve");
    // A temperatura é a de verdade: some enquanto o tempo é de mentira.
    await expect(sky(page)).not.toContainText("19°");
    await page.getByRole("group", { name: "Clima" }).getByRole("button", { name: "Agora" }).click();
    await expect(sky(page)).toContainText("19°");
  });

  test("sem permissão, avisa e continua em Brasília", async ({ page }) => {
    await page.goto("/github");
    await expect(sky(page)).toBeEnabled({ timeout: 30_000 });
    await sky(page).click();
    await page.getByRole("button", { name: "Onde estou" }).click();
    await expect(island(page).getByText(/^Seu navegador não liberou a localização/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Brasília", exact: true })).toHaveAttribute("aria-pressed", "true");
  });

  test.describe("com a localização liberada", () => {
    test.use({ permissions: ["geolocation"], geolocation: { latitude: 38.722_25, longitude: -9.139_34 } });

    test("usa o clima e o relógio de lá, e a posição sai arredondada", async ({ page }) => {
      await at(page, "09:00");
      const asked: unknown[] = [];
      await page.route("**/api/clima", (route) => {
        const place = route.request().postDataJSON();
        asked.push(place);
        return route.fulfill({ json: place.lat ? weather("rain", { temperature: 11, offset: 0 }) : weather() });
      });
      await page.goto("/github");
      await expect(sky(page)).toContainText("Sua região");
      await expect(sky(page)).toContainText("11°");
      await expect(sky(page)).toContainText("12:00", { timeout: 30_000 });
      expect(asked).toEqual([{}, { lat: 38.7, lon: -9.1 }]);
      await sky(page).click();
      await page.getByRole("button", { name: "Brasília", exact: true }).click();
      await expect(sky(page)).toContainText("27°");
      await expect(sky(page)).toContainText("09:00");
      // Enquanto procura, nada no menu muda de lugar.
      const group = page.getByRole("group", { name: "Clima" });
      const top = (await group.boundingBox())!.y;
      const here = page.getByRole("button", { name: "Onde estou" });
      await here.click();
      await expect(here).toHaveAttribute("aria-pressed", "true");
      expect((await group.boundingBox())!.y).toBe(top);
      await expect(sky(page)).toContainText("11°");
      expect((await group.boundingBox())!.y).toBe(top);
    });
  });

  test("a linha do tempo abre no mouse ou no clique, e recolhe", async ({ page }) => {
    await page.goto("/github");
    await expect(opener(page)).toBeEnabled({ timeout: 30_000 });
    await opener(page).hover();
    await expect(opener(page)).toHaveAttribute("aria-expanded", "true");
    await page.mouse.move(700, 300);
    await expect(opener(page)).toHaveAttribute("aria-expanded", "false");
    await opener(page).press("Enter");
    await expect(timeline(page)).toBeFocused();
    await page.getByRole("button", { name: "Recolher a linha do tempo" }).press("Enter");
    await expect(opener(page)).toBeFocused();
    await expect(opener(page)).toHaveAttribute("aria-expanded", "false");
  });

  for (const [path, scene] of [["/github", ".island [role=img]"], ["/mira", "canvas[role=img]"]])
    test(`${path} não pisca preto quando a janela muda de tamanho`, async ({ page }) => {
      await page.goto(path);
      // A cena só aparece depois do primeiro desenho.
      await expect(page.locator(scene)).toHaveCSS("opacity", "1", { timeout: 30_000 });
      await page.waitForTimeout(1000);
      const canvas = page.locator(`${scene} canvas, ${scene}:is(canvas)`);
      // Lê o canvas no mesmo quadro em que ele muda de tamanho, antes de ele ir para a tela.
      const watching = await canvas.evaluateHandle(async (node: HTMLCanvasElement) => {
        let seen: (lit: number) => void;
        const lit = new Promise<number>((done) => (seen = done));
        await new Promise<void>((armed) => {
          let calls = 0;
          new ResizeObserver(() => {
            // A primeira chamada é a de quando ele começa a olhar.
            if (++calls === 1) return armed();
            if (calls > 2) return;
            const copy = Object.assign(document.createElement("canvas"), { width: 32, height: 32 }).getContext("2d")!;
            copy.drawImage(node, 0, 0, 32, 32);
            seen(copy.getImageData(0, 0, 32, 32).data.filter((value, at) => at % 4 < 3 && value > 12).length);
          }).observe(node);
        });
        return { lit };
      });
      await page.setViewportSize({ width: 1100, height: 700 });
      expect(await watching.evaluate(({ lit }) => lit)).toBeGreaterThan(300);
    });

  test("o balão diz o que houve no dia que está debaixo do cursor", async ({ page }) => {
    await page.goto("/github");
    await expect(page.getByRole("button", { name: "Ver de novo" })).toBeEnabled({ timeout: 30_000 });
    const box = (await page.locator(".island [role=img] canvas").boundingBox())!;
    const tip = page.locator(".island p + p").filter({ hasText: /^\d+ de \p{L}+ de 20\d\d$/u });
    await expect(async () => {
      await page.mouse.move(box.x + box.width / 2 - 8, box.y + box.height * 0.5);
      await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.52);
      await expect(tip).toBeVisible({ timeout: 1500 });
    }).toPass();
    const balloon = (await tip.boundingBox())!;
    expect(Math.abs(balloon.x + balloon.width / 2 - (box.x + box.width / 2))).toBeLessThan(60);
  });

  test("as construções e o ano funcionam pelo teclado", async ({ page }) => {
    await page.goto("/github");
    const lighthouse = page.getByRole("group", { name: "Construções" }).getByRole("button").first();
    await expect(lighthouse).toBeEnabled({ timeout: 30_000 });
    await lighthouse.press("Enter");
    await expect(lighthouse).toHaveAttribute("aria-pressed", "true");
    await opener(page).press("Enter");
    await timeline(page).press("Home");
    await expect(timeline(page)).toHaveValue("0");
    await expect(timeline(page)).toHaveAttribute("aria-valuetext", /^\d+ de \S+: .*contribuiç/);
    await expect(lighthouse).toHaveAttribute("aria-pressed", "false");
    // Uma construção que ainda não existia neste dia traz o filme até ela.
    await lighthouse.press("Enter");
    await expect(timeline(page)).not.toHaveValue("0");
  });
});

test.describe("sem a animação de entrada", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });

  test("o desenho do cartão aparece sem o cursor em cima", async ({ page }) => {
    await page.goto("/");
    // Atrás do fundo do cartão, o mar viria depois dele na pilha, e a serra só surgiria no hover.
    const pile = await page.locator('[data-morph="github"]').evaluate((node) => {
      const { left, bottom } = node.getBoundingClientRect();
      // O desenho ignora o cursor, e a pilha só conta quem o recebe.
      node.querySelector<HTMLElement>(".peaks-sea")!.style.pointerEvents = "auto";
      return document.elementsFromPoint(left + 200, bottom - 6).flatMap((one) => (one === node ? "cartão" : one.matches(".peaks-sea") ? "mar" : []));
    });
    expect(pile).toEqual(["mar", "cartão"]);
  });
});
