import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

type Stage = HTMLCanvasElement & { engine: { cursor(what?: "alvo" | "segredo", index?: number): { x: number; y: number } | null } };

// Janela menor: sem placa de vídeo, cada pixel do 3D custa caro.
test.use({ locale: "pt-BR", viewport: { width: 960, height: 600 }, launchOptions: { args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] } });

/** Leva o cursor até o alvo, sem o cursor preso: a mira segue a posição dele na sala. */
async function aimAt(page: Page, what: "alvo" | "segredo" = "alvo", index = 0) {
  const point = await page.locator("[data-panel] canvas").evaluate((canvas, [what, index]) => {
    const cursor = (canvas as Stage).engine.cursor(what, index);
    const box = canvas.getBoundingClientRect();
    return cursor && { x: box.left + ((cursor.x + 1) / 2) * box.width, y: box.top + ((1 - cursor.y) / 2) * box.height };
  }, [what, index] as const);
  if (point) await page.mouse.move(point.x, point.y);
  return point !== null;
}

async function shoot(page: Page, what?: "alvo" | "segredo", index?: number) {
  await aimAt(page, what, index);
  await page.mouse.down();
  await page.mouse.up();
}

/** Mira em um segredo e atira no mesmo instante: com a página lenta, entre um e outro o coice do tiro anterior já mudou a mira. */
const snap = (page: Page, index = 0) =>
  page.locator("[data-panel] canvas").evaluate((canvas, index) => {
    const at = (canvas as Stage).engine.cursor("segredo", index);
    const box = canvas.getBoundingClientRect();
    const event = { bubbles: true, pointerType: "mouse", clientX: box.left + (((at?.x ?? 0) + 1) / 2) * box.width, clientY: box.top + ((1 - (at?.y ?? 0)) / 2) * box.height };
    canvas.dispatchEvent(new PointerEvent("pointermove", { ...event, button: -1 }));
    canvas.dispatchEvent(new PointerEvent("pointerdown", { ...event, button: 0 }));
    window.dispatchEvent(new PointerEvent("pointerup", event));
  }, index);

const tab = (page: Page, name: string) => page.getByRole("tab", { name }).click();

/** O botão da faca durante a rodada. Com mouse ele não aparece, mas diz se ela está na mão. */
const knifeOut = (page: Page) => page.locator("button[aria-pressed]", { hasText: "Faca" });

/** Sem cursor preso o teste mira por posição, o mesmo caminho de quando o navegador nega. */
const denyLock = (page: Page) =>
  page.addInitScript(() => {
    HTMLCanvasElement.prototype.requestPointerLock = () => Promise.reject(new Error("negado"));
  });

test("uma rodada inteira libera as skins certas e guarda", async ({ page }) => {
  // Sem placa de vídeo, o 3D roda no processador e disputa com os outros testes.
  test.slow();
  await denyLock(page);
  await page.goto("/mira");
  await page.getByRole("button", { name: "Começar" }).click();
  await expect(page.getByText("0 de 20, nenhum erro")).toBeVisible();

  const canvas = (await page.locator("[data-panel] canvas").boundingBox())!;
  await page.mouse.move(canvas.x + 40, canvas.y + 40);
  await page.mouse.down();
  await page.mouse.up();
  await expect(page.getByText("0 de 20, 1 erro")).toBeVisible();

  for (let hit = 0; hit < 20; hit++) await shoot(page);
  const verdict = page.getByRole("heading", { level: 2, name: /Você liberou/ });
  await expect(verdict).toBeFocused();
  await expect(verdict).toContainText("Submetralhadora");
  await expect(verdict).toContainText("Azul elétrico");
  await expect(page.getByText("95%")).toBeVisible();
  // O gráfico tem uma versão em lista para quem não vê as barras.
  await expect(page.getByRole("figure").getByRole("listitem")).toHaveCount(20);

  await page.getByRole("button", { name: "Ver no arsenal" }).click();
  // Skin bloqueada dá para experimentar, mas não fica: o jogo segue com a de antes.
  const locked = page.getByRole("button", { name: /^Precisão, Rara, bloqueada/ });
  await locked.click();
  await expect(page.getByText("No acerto: uma mira que se abre")).toBeVisible();
  await expect(page.getByText("Só experimentando. Pistola: 20 alvos sem errar.")).toBeVisible();
  await expect(locked).toHaveAttribute("aria-pressed", "false");
  await page.getByRole("button", { name: /^Submetralhadora/ }).click();
  await page.getByRole("button", { name: "Azul elétrico" }).click();
  await tab(page, "Jogar");
  await expect(page.getByRole("heading", { name: "20 segundos. Não solte o alvo." })).toBeVisible();
  await page.reload();
  await tab(page, "Arsenal");
  await expect(page.getByRole("button", { name: "Azul elétrico" })).toHaveAttribute("aria-pressed", "true");
});

