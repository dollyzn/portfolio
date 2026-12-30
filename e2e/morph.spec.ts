import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

test.use({ locale: "pt-BR" });

/** Espera a entrada da tela acabar e o endereço das telas estar carregado. */
async function openHome(page: Page) {
  await page.goto("/", { waitUntil: "networkidle" });
  await page.evaluate(() => document.documentElement.removeAttribute("data-intro"));
}

const atRest = (page: Page) =>
  expect.poll(() => page.evaluate(() => !document.querySelector("[style*=clip-path]") && !document.querySelector<HTMLElement>("[data-home]")?.style.transform), { timeout: 20_000 }).toBe(true);

test("o cartão inteiro é clicável", async ({ page }) => {
  await openHome(page);
  const missed = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>(".card")].flatMap((card) => {
      const box = card.getBoundingClientRect();
      const link = card.querySelector(".card-link");
      const holes: string[] = [];
      for (let x = 20; x < box.width - 20; x += 12)
        for (let y = 20; y < box.height - 20; y += 12) {
          const hit = document.elementFromPoint(box.left + x, box.top + y);
          if (hit !== link && !link?.contains(hit) && !hit?.closest("[role=tablist], button")) holes.push(`${link?.textContent} ${x},${y}: ${hit?.outerHTML.slice(0, 60)}`);
        }
      return holes;
    }),
  );
  expect(missed).toEqual([]);
});

test("Esc fecha, o foco volta para o cartão e a home fica como estava", async ({ page }) => {
  // Sem placa de vídeo, montar a sala 3D segura o navegador por alguns segundos.
  test.slow();
  await openHome(page);
  for (const [name, url] of [["Experiência", "/experiencia"], ["Tecnologias", "/tecnologias"], ["Recibo Livre", "/recibo-livre"], ["Treino de mira", "/mira"]]) {
    await page.getByRole("link", { name, exact: true }).click();
    await expect(page).toHaveURL(url);
    await atRest(page);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
    await page.keyboard.press("Escape");
    await expect(page).toHaveURL("/");
    await atRest(page);
    await expect(page.locator("[data-panel]")).toHaveCount(0);
    await expect(page.getByRole("link", { name, exact: true })).toBeFocused();
    await expect(page.locator(".card").first()).toBeVisible();
  }
});

test("dá para desistir no meio, quantas vezes quiser, sem salto", async ({ page }) => {
  await openHome(page);
  // A cada quadro, a largura visível da tela que cresce ou encolhe.
  await page.evaluate(() => {
    const widths: number[] = [];
    Object.assign(window, { widths });
    const look = () => {
      const moving = [...document.querySelectorAll<HTMLElement>("[style*=clip-path]")].filter((node) => node.querySelector(".panel-body"));
      if (moving.length > 1) widths.push(NaN);
      const [node] = moving;
      if (node) {
        const scale = new DOMMatrix(node.style.transform).a;
        const cut = parseFloat(node.style.clipPath.split(" ")[1]) || 0;
        widths.push((node.offsetWidth - cut) * scale);
      }
      requestAnimationFrame(look);
    };
    look();
  });
  const box = (await page.locator("[data-morph=react-menu]").boundingBox())!;
  const pages = await page.evaluate(() => history.length);
  const moving = (way: 1 | -1) =>
    page.waitForFunction((sign) => {
      const [before, now] = (window as unknown as { widths: number[] }).widths.slice(-2);
      return Math.sign(now - before) === sign;
    }, way);
  for (let round = 0; round < 4; round++) {
    await page.mouse.click(box.x + 200, box.y + 300);
    await moving(1);
    await page.keyboard.press("Escape");
    await moving(-1);
  }
  await expect(page).toHaveURL("/");
  await atRest(page);
  const widths = await page.evaluate(() => (window as unknown as { widths: number[] }).widths);
  const turns = widths.slice(2).filter((width, at) => Math.sign(width - widths[at + 1]) !== Math.sign(widths[at + 1] - widths[at])).length;
  const jump = Math.max(...widths.slice(1).map((width, at) => Math.abs(width - widths[at])));
  expect(widths).not.toContain(NaN);
  // Quatro idas e quatro voltas: cada clique e cada Esc vale na hora, sem esperar a tela fechar.
  expect(turns).toBeGreaterThan(5);
  // Só a primeira ida e a última volta trocam de endereço.
  expect(await page.evaluate(() => history.length)).toBe(pages + 2);
  expect(jump).toBeLessThan(260);
  await expect(page.locator("[data-panel]")).toHaveCount(0);
  await expect(page.locator("[data-morph=react-menu]")).toBeVisible();
});

