import type { Page } from "@playwright/test";

type Found = { key: string; name: string; large: boolean; icon: boolean; colour: string; fade: number; box: { x: number; y: number; width: number; height: number } };
export type Faint = { name: string; tone: string; ratio: number; colour: string; under: string };

/** O que se lê ou se toca na tela agora, e ainda não foi conferido neste tema. */
const gather = (page: Page, known: string[]) =>
  page.evaluate((known) => {
    const found: Found[] = [];
    const { innerWidth: wide, innerHeight: high } = window;
    for (const node of document.querySelectorAll<HTMLElement>("[data-panel] :is(button, a[href], select, label, [role=status], [role=alert], h1, p, figcaption, legend, output)")) {
      if (node.closest("[disabled], [aria-disabled=true], .sr-only, [aria-hidden=true]")) continue;
      const own = [...node.childNodes].filter((child) => child.nodeType === 3 && child.textContent!.trim());
      const inner = [...node.querySelectorAll<HTMLElement>("span, output, strong, em")].filter((one) => !one.closest(".sr-only") && [...one.childNodes].some((child) => child.nodeType === 3 && child.textContent!.trim()));
      const text = own.length ? node : inner[0];
      const mark = text ?? node.querySelector<SVGElement>("svg");
      if (!mark) continue;
      const range = document.createRange();
      if (own.length) range.selectNode(own[0]);
      const box = own.length ? range.getBoundingClientRect() : mark.getBoundingClientRect();
      if (box.width < 3 || box.height < 3 || box.left < 0 || box.top < 0 || box.right > wide || box.bottom > high) continue;
      // Coberto por outra coisa, ou invisível: ninguém lê.
      const top = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      if (getComputedStyle(node).pointerEvents !== "none" && !(top && (node.contains(top) || top.contains(node)))) continue;
      let fade = 1;
      for (let up: Element | null = mark; up; up = up.parentElement) fade *= Number(getComputedStyle(up).opacity);
      const style = getComputedStyle(mark);
      if (fade < 0.05 || style.visibility === "hidden") continue;
      const size = parseFloat(style.fontSize);
      const name = (node.innerText || node.textContent || node.getAttribute("aria-label") || "").trim().replace(/\d+/g, "0").slice(0, 60);
      const key = `${node.tagName} ${name} ${node.className}`;
      if (known.includes(key) || found.some((one) => one.key === key)) continue;
      found.push({ key, name, icon: !text, large: size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700), colour: style.color, fade, box: { x: box.x, y: box.y, width: box.width, height: box.height } });
    }
    return found;
  }, known);

/**
 * Mede o contraste como o olho vê: esconde só as letras, fotografa o que sobrou atrás delas e compara.
 * Assim vale também para botão em cima de desenho, que o axe dá por "não sei" e deixa passar.
 */
export async function faint(page: Page, tone: string, known: string[]): Promise<Faint[]> {
  const before = await gather(page, known);
  if (!before.length) return [];
  const veil = await page.addStyleTag({ content: "[data-panel] * { -webkit-text-fill-color: transparent !important; transition: none !important; } [data-panel] :is(button, a, label) svg { opacity: 0 !important; }" });
  const shot = (await page.screenshot({ scale: "css" })).toString("base64");
  await veil.evaluate((node) => (node as Element).remove());
  // O que sumiu ou andou enquanto a foto era tirada fica para a próxima olhada.
  const after = await gather(page, known);
  const found = before.filter((one) => after.some(({ key, box, colour }) => key === one.key && colour === one.colour && Math.hypot(box.x - one.box.x, box.y - one.box.y) < 2));
  known.push(...found.map(({ key }) => key));
  const seen = await page.evaluate(
    async ({ shot, found }) => {
      const bytes = Uint8Array.from(atob(shot), (one) => one.charCodeAt(0));
      const image = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
      const paint = new OffscreenCanvas(image.width, image.height).getContext("2d", { willReadFrequently: true })!;
      paint.drawImage(image, 0, 0);
      const dot = new OffscreenCanvas(1, 1).getContext("2d", { willReadFrequently: true })!;
      const light = (rgb: number[]) => rgb.slice(0, 3).reduce((sum, one, at) => sum + (one / 255 <= 0.04045 ? one / 255 / 12.92 : ((one / 255 + 0.055) / 1.055) ** 2.4) * [0.2126, 0.7152, 0.0722][at], 0);
      return found.map(({ colour, fade, box }) => {
        dot.clearRect(0, 0, 1, 1);
        dot.fillStyle = colour;
        dot.fillRect(0, 0, 1, 1);
        const [r, g, b, a] = dot.getImageData(0, 0, 1, 1).data;
        const { data } = paint.getImageData(Math.round(box.x), Math.round(box.y), Math.max(1, Math.round(box.width)), Math.max(1, Math.round(box.height)));
        const all: { ratio: number; under: string }[] = [];
        for (let at = 0; at < data.length; at += 4 * 7) {
          const under = [data[at], data[at + 1], data[at + 2]];
          const over = [r, g, b].map((one, way) => one * (a / 255) * fade + under[way] * (1 - (a / 255) * fade));
          const [low, high] = [light(under), light(over)].sort((one, two) => one - two);
          all.push({ ratio: (high + 0.05) / (low + 0.05), under: under.join() });
        }
        // O pior pedaço conta, mas não um ponto solto.
        return all.sort((one, two) => one.ratio - two.ratio)[Math.floor(all.length * 0.12)];
      });
    },
    { shot, found },
  );
  return found.flatMap(({ name, icon, large, colour }, at) => (seen[at].ratio < (icon || large ? 3 : 4.5) - 0.05 ? [{ name, tone, colour, under: seen[at].under, ratio: Math.round(seen[at].ratio * 100) / 100 }] : []));
}
