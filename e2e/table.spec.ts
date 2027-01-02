import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

test.use({ locale: "pt-BR", viewport: { width: 1100, height: 800 }, actionTimeout: process.env.CI ? 40_000 : 8000 });
test.describe.configure({ timeout: process.env.CI ? 120_000 : 60_000 });
const PATH = "/lab/mesa-de-som";
const LONG = { timeout: process.env.CI ? 60_000 : 20_000 };
const stage = (page: Page) => page.locator(".lab-stage");
const plays = (page: Page, what: string | RegExp) => expect(stage(page)).toHaveAttribute("data-things", what, LONG);

type Prop = { kind: "cap" | "key" | "eraser"; x: number; y: number; turn: number };
declare global {
  interface Window {
    __props: Prop[];
    __hand: { x: number; y: number } | null;
    __dark: boolean;
  }
}
/** Uma câmera parada em cima de uma mesa de 960 por 720, com objetos que o teste move. */
const camera = (page: Page) =>
  page.addInitScript(() => {
    Object.assign(window, { __hand: null, __dark: false, __props: [{ kind: "cap", x: 300, y: 300, turn: 0 }, { kind: "key", x: 640, y: 260, turn: 0.4 }, { kind: "eraser", x: 560, y: 520, turn: -0.3 }] });
    navigator.mediaDevices.getUserMedia = async () => {
      const canvas = Object.assign(document.createElement("canvas"), { width: 960, height: 720 });
      const c = canvas.getContext("2d")!;
      const shapes = {
        cap() {
          c.fillStyle = "#b92e22";
          c.beginPath();
          c.arc(0, 0, 44, 0, 7);
          c.fill();
          c.fillStyle = "#f4e2c0";
          c.fillRect(-8, -30, 16, 36);
        },
        key() {
          c.fillStyle = "#1d1f26";
          c.beginPath();
          c.arc(-52, 0, 34, 0, 7);
          c.fill();
          c.fillRect(-30, -10, 120, 20);
          c.fillRect(60, 0, 14, 28);
          c.fillRect(84, 0, 8, 22);
        },
        eraser() {
          c.fillStyle = "#f6f4ee";
          c.fillRect(-60, -28, 120, 56);
          c.fillStyle = "#2a55ad";
          c.fillRect(-20, -28, 80, 56);
        },
      };
      const draw = () => {
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.fillStyle = "#b98f63";
        c.fillRect(0, 0, 960, 720);
        for (let y = 0; y < 720; y += 30) {
          c.fillStyle = y % 60 ? "#bf9568" : "#b2895d";
          c.fillRect(0, y, 960, 9);
        }
        for (const { kind, x, y, turn } of window.__props) {
          c.setTransform(Math.cos(turn), Math.sin(turn), -Math.sin(turn), Math.cos(turn), x, y);
          shapes[kind]();
        }
        c.setTransform(1, 0, 0, 1, 0, 0);
        if (window.__hand) {
          c.fillStyle = "#e2b193";
          c.beginPath();
          c.ellipse(window.__hand.x, window.__hand.y, 90, 110, 0, 0, 7);
          c.fill();
          c.fillRect(window.__hand.x - 48, window.__hand.y, 96, 800);
        }
        if (window.__dark) {
          c.fillStyle = "#060606";
          c.fillRect(0, 0, 960, 720);
        }
      };
      setInterval(draw, 40);
      draw();
      return canvas.captureStream(25);
    };
  });
const aim = async (page: Page) => {
  await page.goto(PATH);
  await expect(stage(page).locator("canvas")).toBeVisible(LONG);
  const card = page.getByRole("button", { name: "Ligar a câmera" });
  if (!(await card.isVisible())) await page.getByRole("button", { name: "Usar a câmera" }).click();
  await card.click();
  await expect(stage(page)).toHaveAttribute("data-mode", "camera", LONG);
};
/** Toca na tela onde este ponto da câmera aparece. */
const touch = async (page: Page, x: number, y: number) => {
  const box = (await stage(page).boundingBox())!;
  const k = Math.max(box.width / 960, box.height / 720);
  await page.mouse.click(box.x + box.width / 2 + (x - 480) * k, box.y + box.height / 2 + (y - 360) * k);
};
const move = (page: Page, at: number, to: Partial<Prop>) => page.evaluate(([which, next]) => void Object.assign(window.__props[which as number], next), [at, to] as const);

