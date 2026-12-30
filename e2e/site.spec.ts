import { expect, MISSING, test } from "./fixtures";

// O movimento tem os próprios testes, em `morph.spec.ts`.
test.use({ locale: "pt-BR", contextOptions: { reducedMotion: "reduce" } });

test("a home cabe em uma tela", async ({ page }) => {
  await page.goto("/");
  expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0);
});

test("as telas do react-menu trocam pelo teclado", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("tab", { name: "Pipo" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tabpanel", { name: "Cardápio" })).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "Balcão" })).toBeFocused();
  await expect(page.getByRole("tabpanel", { name: "Balcão" })).toBeVisible();
  await expect(page.getByRole("tabpanel", { name: "Cardápio" })).toBeHidden();
  await page.keyboard.press("End");
  await expect(page.getByRole("tab", { name: "Cozinha" })).toBeFocused();
});

test("o pedido montado no cartão do react-menu segue pelas outras abas", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("tab", { name: "Cardápio" }).click();
  await page.getByRole("button", { name: "Mais um pastel de queijo" }).click();
  await expect(page).toHaveURL("/");
  await page.getByRole("tab", { name: "Balcão" }).click();
  const counter = page.getByRole("tabpanel", { name: "Balcão" });
  await expect(counter.getByText("R$ 60,00").first()).toBeVisible();
  await expect(counter.getByText("Aprovado")).toBeVisible();
  await page.getByRole("tab", { name: "Pedidos" }).click();
  await expect(page.getByRole("tabpanel", { name: "Pedidos" }).getByText("2× Queijo").first()).toBeVisible();
  // Fora dos botões, o cartão continua abrindo a página.
  await page.getByRole("tab", { name: "Cardápio" }).click();
  await page.getByRole("tabpanel", { name: "Cardápio" }).click({ position: { x: 12, y: 40 }, force: true });
  await expect(page).toHaveURL("/react-menu");
});

test("cada cartão abre a própria página e o X volta", async ({ page }) => {
  await page.goto("/");
  for (const [link, url, title] of [
    ["react-menu", "/react-menu", "Siga um pedido no react-menu"],
    ["Recibo Livre", "/recibo-livre", "Recibo Livre"],
    ["Robôs", "/robos", "Robôs que fazem a parte chata"],
    ["Experiência", "/experiencia", "Experiência"],
    ["Tecnologias", "/tecnologias", "Tecnologias"],
    ["Treino de mira", "/mira", "Treino de mira"],
    ["Falar comigo", "/contato", "Vamos conversar"],
  ]) {
    await page.getByRole("link", { name: link, exact: true }).click();
    await expect(page).toHaveURL(url);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
    await expect(page.getByRole("main")).toBeFocused();
    await page.getByRole("link", { name: "Fechar e voltar para o início" }).click();
    await expect(page).toHaveURL("/");
  }
});

test("a foto abre o Sobre", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("heading", { level: 1 }).getByRole("link", { name: "Sobre mim" }).click();
  await expect(page).toHaveURL("/sobre");
});

test("idioma e tema", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  await page.getByRole("button", { name: "Usar tema escuro" }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.getByRole("link", { name: "English" }).click();
  await expect(page).toHaveURL("/en");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Hi, I'm Natã Santos.");
  await expect(page.locator("html")).toHaveClass(/dark/);
});

