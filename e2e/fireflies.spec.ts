import type { Browser, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { device, TOGETHER, type Device } from "./pair";

test.use({ locale: "pt-BR" });

const PATH = "/lab/vaga-lumes";
const stage = (page: Page) => page.locator(".lab-stage");
const vitals = (page: Page) => page.getByRole("complementary", { name: "Diagnóstico da conexão" });
const partsOf = async (page: Page) => ((await stage(page).getAttribute("data-parts")) ?? "").split(" ");
/** O painel de diagnóstico cobre metade da tela pequena: o clique vai direto no botão. */
const tap = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).dispatchEvent("click");
async function phone(browser: Browser, direct = true, side = 560) {
  const made = await device(browser, { viewport: { width: side, height: side } }, { direct });
  // Olhar a página por código conta como clique, e a música começaria sozinha.
  await made.page.addInitScript(() => Object.defineProperty(Navigator.prototype, "userActivation", { configurable: true, get: () => ({ hasBeenActive: false, isActive: false }) }));
  return made;
}

/** Uma roda de verdade: o primeiro convida, e os outros entram com o mesmo código, um depois do outro. */
async function gather(ring: Device[]) {
  await Promise.all(ring.map(({ page }) => page.goto(`${TOGETHER}${PATH}?diagnostico=1`)));
  const [host, ...others] = ring.map(({ page }) => page);
  await tap(host, "Chamar outros celulares");
  await expect(host.getByText("pode ver o endereço de internet (IP)")).toBeVisible();
  await tap(host, "Criar convite");
  await expect(host.getByRole("img", { name: "QR code do convite" })).toBeVisible();
  const code = (await host.locator("[data-code]").getAttribute("data-code"))!;
  for (const page of others) {
    await tap(page, "Chamar outros celulares");
    await tap(page, "Tenho um código");
    await page.getByLabel("Código do outro aparelho").fill(code);
    await tap(page, "Entrar");
  }
  await whole(ring);
}
/** Todos se veem, e a hora é uma só. */
async function whole(ring: Device[]) {
  for (const { page } of ring) {
    await expect(stage(page)).toHaveAttribute("data-ring", String(ring.length));
    await expect(vitals(page)).toHaveAttribute("data-settled", "true");
    await expect(stage(page)).toHaveAttribute("data-flies", String(ring.length));
  }
}
/** Toda parte da música tem um dono, e um só. */
async function shared(ring: Device[]) {
  const all = (await Promise.all(ring.map(({ page }) => partsOf(page)))).flat();
  expect(all.sort()).toEqual(["bass", "chords", "drums", "hats", "keys", "pad"]);
}
/** A hora comum, medida contra a do sistema, que no mesmo computador é igual para todos. O sistema às vezes acerta o próprio relógio aos saltos, bem no meio da leitura: por isso ela se repete. */
async function spread(ring: Device[]) {
  const times = await Promise.all(ring.map(async ({ page }) => Number(await vitals(page).getAttribute("data-common"))));
  return Math.max(...times) - Math.min(...times);
}
const inStep = (ring: Device[]) => Promise.all(ring.map(({ page }) => expect(stage(page)).toHaveAttribute("data-order", "junto", { timeout: 30_000 })));
const close = async (ring: Device[]) => {
  for (const { noise, context } of ring) {
    expect(noise).toEqual([]);
    await context.close();
  }
};