test("sem câmera: a mesa toca sozinha, e dá para pôr, tirar, arrastar, girar e juntar", async ({ page }) => {
  await page.goto(PATH);
  await plays(page, "kick:here bass:here chords:here hat:here");
  await page.getByRole("button", { name: "Lápis", exact: true }).click();
  await plays(page, /piano:here$/);
  await page.getByRole("button", { name: "Lápis", exact: true }).click();
  await plays(page, "kick:here bass:here chords:here hat:here");
  // Pelo teclado: a tampinha vai até a caneca, e as duas conversam.
  const cap = page.getByRole("button", { name: /^Tampinha: Bumbo/ });
  const mug = page.getByRole("button", { name: /^Caneca: Acordes/ });
  await expect(stage(page)).toHaveAttribute("data-links", "0");
  await cap.focus();
  for (let step = 0; step < 20 && (await stage(page).getAttribute("data-links")) === "0"; step++) {
    const [one, two] = [(await cap.boundingBox())!, (await mug.boundingBox())!];
    if (one.x + one.width < two.x + 14) await page.keyboard.press("ArrowRight");
    await page.keyboard.press(one.y + one.height / 2 < two.y + two.height / 2 ? "ArrowDown" : "ArrowUp");
    await page.waitForTimeout(60);
  }
  await expect(stage(page)).toHaveAttribute("data-links", "1");
  await page.keyboard.press("e");
  await page.keyboard.press("Enter");
  const voice = page.getByRole("group", { name: "Som de Tampinha" }).getByRole("button", { name: "Voz" });
  await voice.click();
  await expect(voice).toHaveAttribute("aria-pressed", "true");
  await plays(page, /^voice:here/);
  await page.getByRole("button", { name: "Tirar da mesa" }).click();
  await plays(page, "bass:here chords:here hat:here");
  // Arrastada para fora da mesa, ela cala.
  const key = (await page.getByRole("button", { name: /^Chave: Pratos/ }).boundingBox())!;
  await page.mouse.move(key.x + key.width / 2, key.y + key.height / 2);
  await page.mouse.down();
  await page.mouse.move(1000, -40, { steps: 8 });
  await page.mouse.up();
  await plays(page, "bass:here chords:here");
});

test("com a câmera: apresenta, segue, silencia quem sai, reconhece quem volta e não troca um pelo outro", async ({ page }) => {
  const sent: string[] = [];
  page.on("request", (request) => request.method() !== "GET" && sent.push(request.url()));
  await camera(page);
  await aim(page);
  await expect(page.getByText("Toque em cada um, aqui na tela.")).toBeVisible();
  await page.waitForTimeout(500);
  await touch(page, 300, 300);
  await plays(page, "kick:here");
  await touch(page, 690, 282);
  await plays(page, "kick:here bass:here");
  await touch(page, 560, 520);
  await plays(page, "kick:here bass:here chords:here");

  // A mão passa por cima: ninguém para de tocar.
  await page.evaluate(() => void (window.__hand = { x: 300, y: 320 }));
  await plays(page, "kick:covered bass:here chords:here");
  await page.evaluate(() => void (window.__hand = null));
  await plays(page, "kick:here bass:here chords:here");

  // Dois saem juntos e voltam em lugares trocados: cada um volta com o som dele.
  await page.evaluate(() => {
    for (const at of [0, 1]) window.__props[at].y += 2000;
  });
  await plays(page, "kick:gone bass:gone chords:here");
  await move(page, 1, { x: 290, y: 320, turn: 1.9 });
  await plays(page, "kick:gone bass:here chords:here");
  await move(page, 0, { x: 660, y: 250, turn: 1 });
  await plays(page, "kick:here bass:here chords:here");
  const [kick, bass] = [(await page.getByRole("button", { name: /^Objeto 1: Bumbo/ }).boundingBox())!, (await page.getByRole("button", { name: /^Objeto 2: Baixo/ }).boundingBox())!];
  expect(kick.x).toBeGreaterThan(bass.x + 150);

  // Perto um do outro, eles conversam.
  await expect(stage(page)).toHaveAttribute("data-links", "0");
  for (let x = 660; x >= 385; x -= 23) {
    await move(page, 0, { x, y: 320 });
    await page.waitForTimeout(90);
  }
  await expect(stage(page)).toHaveAttribute("data-links", "1", LONG);

  await page.evaluate(() => void (window.__dark = true));
  await expect(page.getByText("Está escuro. Acenda uma luz.")).toBeVisible(LONG);
  await page.evaluate(() => void (window.__dark = false));

  // A luz volta, e a banda inteira é reconhecida de novo.
  await plays(page, "kick:here bass:here chords:here");
  await touch(page, 560, 520);
  await page.getByRole("button", { name: "Esquecer" }).click();
  await expect(stage(page)).not.toHaveAttribute("data-things", /chords/);
  await page.getByRole("button", { name: "Desligar a câmera" }).click();
  await expect(stage(page)).toHaveAttribute("data-mode", "toys");
  await plays(page, "kick:here bass:here chords:here hat:here");
  expect(sent).toEqual([]);
});

test("permissão negada: explica, e a mesa desenhada continua tocando", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      throw new DOMException("não", "NotAllowedError");
    };
  });
  await page.goto(PATH);
  await page.getByRole("button", { name: "Ligar a câmera" }).click();
  await expect(page.getByText("Dá para tocar com os objetos desta mesa desenhada.")).toBeVisible();
  await page.getByRole("button", { name: "Seguir assim" }).click();
  await plays(page, "kick:here bass:here chords:here hat:here");
});