test("a troca de tema muda todas as cores no mesmo instante", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
  await page.goto("/react-menu");
  await page.getByRole("button", { name: "Fazer o pedido" }).waitFor();
  // Transições de cor em andamento logo depois de a classe mudar, na página toda.
  await page.evaluate(() => {
    const seen: string[] = [];
    Object.assign(window, { seen });
    new MutationObserver(() => {
      const look = (left: number) => {
        for (const animation of document.getAnimations()) if (animation instanceof CSSTransition && /color|fill|stroke|shadow/.test(animation.transitionProperty)) seen.push(animation.transitionProperty);
        if (left) requestAnimationFrame(() => look(left - 1));
      };
      look(10);
    }).observe(document.documentElement, { attributeFilter: ["class"] });
  });
  // Antes de a página acordar, o atalho não é ouvido.
  await expect(async () => {
    await page.keyboard.press("Control+k");
    await expect(page.getByRole("textbox", { name: "Comando" })).toBeFocused({ timeout: 1000 });
  }).toPass();
  await page.keyboard.type("tema");
  await page.keyboard.press("Enter");
  // A troca espera o navegador desenhar, e uma máquina cheia demora.
  await expect(page.locator("html")).toHaveClass(/dark/, { timeout: 15_000 });
  await page.waitForTimeout(600);
  expect(await page.evaluate(() => (window as unknown as { seen: string[] }).seen)).toEqual([]);
});

test("o botão pausa as animações e a escolha fica", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  const running = () => page.evaluate(() => document.getAnimations().filter((animation) => animation.playState === "running" && (animation as CSSAnimation).animationName !== undefined).length);
  await expect.poll(running).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Pausar animações" }).click();
  await expect.poll(running).toBe(0);
  await page.reload();
  await expect(page.getByRole("button", { name: "Ligar animações" })).toBeVisible();
  await expect.poll(running).toBe(0);
});

test("com movimento reduzido nada anima", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Pausar animações" })).toBeHidden();
  await expect.poll(() => page.evaluate(() => document.getAnimations().length), { timeout: 1000 }).toBe(0);
});

test("o mapa do GitHub mostra o dia em um balão que segue o cursor", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const map = (await page.getByRole("img", { name: /^Mapa/ }).boundingBox())!;
  const date = page.getByText(/^\d+ de \p{L}+ de 20\d\d$/u);
  // Antes de a página acordar, o cursor não é ouvido.
  await expect(async () => {
    await page.mouse.move(10, 10);
    await page.mouse.move(map.x + map.width - 6, map.y + 6);
    await expect(date).toBeVisible({ timeout: 500 });
  }).toPass();
  const first = await date.textContent();
  await page.mouse.move(map.x + map.width - 6 - 14, map.y + 6);
  await expect(date).not.toHaveText(first!);
  await expect(page.getByText(/^(nenhuma|\d+) contribuiç\S+$/)).toBeVisible();
  await page.mouse.move(10, 10);
  await expect(date).toHaveCount(0);
});

test("a tela aberta rola por dentro e o X continua à vista", async ({ page }) => {
  await page.goto("/react-menu");
  // O foco entra na tela quando a página acorda: é ele que faz as teclas rolarem.
  await expect(page.locator("#conteudo")).toBeFocused();
  await page.keyboard.press("End");
  await expect(page.getByRole("heading", { name: "Do que é feito" })).toBeInViewport();
  await expect(page.getByRole("link", { name: "Fechar e voltar para o início" })).toBeInViewport();
});

test("console: tecla, ajuda, histórico, skin e navegação", async ({ page }) => {
  await page.goto("/");
  const box = page.getByRole("dialog", { name: "Console" });
  const input = box.getByLabel("Comando");
  const run = async (command: string) => {
    await input.fill(command);
    await input.press("Enter");
  };
  await page.keyboard.press("Backquote");
  await expect(input).toBeFocused();
  await expect(input).toHaveValue("");
  await run("ajuda");
  await expect(box.getByText("o sistema do carrinho dos meus pais")).toBeVisible();
  await run("sv_cheats 1");
  await expect(box.getByText("Boa tentativa.")).toBeVisible();
  await input.press("ArrowUp");
  await expect(input).toHaveValue("sv_cheats 1");
  await run("give skin_terminal");
  await expect(box.getByText("Skin Terminal liberada")).toBeVisible();
  await run("tecla");
  await page.keyboard.press("Escape");
  await expect(box).toBeHidden();
  await page.keyboard.press("Backquote");
  await expect(box).toBeHidden();
  await page.keyboard.press("Control+k");
  await expect(box).toBeVisible();
  await run("mira");
  await expect(page).toHaveURL("/mira");
  await expect(box).toBeHidden();
  await page.getByRole("tab", { name: "Arsenal" }).click();
  await expect(page.getByRole("button", { name: "Terminal, Secreta, nova", exact: true })).toBeVisible();
});

