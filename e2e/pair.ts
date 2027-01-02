import { expect, type Browser, type BrowserContext, type BrowserContextOptions, type Page } from "@playwright/test";

/** O site e o serviço de encontro no mesmo endereço, como na VPS. */
export const TOGETHER = "http://localhost:3211";

declare global {
  interface Window {
    /** Derruba o WebSocket e segura a volta por um tempo. */
    __cut(ms: number): void;
  }
}

/** As janelas que o teste abriu por conta própria. `fixtures.ts` fecha todas no fim dele: esquecidas, elas continuam desenhando e tiram o processador de todos os testes seguintes. */
export const opened = new Set<BrowserContext>();

/** Um aparelho: um navegador à parte, sem nada em comum com o outro. */
export async function device(browser: Browser, options: BrowserContextOptions = {}, { direct = true } = {}) {
  const context = await browser.newContext({ locale: "pt-BR", viewport: { width: 640, height: 560 }, ...options });
  opened.add(context);
  const page = await context.newPage();
  const noise: string[] = [];
  page.on("pageerror", (error) => noise.push(error.message));
  page.on("console", (message) => void (["error", "warning"].includes(message.type()) && !/GPU stall|No available adapters|WebSocket connection to/.test(message.text()) && noise.push(message.text())));
  await page.addInitScript((open) => {
    if (!open) Object.assign(window, { RTCPeerConnection: undefined });
    const Real = WebSocket;
    const lines: WebSocket[] = [];
    let until = 0;
    window.WebSocket = class extends Real {
      constructor(url: string | URL) {
        super(url);
        lines.push(this);
        if (performance.now() < until) this.close();
      }
    };
    window.__cut = (ms) => {
      until = performance.now() + ms;
      lines.forEach((line) => line.close());
    };
  }, direct);
  return { page, context, noise };
}
export type Device = Awaited<ReturnType<typeof device>>;

/** Liga os dois pelo código, como duas pessoas fariam. */
export async function pairUp(one: Page, two: Page, path: string) {
  await Promise.all([one, two].map((page) => page.goto(`${TOGETHER}${path}?diagnostico=1`)));
  await one.getByRole("button", { name: "Usar outro aparelho" }).click();
  await expect(one.getByText("pode ver o endereço de internet (IP)")).toBeVisible();
  await one.getByRole("button", { name: "Criar convite" }).click();
  await expect(one.getByRole("img", { name: "QR code do convite" })).toBeVisible();
  const code = (await one.locator("[data-code]").getAttribute("data-code"))!;
  await two.getByRole("button", { name: "Usar outro aparelho" }).click();
  await two.getByRole("button", { name: "Tenho um código" }).click();
  await two.getByLabel("Código do outro aparelho").fill(code.toLowerCase());
  await two.getByRole("button", { name: "Entrar" }).click();
  await Promise.all([one, two].map((page) => expect(page.getByRole("button", { name: "Desligar", exact: true })).toBeVisible()));
}

const panel = (page: Page) => page.getByRole("complementary", { name: "Diagnóstico da conexão" });
export const onPath = (page: Page, path: "direct" | "relay") => expect(panel(page)).toHaveAttribute("data-path", path, { timeout: 15_000 });
/** O painel não é o que se testa: o clique vai direto, sem esperar o desenho parar. */
export async function press(page: Page, name: string) {
  const open = panel(page).getByRole("button", { name: "Conexão" });
  await expect(panel(page)).toBeVisible();
  if (await open.isVisible()) await open.dispatchEvent("click");
  await panel(page).getByRole("button", { name, exact: true }).dispatchEvent("click");
}
