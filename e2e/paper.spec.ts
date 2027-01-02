import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

test.use({ locale: "pt-BR", actionTimeout: process.env.CI ? 40_000 : 8000 });
const PATH = "/lab/papel-vivo";
const LONG = { timeout: process.env.CI ? 60_000 : 25_000 };
test.describe.configure({ timeout: process.env.CI ? 120_000 : 60_000 });
const stage = (page: Page) => page.locator(".lab-stage");
const count = (page: Page, many: number) => expect(stage(page)).toHaveAttribute("data-beasts", String(many), LONG);

/** Uma câmera apontada para uma mesa de madeira. `sheet` é o que há nela, e dá para trocar no meio. */
const camera = (page: Page, sheet: "cat" | "blank" | "none" | "dark") =>
  page.addInitScript((first) => {
    Object.assign(window, { __sheet: first });
    navigator.mediaDevices.getUserMedia = async () => {
      const canvas = Object.assign(document.createElement("canvas"), { width: 1280, height: 720 });
      const c = canvas.getContext("2d")!;
      const draw = () => {
        const what = (window as unknown as { __sheet: string }).__sheet;
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.fillStyle = "#6b4226";
        c.fillRect(0, 0, 1280, 720);
        for (let y = 0; y < 720; y += 26) {
          c.fillStyle = y % 52 ? "#714729" : "#5f3a20";
          c.fillRect(0, y, 1280, 5);
        }
        if (what === "cat" || what === "blank") {
          // A mão de quem segura nunca fica bem parada.
          c.setTransform(1, 0.05, -0.08, 0.96, 380 + Math.sin(performance.now() / 260) * 1.5, 70);
          c.fillStyle = "#e9e4d8";
          c.fillRect(0, 0, 560, 560);
        }
        if (what === "cat") {
          c.strokeStyle = "#1b1b22";
          c.lineWidth = 9;
          c.lineJoin = c.lineCap = "round";
          c.stroke(new Path2D("M130 250Q90 150 120 130M130 250Q250 220 360 245L365 160 395 190H440L470 155 478 235Q470 300 425 305V430H385V330H330V430H290V330H215V430H175V330H145V430H108L115 300Z"));
          c.fillStyle = "#1b1b22";
          c.fillRect(400, 225, 9, 9);
          c.fillRect(438, 225, 9, 9);
        }
        if (what === "dark") {
          c.fillStyle = "#050505";
          c.fillRect(0, 0, 1280, 720);
        }
      };
      setInterval(draw, 50);
      draw();
      return canvas.captureStream(20);
    };
  }, sheet);
/** O exemplo já saiu da folha, e o mundo espera pela pessoa. */
const ready = async (page: Page) => {
  await expect(stage(page)).not.toHaveAttribute("data-beasts", "0", LONG);
  await expect(stage(page)).toHaveAttribute("data-mode", "world", LONG);
  await expect(page.getByRole("button", { name: "Desenhar aqui" })).toBeEnabled(LONG);
};
const aim = async (page: Page) => {
  const card = page.getByRole("button", { name: "Ligar a câmera" });
  if (!(await card.isVisible())) await page.getByRole("button", { name: "Usar a câmera" }).click();
  await card.click();
};
/** Um bicho de quatro pernas, feito com o mouse. */
async function doodle(page: Page) {
  const box = (await stage(page).boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height * 0.42];
  const path = [[-90, -20], [60, -24], [70, -70], [110, -60], [112, -10], [90, 10], [90, 80], [66, 80], [62, 16], [-40, 18], [-44, 80], [-70, 80], [-74, 14], [-90, -20]];
  await page.mouse.move(x + path[0][0], y + path[0][1]);
  await page.mouse.down();
  for (const [dx, dy] of path) await page.mouse.move(x + dx, y + dy, { steps: 4 });
  await page.mouse.up();
}

test("um bicho de exemplo sai da folha sozinho, responde ao toque e não fica guardado", async ({ page }) => {
  await page.goto(PATH);
  await expect(stage(page)).toHaveAttribute("data-mode", "sample", LONG);
  await count(page, 1);
  await ready(page);
  await expect(stage(page)).toHaveAttribute("data-mode", "world");
  await page.getByRole("button", { name: "1 bicho" }).click();
  await page.getByRole("button", { name: /^Bicho 1:/ }).click();
  const hop = page.getByRole("group", { name: "Como o bicho 1 se move" }).getByRole("button", { name: "Pula" });
  await hop.click();
  await expect(hop).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(stage(page)).toHaveAttribute("data-mode", "sample", LONG);
});