test("a tecla do console não atrapalha quem está escrevendo", async ({ page }) => {
  await page.goto("/contato");
  const message = page.getByLabel("Mensagem");
  await message.press("Backquote");
  await expect(page.getByRole("dialog", { name: "Console" })).toBeHidden();
  await expect(message).toHaveValue("`");
});

test("o formulário explica o que falta e leva ao primeiro erro", async ({ page }) => {
  await page.goto("/contato");
  await page.getByRole("button", { name: "Enviar mensagem" }).click();
  await expect(page.getByLabel("Nome", { exact: true })).toBeFocused();
  await expect(page.getByText("O nome precisa ter pelo menos 2 caracteres.")).toBeVisible();
});

test("react-menu: a chave de idempotência evita o pedido em dobro", async ({ page }) => {
  await page.goto("/react-menu");
  const demo = page.locator("#rede");
  await demo.getByRole("button", { name: "Enviar pedido" }).click();
  await demo.getByRole("button", { name: "Enviar de novo" }).click();
  await expect(demo.getByText("a cozinha recebeu 2")).toBeVisible();
  await demo.getByLabel("Usar chave de idempotência").check();
  await demo.getByRole("button", { name: "Enviar pedido" }).click();
  await demo.getByRole("button", { name: "Enviar de novo" }).click();
  await expect(demo.getByText("é um pedido só")).toBeVisible();
});

test("a festa do console só existe na época", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.clock.setFixedTime(new Date(2026, 11, 31, 12));
  await page.goto("/");
  await page.keyboard.press("Control+k");
  const input = page.getByLabel("Comando");
  await expect(page.getByText("Só até 6 de janeiro: digite feliz ano novo.")).toBeVisible();
  await input.fill("feliz ano novo");
  await input.press("Enter");
  await expect(page.getByText("Tem uma caixa de fogos")).toBeVisible();
  // Os fogos não ficam no caminho: o console continua aceitando comando.
  await expect(page.locator("canvas:popover-open")).toHaveCount(1);
  await input.fill("ajuda");
  await input.press("Enter");
  await expect(page.getByText("treino de mira", { exact: false }).last()).toBeVisible();

  await page.clock.setFixedTime(new Date(2026, 5, 10, 12));
  await page.reload();
  // A tecla só vale depois que a página acorda.
  await expect(async () => {
    await page.keyboard.press("Control+k");
    await expect(page.getByLabel("Comando")).toBeVisible({ timeout: 1000 });
  }).toPass();
  await expect(page.getByText("Só até")).toHaveCount(0);
  await page.getByLabel("Comando").fill("feliz natal");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Volte em dezembro.")).toBeVisible();
  await expect(page.locator("canvas[popover]")).toHaveCount(0);
});