test("Esc pausa, o console também, e a última cena fica no cartão da home", async ({ page }) => {
  test.slow();
  await page.goto("/mira");
  await page.getByRole("button", { name: "Começar" }).click();
  await expect(page.getByText("0 de 20")).toBeVisible();
  // Com o mouse preso, o Esc é do navegador e só solta o mouse. Um sinal só: o segundo fecharia a tela.
  const locked = await page.evaluate(() => {
    const held = document.pointerLockElement !== null;
    document.exitPointerLock();
    return held;
  });
  if (!locked) await page.keyboard.press("Escape");
  const resume = page.getByRole("button", { name: "Continuar" });
  await expect(resume).toBeFocused();
  await resume.click();
  await expect(resume).toBeHidden();
  await page.keyboard.press("Control+k");
  await expect(page.getByLabel("Comando")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(resume).toBeVisible();
  await page.getByRole("link", { name: "Fechar e voltar para o início" }).click();
  await expect(page.locator("[data-morph=aim] img")).toHaveAttribute("src", /^data:image\/jpeg/);
});

test("o bloco fora do lugar abre um mundo novo", async ({ page }) => {
  test.slow();
  await denyLock(page);
  await page.goto("/mira");
  const world = page.getByRole("button", { name: /^Mundo de blocos/ });
  await tab(page, "Cenários");
  await expect(world).toHaveAttribute("aria-disabled", "true");
  await tab(page, "Jogar");
  await page.getByRole("button", { name: "Começar" }).click();
  await expect(page.getByText("0 de 20, nenhum erro")).toBeVisible();
  for (let hit = 0; hit < 4; hit++) await snap(page);
  // São cinco tiros, ou mais, se uma galinha passar na frente.
  await expect(async () => {
    await snap(page);
    await expect(page.getByText("Você quebrou o bloco.")).toBeVisible({ timeout: 2000 });
  }).toPass();
  // Procurar segredo não estraga a precisão.
  await expect(page.getByText("0 de 20, nenhum erro")).toBeVisible();
  await page.keyboard.press("Escape");
  await tab(page, "Cenários");
  await world.click();
  await expect(world).toHaveAttribute("aria-pressed", "true");
  await tab(page, "Jogar");
  await expect(page.getByRole("button", { name: "Começar" })).toBeVisible();
});

test("impulse 101 abre as armas, e o rifle gasta os três pentes", async ({ page }) => {
  test.slow();
  await denyLock(page);
  await page.goto("/mira");
  await page.keyboard.press("Control+k");
  await page.getByLabel("Comando").fill("impulse 101");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Todas as armas liberadas")).toBeVisible();
  await page.keyboard.press("Escape");
  await tab(page, "Arsenal");
  await page.getByRole("button", { name: /^Rifle/ }).click();
  await tab(page, "Jogar");
  await page.getByRole("button", { name: "Começar" }).click();
  await expect(page.getByText("20 balas, 0 no alvo")).toBeVisible();
  await aimAt(page);
  await page.mouse.down();
  const again = page.getByRole("button", { name: "Jogar de novo" });
  while (!(await again.isVisible())) {
    await aimAt(page);
    await page.waitForTimeout(60);
  }
  await page.mouse.up();
  await expect(page.getByText("das balas no alvo")).toBeVisible();
  await expect(page.getByText(/^\d+ de 20$/)).toBeVisible();
});

const KONAMI = ["ArrowUp", "ArrowUp", "ArrowDown", "ArrowDown", "ArrowLeft", "ArrowRight", "ArrowLeft", "ArrowRight", "b", "a"];

test("efeitos e música desligam em separado, e o código antigo ainda funciona", async ({ page }) => {
  test.slow();
  await page.goto("/mira");
  await expect(page.getByRole("button", { name: "Começar" })).toBeVisible({ timeout: 30_000 });
  await tab(page, "Ajustes");
  await page.getByRole("switch", { name: "Música" }).uncheck();
  await expect(page.getByRole("slider", { name: "Volume: Música" })).toBeDisabled();
  await page.getByTitle("Círculo").click();
  await expect(page.getByRole("radio", { name: "Círculo" })).toBeChecked();
  for (const key of KONAMI) await page.keyboard.press(key);
  await expect(page.getByText("30 vidas não dá.")).toBeVisible();
  await page.reload();
  await tab(page, "Ajustes");
  await expect(page.getByRole("radio", { name: "Círculo" })).toBeChecked();
  await expect(page.getByRole("switch", { name: "Música" })).not.toBeChecked();
  await expect(page.getByRole("switch", { name: "Efeitos" })).toBeChecked();
  // Q e E andam pelas abas, como em todo jogo.
  await page.keyboard.press("q");
  await page.keyboard.press("q");
  await expect(page.getByRole("tab", { name: "Arsenal" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("button", { name: "Ouro 24k, Secreta, nova" })).toBeVisible();
});

test("F e Y inspecionam a arma durante a rodada, e não abrem a tela cheia", async ({ page }) => {
  test.slow();
  await denyLock(page);
  await page.goto("/mira");
  await page.getByRole("button", { name: "Começar" }).click({ timeout: 30_000 });
  const inspections = await page.evaluateHandle(() => {
    const canvas = document.querySelector<HTMLCanvasElement & { engine: { inspect(): void } }>("canvas[role=img]")!;
    const seen: number[] = [];
    const { inspect } = canvas.engine;
    canvas.engine.inspect = () => {
      seen.push(1);
      inspect();
    };
    return seen;
  });
  await expect(page.getByText("0 de 20, nenhum erro")).toBeVisible();
  await page.keyboard.press("f");
  await page.keyboard.press("y");
  expect(await inspections.jsonValue()).toEqual([1, 1]);
  expect(await page.evaluate(() => document.fullscreenElement)).toBeNull();
  await expect(page.getByText("0 de 20, nenhum erro")).toBeVisible();
});

test("a sensibilidade do Valorant vira a do CS2 e fica guardada", async ({ page }) => {
  await page.goto("/mira");
  await tab(page, "Ajustes");
  await page.getByText("Valorant", { exact: true }).click();
  const field = page.getByLabel("A sua no Valorant");
  await field.fill("0,4");
  await expect(page.getByText("No CS2, seria 1,273.")).toBeVisible();
  // Um número impossível avisa, e não estraga o que estava guardado.
  await field.fill("0");
  await expect(field).toHaveAttribute("aria-invalid", "true");
  await field.blur();
  await expect(field).toHaveValue("0,4");
  await page.reload();
  await tab(page, "Ajustes");
  await expect(page.getByLabel("A sua no Valorant")).toHaveValue("0,4");
  await page.getByText("CS2", { exact: true }).click();
  await expect(page.getByLabel("A sua no CS2")).toHaveValue("1,273");
  await expect(page.getByRole("switch", { name: "Campo de visão do CS2" })).toBeChecked();
});

test("no Natal tem presente na sala; em junho, nem sinal", async ({ page }) => {
  test.slow();
  await denyLock(page);
  await page.clock.setFixedTime(new Date(2026, 5, 10, 12));
  await page.goto("/mira");
  await tab(page, "Arsenal");
  await expect(page.getByRole("button", { name: /^Azul elétrico/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Bengala doce/ })).toHaveCount(0);

  await page.clock.setFixedTime(new Date(2026, 11, 20, 12));
  await page.reload();
  await tab(page, "Arsenal");
  await expect(page.getByRole("button", { name: "Bengala doce, Edição limitada, bloqueada" })).toBeVisible();
  await tab(page, "Jogar");
  await page.getByRole("button", { name: "Começar" }).click();
  await expect(page.getByText("0 de 20, nenhum erro")).toBeVisible();
  // Às vezes uma galinha passa na frente do presente: atira de novo.
  await expect(async () => {
    await snap(page, 1);
    await expect(page.getByText("Feliz Natal! A skin Bengala doce é sua.")).toBeVisible({ timeout: 2000 });
  }).toPass();
  await page.keyboard.press("Escape");
  await tab(page, "Arsenal");
  await expect(page.getByRole("button", { name: "Bengala doce, Edição limitada, nova", exact: true })).toBeVisible();
});

test("sem WebGL, a página explica", async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto("/mira");
  await expect(page.getByText("O 3D não abriu.")).toBeVisible();
});

test("o Three.js só é baixado na página do jogo", async ({ page }) => {
  const heavy: string[] = [];
  page.on("response", async (response) => {
    if (response.url().endsWith(".js") && (await response.body().catch(() => Buffer.alloc(0))).includes("WebGLRenderer")) heavy.push(response.url());
  });
  await page.goto("/", { waitUntil: "networkidle" });
  expect(heavy).toEqual([]);
});

test("o link de desafio leva aos mesmos alvos e diz quem ganhou", async ({ page }) => {
  test.slow();
  await denyLock(page);
  await page.goto("/mira?desafio=2026-12-25&tempo=9999");
  await expect(page.getByRole("heading", { name: "Te desafiaram: bata 9999 ms." })).toBeVisible();
  await page.getByRole("button", { name: "Aceitar" }).click();
  await expect(page.getByText("0 de 20, nenhum erro")).toBeVisible();
  for (let hit = 0; hit < 20; hit++) await shoot(page);
  await expect(page.getByRole("heading", { level: 2, name: /Você venceu por \d+ ms/ })).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Desafiar alguém" }).click();
  expect((await download).suggestedFilename()).toBe("treino-de-mira.png");
  // Uma rodada só ainda não é histórico.
  await expect(page.getByRole("button", { name: /^Últimas/ })).toHaveCount(0);
});

test("a bomba aparece na segunda rodada e o código desarma", async ({ page }) => {
  test.slow();
  await denyLock(page);
  // Com a faca, a tecla 3 tem dois donos: com a bomba armada, ela é da senha.
  await page.addInitScript(() => localStorage.setItem("nsantos:mira", JSON.stringify({ knife: true })));
  await page.goto("/mira");
  await page.getByRole("button", { name: "Começar" }).click();
  await expect(page.getByText("0 de 20, nenhum erro")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Recomeçar" }).click();
  // O relógio do jogo anda no máximo 0,05 s por quadro: a 2 quadros por segundo, os até 5,5 s viram mais de um minuto.
  await expect(page.getByText("A bomba foi plantada.")).toBeVisible({ timeout: 150_000 });
  for (const key of "7355608") await page.keyboard.press(key);
  await expect(page.getByText("Bomba desarmada. A skin Pacote é sua.")).toBeVisible();
  await expect(knifeOut(page)).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByText("No console, digite tema cs.")).toBeVisible();
  await expect(page.getByText("0 de 20, nenhum erro")).toBeVisible();
});

test("na pista dos robôs, a cabeça conta e o corpo não", async ({ page }) => {
  test.slow();
  await denyLock(page);
  await page.addInitScript(() => localStorage.setItem("nsantos:mira", JSON.stringify({ world: "pista", worlds: ["pista"] })));
  await page.goto("/mira");
  await page.getByRole("button", { name: "Começar" }).click();
  await expect(page.getByText("0 de 20, nenhum erro")).toBeVisible();
  // O robô anda: um ou outro tiro pode passar do lado.
  for (let shot = 0; shot < 12; shot++) await shoot(page);
  await expect(page.getByText(/^([3-9]|1[0-2]) de 20/)).toBeVisible();
});

test("o queijo da orla acaba, e o Pipo só repõe com aprovação", async ({ page }) => {
  test.slow();
  await denyLock(page);
  await page.addInitScript(() => localStorage.setItem("nsantos:mira", JSON.stringify({ world: "cidade", worlds: ["cidade"] })));
  await page.goto("/mira");
  await page.getByRole("button", { name: "Começar" }).click();
  await expect(page.getByText("0 de 20, nenhum erro")).toBeVisible();
  const skins = () => page.evaluate(() => JSON.parse(localStorage.getItem("nsantos:mira")!).open ?? []) as Promise<string[]>;
  // Um alvo pode nascer na frente do carrinho e levar um dos tiros.
  await expect(async () => {
    await snap(page);
    await expect(page.getByText("O queijo acabou.")).toBeVisible({ timeout: 700 });
  }).toPass({ timeout: 80_000 });
  expect(await skins()).not.toContain("pipo");
  await expect(async () => {
    await snap(page, 1);
    await expect(page.getByText("Aprovado!")).toBeVisible({ timeout: 700 });
  }).toPass({ timeout: 30_000 });
  expect(await skins()).toContain("pipo");
});

for (const [world, name] of [["sala", "na sala"], ["cidade", "na orla"], ["estacao", "na estação"]]) {
  test(`no celular em pé, todo segredo ${name} cabe na tela`, async ({ page }) => {
    test.slow();
    await denyLock(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript((world) => localStorage.setItem("nsantos:mira", JSON.stringify({ world, worlds: [world] })), world);
    await page.goto("/mira");
    await page.getByRole("button", { name: "Começar" }).click();
    await expect(page.getByText("0 de 20, nenhum erro")).toBeVisible();
    /** Até onde cada segredo fica do meio da tela: 1 é a borda. */
    const spread = () =>
      page.locator("[data-panel] canvas").evaluate((canvas) => {
        const { engine, clientWidth, clientHeight } = canvas as Stage;
        const edge = Math.tan((37 * Math.PI) / 180) * (clientWidth / clientHeight);
        const all: number[] = [];
        for (let index = 0; ; index++) {
          const cursor = engine.cursor("segredo", index);
          if (!cursor) return all;
          all.push(Math.abs(Math.tan(cursor.x * 0.62)) / edge);
        }
      });
    await expect.poll(async () => (await spread()).length).toBeGreaterThan(0);
    for (const at of await spread()) expect(at).toBeLessThan(0.97);
  });
}

test("com três estrelas dá para tentar a sorte, e letra errada não libera nada", async ({ page }) => {
  test.slow();
  await denyLock(page);
  // Fora de época, o primeiro segredo da sala é o bloco e os três seguintes são as galinhas.
  await page.clock.setFixedTime(new Date(2026, 5, 10, 12));
  await page.goto("/mira");
  await page.getByRole("button", { name: "Começar" }).click();
  await expect(page.getByText("0 de 20, nenhum erro")).toBeVisible();
  await expect(async () => {
    // A cada tiro as galinhas correm.
    await snap(page, 1);
    await expect(page.getByText("Procurado: 3 de 3 estrelas")).toBeAttached({ timeout: 300 });
  }).toPass({ timeout: 60_000, intervals: [50] });
  await page.keyboard.type("hesoyam");
  await page.keyboard.press("Escape");
  await page.getByRole("textbox", { name: "Procurado: 3 de 3 estrelas" }).pressSequentially("aezakmi");
  await expect(page.getByText("Trapaça ativada.")).toHaveCount(0);
  expect((await page.evaluate(() => JSON.parse(localStorage["nsantos:mira"]))).guns).toEqual(["pistol"]);
});

test.describe("na estação", () => {
  // O relógio do jogo anda no máximo 0,05 s por quadro, e a visita leva uns 15 s dele. Tela pequena para dar mais quadros.
  test.use({ viewport: { width: 480, height: 400 } });
  const near = (page: Page) => page.getByText("Tem algo na ventilação, e ela reage a barulho.");
  test.beforeEach(async ({ page }) => {
    test.setTimeout(300_000);
    await denyLock(page);
    await page.addInitScript(() => localStorage.setItem("nsantos:mira", JSON.stringify({ world: "estacao", worlds: ["estacao"] })));
    await page.goto("/mira");
    await page.getByRole("button", { name: "Começar" }).click();
    await expect(near(page)).toBeVisible({ timeout: 120_000 });
  });

  test("segurar o tiro até ela ir embora dá a skin e o tema", async ({ page }) => {
    await expect(page.getByText("A skin Organismo é sua.")).toBeVisible({ timeout: 150_000 });
    await expect(page.getByText("No console, digite tema estacao.")).toBeVisible();
  });

  test("atirar com ela por perto chama, e a skin não vem", async ({ page }) => {
    await expect(async () => {
      await page.mouse.down();
      await page.mouse.up();
      await expect(page.getByText("Ela ouviu.")).toBeVisible({ timeout: 1000 });
    }).toPass({ timeout: 60_000 });
    expect(await page.evaluate(() => JSON.parse(localStorage["nsantos:mira"]).open ?? [])).not.toContain("organismo");
  });
});

for (const [width, height] of [[480, 320], [667, 375]])
  test(`em ${width} por ${height}, nada do menu fica por cima do que se clica`, async ({ page }) => {
    test.slow();
    await page.setViewportSize({ width, height });
    await page.goto("/mira");
    // `trial`: confere se o clique chegaria, sem clicar.
    await page.getByRole("button", { name: "Começar" }).click({ trial: true });
    for (const name of ["Jogar", "Arsenal", "Cenários", "Ajustes"]) await page.getByRole("tab", { name }).click({ trial: true, timeout: 10_000 });
    await page.getByRole("link", { name: "Fechar e voltar" }).click({ trial: true, timeout: 10_000 });
  });

test("o telefone da sala completa a ligação e abre a estação", async ({ page }) => {
  test.slow();
  await denyLock(page);
  await page.goto("/mira");
  await page.getByRole("button", { name: "Começar" }).click();
  await expect(page.getByText("0 de 20, nenhum erro")).toBeVisible();
  // O telefone é o último segredo da lista, com ou sem festa na sala.
  const last = await page.locator("[data-panel] canvas").evaluate((canvas) => {
    let index = 0;
    while ((canvas as Stage).engine.cursor("segredo", index)) index++;
    return index - 1;
  });
  await expect(async () => {
    await shoot(page, "segredo", last);
    await expect(page.getByText("Linha completa.")).toBeVisible({ timeout: 700 });
  }).toPass({ timeout: 60_000 });
  await page.keyboard.press("Escape");
  await tab(page, "Cenários");
  await expect(page.getByRole("button", { name: /^Estação em órbita/ })).toHaveAttribute("aria-disabled", "false");
});

test("no arsenal, as suas vêm separadas, cada arma tem a sua skin e a nova vem marcada", async ({ page }) => {
  test.slow();
  await page.addInitScript(() => localStorage.getItem("nsantos:mira") ?? localStorage.setItem("nsantos:mira", JSON.stringify({ guns: ["smg"], open: ["mar", "diamante", "eletrico"], fresh: ["eletrico"], records: { pistol: 700, smg: 0.31 } })));
  const saved = () => page.evaluate(() => JSON.parse(localStorage["nsantos:mira"]));
  await page.goto("/mira");
  await page.getByRole("tab", { name: /^Arsenal/ }).click();
  const mine = page.getByRole("list", { name: "Suas" }).getByRole("button");
  await expect(mine).toHaveCount(4);
  await expect(mine.first()).toHaveAccessibleName(/^Diamante/);
  await expect(mine.last()).toHaveAccessibleName(/^Azul elétrico.*nova/);
  await page.getByLabel("Ordem das skins").selectOption("novas");
  await expect(mine.first()).toHaveAccessibleName(/^Azul elétrico/);
  expect((await saved()).fresh).toEqual([]);

  await page.getByRole("button", { name: /^Submetralhadora/ }).click();
  await page.getByRole("button", { name: /^Diamante/ }).click();
  expect(await saved()).toMatchObject({ skin: "grafite", outfit: { smg: "diamante" } });
  await page.getByRole("button", { name: /^Pistola/ }).click();
  await expect(page.getByRole("button", { name: /^Grafite/ })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: /^Submetralhadora/ }).click();
  await page.getByRole("button", { name: "Usar em todas as armas" }).click();
  expect(await saved()).toMatchObject({ skin: "diamante", outfit: {} });
  await expect(page.getByRole("button", { name: "Usar em todas as armas" })).toHaveCount(0);
  // A trancada diz o que falta e o quanto a pessoa já chegou perto.
  await page.getByRole("list", { name: "Bloqueadas" }).getByRole("button", { name: /^Neon/ }).click();
  await expect(page.getByRole("status").filter({ hasText: /Só experimentando.*Seu melhor: 31%/ })).toBeVisible();
});

test.describe("no toque", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

  test("o celular vibra no tiro e no acerto, e dá para desligar", async ({ page }) => {
    test.slow();
    await page.addInitScript(() => {
      const buzzes: unknown[] = [];
      Object.assign(window, { buzzes });
      Object.defineProperty(navigator, "vibrate", { value: (pattern: unknown) => (buzzes.push(pattern), true), configurable: true });
    });
    const buzzes = () => page.evaluate(() => (window as unknown as { buzzes: number[] }).buzzes);
    /** Toca no alvo: no toque a câmera fica parada, então o ângulo vira posição pela abertura da lente. */
    const tap = async () => {
      const point = await page.locator("[data-panel] canvas").evaluate((canvas) => {
        const cursor = (canvas as Stage).engine.cursor();
        const box = canvas.getBoundingClientRect();
        const yaw = (cursor?.x ?? 0) * 0.62;
        const lens = Math.tan((37 * Math.PI) / 180);
        return { x: box.left + ((Math.tan(yaw) / (lens * (box.width / box.height)) + 1) / 2) * box.width, y: box.top + ((1 - Math.tan((cursor?.y ?? 0) * 0.32) / Math.cos(yaw) / lens) / 2) * box.height };
      });
      await page.touchscreen.tap(point.x, point.y);
    };
    await page.goto("/mira");
    await page.getByRole("button", { name: "Começar" }).tap();
    await expect(page.getByText("0 de 20, nenhum erro")).toBeVisible();
    await tap();
    await expect(page.getByText("1 de 20, nenhum erro")).toBeVisible();
    expect(await buzzes()).toEqual([28, 70]);

    // Inspecionar no toque não tira o foco da sala, então a rodada segue.
    await page.getByRole("button", { name: "Inspecionar" }).tap();
    await expect(page.getByText(/^1 de 20/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Continuar" })).toBeHidden();

    await page.getByRole("button", { name: "Pausar" }).tap();
    await page.getByRole("tab", { name: "Ajustes" }).tap();
    await page.getByRole("switch", { name: "Vibração" }).tap();
    await page.getByRole("tab", { name: "Jogar" }).tap();
    await page.getByRole("button", { name: "Continuar" }).tap();
    await tap();
    await expect(page.getByText(/^2 de 20/)).toBeVisible();
    expect(await buzzes()).toEqual([28, 70]);
  });
});

test("a faca se mostra no arsenal, e só sai da bainha para quem ganhou", async ({ page }) => {
  test.slow();
  await denyLock(page);
  const start = async () => {
    await page.getByRole("button", { name: "Começar" }).click({ timeout: 30_000 });
    await expect(page.getByText("0 de 20, nenhum erro")).toBeVisible();
  };
  /** Um clique no canto, longe de qualquer alvo. */
  const click = async () => {
    const canvas = (await page.locator("[data-panel] canvas").boundingBox())!;
    await page.mouse.move(canvas.x + 40, canvas.y + 40);
    await page.mouse.down();
    await page.mouse.up();
  };
  await page.goto("/mira");
  await tab(page, "Arsenal");
  const knife = page.getByRole("button", { name: /^Faca/ });
  await expect(knife).toContainText("Elite nas quatro armas: 0 de 4");
  await knife.click();
  await expect(knife).toHaveAttribute("aria-pressed", "true");
  await tab(page, "Jogar");
  await start();
  // Bloqueada, a tecla não faz nada: o clique continua sendo um tiro.
  await page.keyboard.press("3");
  await click();
  await expect(page.getByText("0 de 20, 1 erro")).toBeVisible();

  await page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem("nsantos:mira") ?? "{}");
    localStorage.setItem("nsantos:mira", JSON.stringify({ ...saved, knife: true }));
  });
  await page.reload();
  await start();
  await page.keyboard.press("3");
  await expect(knifeOut(page)).toHaveAttribute("aria-pressed", "true");
  await click();
  await page.keyboard.press("f");
  await expect(page.getByText("0 de 20, nenhum erro")).toBeVisible();
  // De volta à pistola.
  await page.keyboard.press("1");
  await click();
  await expect(page.getByText("0 de 20, 1 erro")).toBeVisible();
});

test("no celular, chegar na última arma do arsenal não empurra a tela", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/mira");
  await expect(page.getByRole("button", { name: "Começar" })).toBeVisible({ timeout: 30_000 });
  await tab(page, "Arsenal");
  const knife = page.getByRole("button", { name: /^Faca/ });
  await knife.click();
  await expect(knife).toBeInViewport({ ratio: 0.9 });
  // Nada em volta da lista tem para onde rolar, nem escondido.
  const wide = await knife.evaluate((element) => {
    const found: string[] = [];
    for (let node = element.closest("ul")?.parentElement; node; node = node.parentElement) if (node.scrollWidth > node.clientWidth) found.push(node.className);
    return found;
  });
  expect(wide).toEqual([]);
});