test("clicar de novo no mesmo link enquanto fecha reabre a tela, venha o clique de onde vier", async ({ page }) => {
  test.slow();
  await openHome(page);
  // Links que não são o cartão: a foto, o menu e o nome do projeto na frase.
  for (const [link, url] of [["h1 a[href='/sobre']", "/sobre"], ["nav a[href='/sobre']", "/sobre"], ["h1 a[href='/react-menu']", "/react-menu"]]) {
    const target = page.locator(`[data-home] ${link}`);
    // Desistindo no começo, no meio e quando a tela já sumiu mas o endereço ainda é o dela.
    for (const wait of [60, 250, "sumiu"] as const) {
      await target.click();
      await expect(page).toHaveURL(url);
      await atRest(page);
      await page.keyboard.press("Escape");
      if (wait === "sumiu") {
        // O instante entre a tela sumir e o endereço trocar é curto demais para clicar de fora da página.
        await target.evaluate((node: HTMLElement) => new Promise<void>((done) => {
          const panel = document.querySelector<HTMLElement>("[data-panel]")!;
          new MutationObserver((_, watch) => {
            if (panel.style.visibility !== "hidden") return;
            watch.disconnect();
            node.click();
            done();
          }).observe(panel, { attributeFilter: ["style"] });
        }));
      } else {
        await page.waitForTimeout(wait);
        // A home ainda está se mexendo: o clique vai para onde o link está agora.
        await target.dispatchEvent("click");
      }
      await expect(page.locator("[data-panel]:not([data-closing])")).toBeVisible();
      await expect(page).toHaveURL(url);
      await atRest(page);
      await expect(page).toHaveURL(url);
      await page.keyboard.press("Escape");
      await expect(page).toHaveURL("/");
      await expect(page.locator("[data-panel]")).toHaveCount(0);
      await atRest(page);
    }
  }
});

test("voltar do navegador também encolhe, e entrar direto não carrega a home no HTML", async ({ page, request }) => {
  expect(await (await request.get("/tecnologias")).text()).not.toContain("data-home");
  await openHome(page);
  await page.getByRole("link", { name: "Tecnologias", exact: true }).click();
  await expect(page).toHaveURL("/tecnologias");
  await atRest(page);
  await page.goBack();
  await expect(page.locator("body > [aria-hidden] [style*=clip-path]").first()).toBeAttached();
  await atRest(page);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Oi, eu sou");

  await page.goto("/tecnologias");
  await expect(page.locator("[data-home]")).toBeAttached();
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL("/");
  await atRest(page);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Oi, eu sou");
});

test("o contorno de foco só aparece para quem usa o teclado", async ({ page }) => {
  await openHome(page);
  const link = page.getByRole("link", { name: "Experiência", exact: true });
  const outline = (selector: string) => page.locator(selector).first().evaluate((node) => getComputedStyle(node).outlineStyle);

  await link.click();
  await atRest(page);
  await expect(page.locator("#conteudo")).toBeFocused();
  await page.keyboard.press("ArrowDown");
  expect(await outline("#conteudo")).toBe("none");
  await page.keyboard.press("Escape");
  await expect(link).toBeFocused();
  expect(await outline("[data-morph=experience]")).toBe("none");

  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  await expect(link).toBeFocused();
  expect(await outline("[data-morph=experience]")).toBe("solid");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/experiencia");
  await atRest(page);
  expect(await outline("#conteudo")).toBe("none");
  await page.keyboard.press("Escape");
  await expect(link).toBeFocused();
  expect(await outline("[data-morph=experience]")).toBe("solid");
});

test("escrevendo, o primeiro Esc só sai do campo", async ({ page }) => {
  await page.goto("/contato");
  await page.getByLabel("Mensagem").fill("oi");
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL("/contato");
  await expect(page.getByLabel("Mensagem")).toHaveValue("oi");
});

test.describe("no celular", () => {
  test.use({ viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true });

  test("os cartões menores ficam em 2 por 2", async ({ page }) => {
    await openHome(page);
    const boxes = await Promise.all(["experience", "recibo", "robots", "aim"].map(async (name) => (await page.locator(`[data-morph=${name}]`).boundingBox())!));
    expect(boxes[0].y).toBe(boxes[1].y);
    expect(boxes[2].y).toBe(boxes[3].y);
    expect(boxes[2].y).toBeGreaterThan(boxes[0].y);
  });

  test("rolar enquanto fecha não tira a tela do rumo, e nada passa da borda", async ({ page }) => {
    await openHome(page);
    const card = page.locator("[data-home] [data-morph=experience]");
    const before = (await card.boundingBox())!;
    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    await page.evaluate(() => {
      const seen = { top: 0, left: 0, widest: 0, tallest: 0 };
      Object.assign(window, { seen });
      const look = () => {
        for (const node of document.querySelectorAll<HTMLElement>("[style*=clip-path]")) {
          const box = node.getBoundingClientRect();
          seen.widest = Math.max(seen.widest, box.right);
          if (node.querySelector(".panel-body")) Object.assign(seen, { top: box.top + scrollY, left: box.left });
        }
        seen.tallest = Math.max(seen.tallest, document.documentElement.scrollHeight);
        requestAnimationFrame(look);
      };
      look();
    });
    await card.getByRole("link").tap();
    await expect(page).toHaveURL("/experiencia");
    await atRest(page);
    await page.locator("[data-panel] header a").tap();
    await page.evaluate(() => scrollBy({ top: 240, behavior: "instant" }));
    await expect(page).toHaveURL("/");
    await atRest(page);
    expect(await page.evaluate(() => scrollY)).toBeGreaterThan(100);
    const seen = await page.evaluate(() => (window as unknown as { seen: Record<string, number> }).seen);
    expect(Math.abs(seen.top - before.y)).toBeLessThan(6);
    expect(Math.abs(seen.left - before.x)).toBeLessThan(6);
    expect(seen.widest).toBeLessThanOrEqual(390);
    expect(seen.tallest).toBe(height);
  });
});