test("o 404 é um alvo, e continua sendo um 404", async ({ page }) => {
  const answer = await page.goto(MISSING);
  expect(answer?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Página não encontrada" })).toBeVisible();
  for (const number of [1, 2, 3]) await page.getByRole("button", { name: new RegExp(`${number} de 3`) }).click();
  await expect(page.getByText(/404 derrubado em \d+ ms/)).toBeVisible();
});

test("o console cabe acima do teclado do celular", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  // O navegador de teste não tem teclado na tela: a parte visível da página é simulada.
  await page.addInitScript(() => {
    const view = Object.assign(new EventTarget(), { scale: 1, height: innerHeight, offsetTop: 0 });
    Object.defineProperty(window, "visualViewport", { value: view });
  });
  await page.goto("/");
  const dialog = page.locator("dialog.console");
  await expect(async () => {
    await page.keyboard.press("Backquote");
    await expect(dialog).toBeVisible({ timeout: 500 });
  }).toPass();
  const show = (height: number, offsetTop: number) =>
    page.evaluate(([height, offsetTop]) => {
      Object.assign(window.visualViewport!, { height, offsetTop });
      window.visualViewport!.dispatchEvent(new Event("resize"));
    }, [height, offsetTop]);
  const input = dialog.getByRole("textbox");
  for (const [height, top] of [[430, 0], [430, 180], [260, 90]]) {
    await show(height, top);
    await expect.poll(async () => (await dialog.boundingBox())!.y).toBeCloseTo(top, 0);
    const box = (await dialog.boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(top + height + 1);
    await expect(dialog.getByRole("heading")).toBeInViewport();
    const field = (await input.boundingBox())!;
    expect(field.y + field.height).toBeLessThanOrEqual(top + height);
  }
  // Uma resposta longa aparece desde o começo, e não só o final.
  await input.fill("ajuda");
  await input.press("Enter");
  const typed = dialog.getByText("> ajuda");
  await expect(typed).toBeInViewport();
  // Com menos de 16 px, o iPhone daria zoom na página.
  expect(await input.evaluate((field) => parseFloat(getComputedStyle(field).fontSize))).toBeGreaterThanOrEqual(16);
});

test("passar o mouse no nome mostra o rosto, em qualquer momento do giro das palavras", async ({ page }) => {
  await page.goto("/");
  // O fogo termina com o avatar apagado, e o rosto, que está por baixo, aparece.
  const avatar = page.locator('h1 img[src*="avatar"]');
  await expect(avatar).toHaveCSS("opacity", "1");
  const name = page.locator("h1 > span").first();
  const { x, y, width, height } = (await name.boundingBox())!;
  // Doze olhadas, uma a cada 400 ms: pega as palavras paradas e no meio do caminho.
  for (let look = 0; look < 12; look++) {
    await page.mouse.move(x + width - 40 - (look % 2), y + height / 2);
    expect(await name.evaluate((node) => node.matches(":hover"))).toBe(true);
    await page.waitForTimeout(400);
  }
  await expect(avatar).toHaveCSS("opacity", "0");
  await page.mouse.move(0, 0);
  await expect(avatar).toHaveCSS("opacity", "1");
});

test("fechar a página Sobre com Esc devolve o avatar pelo fogo, uma vez só", async ({ page }) => {
  await page.goto("/");
  const avatar = page.locator('h1 img[src*="avatar"]');
  await page.locator("h1 a[href='/sobre']").click();
  await expect(page.getByRole("img", { name: /^Natã, de cabelo/ })).toBeVisible();
  await expect(page.locator("[data-panel]:not([data-moving])")).toBeVisible();
  // Aberta, o avatar já está com o rosto: é nele que a foto vai virar.
  await expect(avatar).toHaveCSS("opacity", "0");
  await page.mouse.move(5, 5);
  // Anota cada troca, do fechar em diante.
  await avatar.evaluate((image) => {
    const seen: string[] = [];
    new MutationObserver(() => image.style.opacity !== seen.at(-1) && seen.push(image.style.opacity)).observe(image, { attributes: true, attributeFilter: ["style"] });
    Object.assign(window, { seen });
  });
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL("/");
  await expect(avatar).toHaveCSS("opacity", "1");
  // O foco voltou para o avatar, e isso não pode acender o fogo de novo.
  await expect(page.locator("h1 a[href='/sobre']")).toBeFocused();
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => (window as unknown as { seen: string[] }).seen.filter((value) => value === "").length)).toBe(1);
  await expect(avatar).toHaveCSS("opacity", "1");
});

test("quem navega com o Tab também vê o rosto", async ({ page }) => {
  await page.goto("/");
  const link = page.locator("h1 a[href='/sobre']");
  await expect(async () => {
    await page.keyboard.press("Tab");
    await expect(link).toBeFocused({ timeout: 50 });
  }).toPass();
  await expect(page.locator('h1 img[src*="avatar"]')).toHaveCSS("opacity", "0");
  await page.keyboard.press("Tab");
  await expect(page.locator('h1 img[src*="avatar"]')).toHaveCSS("opacity", "1");
});