test("desenhado na tela, ele ganha vida, fica guardado no aparelho e some quando a pessoa apaga", async ({ page }) => {
  await page.goto(PATH);
  await ready(page);
  await page.getByRole("button", { name: "Desenhar aqui" }).click();
  const wake = page.getByRole("button", { name: "Dar vida" });
  await expect(wake).toBeDisabled();
  await page.waitForTimeout(900);
  await doodle(page);
  await wake.click();
  await count(page, 2);
  await ready(page);
  await page.reload();
  // Só o da pessoa volta: o exemplo era de mentira.
  await count(page, 1);
  await expect(stage(page)).toHaveAttribute("data-mode", "world");
  await page.getByRole("button", { name: "1 bicho" }).click();
  await expect(page.getByRole("group", { name: "Como o bicho 1 se move" }).getByRole("button", { name: "Anda" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Apagar todos" }).click();
  await count(page, 1);
  await page.getByRole("button", { name: "Apagar mesmo" }).click();
  await count(page, 0);
  // Sem nada guardado, a página volta a mostrar o exemplo. Ele dura dois segundos: olhar de vez em quando poderia perdê-lo.
  await page.addInitScript(() => {
    const look = () => void (document.querySelector(".lab-stage")?.getAttribute("data-mode") === "sample" ? Object.assign(window, { __sampled: true }) : requestAnimationFrame(look));
    look();
  });
  await page.reload();
  await page.waitForFunction(() => "__sampled" in window, null, LONG);
});

test("com a câmera: orienta sem folha, no escuro e em branco, e solta o desenho quando ele aparece", async ({ page }) => {
  const sent: string[] = [];
  page.on("request", (request) => request.method() !== "GET" && sent.push(request.url()));
  await camera(page, "none");
  await page.goto(PATH);
  await ready(page);
  await aim(page);
  await expect(page.getByText("Mostre a folha inteira.", { exact: false })).toBeVisible(LONG);
  await page.evaluate(() => Object.assign(window, { __sheet: "dark" }));
  await expect(page.getByText("Está escuro.", { exact: false })).toBeVisible(LONG);
  await page.evaluate(() => Object.assign(window, { __sheet: "blank" }));
  await expect(page.getByText("Achei a folha, mas não vi desenho.", { exact: false })).toBeVisible(LONG);
  await page.evaluate(() => Object.assign(window, { __sheet: "cat" }));
  await count(page, 2);
  await expect(stage(page)).toHaveAttribute("data-mode", "world", LONG);
  await ready(page);
  // A câmera desliga sozinha, e nenhuma imagem saiu daqui.
  await expect(page.getByRole("button", { name: "Usar a câmera" })).toBeVisible();
  expect(sent).toEqual([]);
});

test("sem câmera, dá para desenhar, e uma foto enviada vira bicho", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      throw new DOMException("não", "NotAllowedError");
    };
  });
  await page.goto(PATH);
  await ready(page);
  await aim(page);
  await expect(page.getByText("Dá para desenhar na tela ou enviar uma foto do papel.")).toBeVisible();
  await page.getByRole("button", { name: "Seguir assim" }).click();
  await page.locator('input[type="file"]').setInputFiles({ name: "nada.png", mimeType: "image/png", buffer: Buffer.from("isto não é uma imagem") });
  await expect(page.getByText("Não consegui abrir esse arquivo.", { exact: false })).toBeVisible();
  const photo = await page.evaluate(async () => {
    const canvas = Object.assign(document.createElement("canvas"), { width: 900, height: 700 });
    const c = canvas.getContext("2d")!;
    c.fillStyle = "#f4f1e8";
    c.fillRect(0, 0, 900, 700);
    Object.assign(c, { strokeStyle: "#2346c0", lineWidth: 10 });
    c.stroke(new Path2D("M640 350Q520 220 350 260 270 290 230 340L130 250V460L230 370Q300 470 440 460 570 440 640 350Z"));
    c.strokeRect(560, 320, 6, 6);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  await page.locator('input[type="file"]').setInputFiles({ name: "peixe.png", mimeType: "image/png", buffer: Buffer.from(photo, "base64") });
  await count(page, 2);
  await ready(page);
  await page.getByRole("button", { name: "2 bichos" }).click();
  await expect(page.getByRole("group", { name: "Como o bicho 2 se move" }).getByRole("button", { name: "Nada" })).toHaveAttribute("aria-pressed", "true");
});

test("quem sai no instante em que a folha nasce não deixa um desenho sem tamanho para trás", async ({ page }) => {
  // O próprio `page` falha com qualquer aviso da placa de vídeo.
  await page.addInitScript(() => document.addEventListener("DOMContentLoaded", () => document.head.insertAdjacentHTML("beforeend", "<style>.lab-stage, .lab-dock { display: none !important }</style>")));
  await page.goto("/lab/papel-vivo");
  await expect(page.locator(".lab-stage canvas").first()).toBeAttached();
  await page.waitForTimeout(1500);
});