for (const direct of [true, false])
  test(`três aparelhos tocam a mesma música, ${direct ? "ligados direto" : "pelo servidor"}, com entrada e saída no meio`, async ({ browser }) => {
    test.slow();
    const ring = await Promise.all([1, 2].map(() => phone(browser, direct)));
    await gather(ring);
    await shared(ring);
    for (const { page } of ring) await expect(vitals(page)).toHaveAttribute("data-paths", direct ? "direct" : "relay", { timeout: 20_000 });
    for (const { page } of ring) await tap(page, "Acender");
    await inStep(ring);
    await expect.poll(() => spread(ring)).toBeLessThan(25);

    // Chega mais um, com o convite que continua valendo.
    const late = await phone(browser, direct);
    await tap(ring[1].page, "Chamar mais");
    const code = (await ring[1].page.locator("[data-code]").getAttribute("data-code"))!;
    await late.page.goto(`${TOGETHER}${PATH}?diagnostico=1`);
    await tap(late.page, "Chamar outros celulares");
    await tap(late.page, "Tenho um código");
    await late.page.getByLabel("Código do outro aparelho").fill(code);
    await tap(late.page, "Entrar");
    const three = [...ring, late];
    await whole(three);
    await shared(three);
    // Ele vem de fora do tempo, e todos veem isso antes de ele se acertar.
    await inStep(three);
    await expect.poll(() => spread(three)).toBeLessThan(25);

    // O susto chega a todos.
    await tap(late.page, "Acender");
    await tap(late.page, "Espantar todos");
    await Promise.all(three.map(({ page }) => expect(stage(page)).not.toHaveAttribute("data-order", "junto")));
    // Passar as partes adiante vale para a roda inteira.
    const before = await partsOf(ring[0].page);
    await tap(late.page, "Trocar de parte");
    await expect.poll(async () => (await partsOf(ring[0].page)).join()).not.toBe(before.join());
    await shared(three);

    // Quem convidou sai: a roda continua, e a música também.
    await tap(ring[0].page, "Sair");
    await expect(stage(ring[0].page)).toHaveAttribute("data-flies", "6");
    await whole([ring[1], late]);
    await shared([ring[1], late]);
    await expect.poll(() => spread([ring[1], late])).toBeLessThan(25);
    await close(three);
  });

test("seis aparelhos em uma roda: rede ruim em um e queda em outro não desfazem nada", async ({ browser }) => {
  test.slow();
  const ring = await Promise.all([1, 2, 3, 4, 5, 6].map(() => phone(browser, true, 420)));
  await gather(ring);
  await shared(ring);
  await expect(ring[0].page.getByRole("button", { name: "Chamar mais" })).toHaveCount(0);
  // Rede ruim em um deles, e outro cai de vez por um instante.
  await vitals(ring[4].page).getByRole("button", { name: "Conexão" }).dispatchEvent("click");
  await vitals(ring[4].page).getByRole("button", { name: "Ruim" }).dispatchEvent("click");
  await ring[2].page.evaluate(() => window.__cut(2500));
  await ring[1].page.getByRole("button", { name: "Acender" }).dispatchEvent("click");
  await ring[1].page.getByRole("button", { name: "Trocar de parte" }).dispatchEvent("click");
  await expect.poll(async () => new Set((await Promise.all(ring.map(({ page }) => partsOf(page)))).flat()).size).toBe(6);
  await whole(ring);
  await inStep(ring);
  await expect.poll(() => spread(ring)).toBeLessThan(40);
  await close(ring);
});

test("sozinho: cinco de mentira fazem companhia, e o susto desfaz a música até eles se acharem", async ({ page }) => {
  await page.goto(PATH);
  await expect(stage(page)).toHaveAttribute("data-flies", "6");
  await tap(page, "Acender");
  await expect(stage(page)).toHaveAttribute("data-running", "true");
  await expect(stage(page)).toHaveAttribute("data-order", "solto");
  await expect(stage(page)).toHaveAttribute("data-order", "junto", { timeout: 30_000 });
  await tap(page, "Espantar todos");
  await expect(stage(page)).not.toHaveAttribute("data-order", "junto");
  const before = await partsOf(page);
  await tap(page, "Trocar de parte");
  expect(await partsOf(page)).not.toEqual(before);
  await page.keyboard.press("Space");
  const saved = page.waitForEvent("download");
  await tap(page, "Guardar a foto");
  expect((await saved).suggestedFilename()).toBe("vaga-lumes.png");
});
