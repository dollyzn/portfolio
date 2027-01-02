import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "./fixtures";

const PAGES = {
  pt: ["/", "/sobre", "/react-menu", "/recibo-livre", "/robos", "/github", "/experiencia", "/tecnologias", "/mira", "/mira/como-foi-feito", "/contato", "/colofao", "/lab", "/lab/creditos", "/lab/janela", "/lab/maestro", "/lab/cor-do-mundo", "/lab/liquido", "/lab/sopro", "/lab/outro-lado-do-mundo", "/lab/duas-janelas", "/lab/digital-do-teclado", "/lab/nao-pisque", "/lab/camera-do-tempo", "/lab/teatro-de-sombras", "/lab/banda-de-uma-voz", "/lab/assobio", "/lab/cofre", "/lab/ceu-de-agora", "/lab/letras-com-peso", "/lab/da-sala-a-pista", "/lab/piano-que-responde", "/lab/cabine", "/lab/corpo-na-pista", "/lab/retrato-de-uma-linha", "/lab/origami", "/lab/lanterna", "/lab/piano-a-dois", "/lab/caretas", "/lab/bilhete-no-vidro", "/lab/domino", "/lab/vaga-lumes", "/lab/chamada-desenhada", "/lab/mesmo-vidro", "/lab/grilos", "/lab/disco-desenhado", "/lab/coisas-com-vida", "/lab/pingue-pongue-no-escuro", "/lab/telefone-de-lata", "/lab/trem-da-madrugada", "/lab/kintsugi", "/lab/nao-faca-nada", "/lab/papel-vivo", "/lab/mesa-de-som", "/lab/farol", "/lab/fogueira"],
  en: ["/en", "/en/about", "/en/react-menu", "/en/recibo-livre", "/en/robots", "/en/github", "/en/experience", "/en/technologies", "/en/aim", "/en/aim/making-of", "/en/contact", "/en/colophon", "/en/lab", "/en/lab/credits", "/en/lab/window", "/en/lab/conductor", "/en/lab/world-colour", "/en/lab/liquid", "/en/lab/breath", "/en/lab/other-side", "/en/lab/two-windows", "/en/lab/typing-print", "/en/lab/dont-blink", "/en/lab/time-camera", "/en/lab/shadow-theatre", "/en/lab/one-voice-band", "/en/lab/whistle", "/en/lab/safe", "/en/lab/sky-now", "/en/lab/heavy-letters", "/en/lab/from-room-to-dancefloor", "/en/lab/piano-that-answers", "/en/lab/dj-booth", "/en/lab/body-on-the-floor", "/en/lab/one-line-portrait", "/en/lab/origami", "/en/lab/torch", "/en/lab/piano-for-two", "/en/lab/face-synth", "/en/lab/note-on-glass", "/en/lab/dominoes", "/en/lab/fireflies", "/en/lab/drawn-call", "/en/lab/same-glass", "/en/lab/crickets", "/en/lab/drawn-record", "/en/lab/living-things", "/en/lab/ping-pong-in-the-dark", "/en/lab/tin-can-phone", "/en/lab/night-train", "/en/lab/kintsugi", "/en/lab/do-nothing", "/en/lab/living-paper", "/en/lab/sound-table", "/en/lab/lighthouse", "/en/lab/campfire"],
};

/** Quanto passa da borda, na página e na tela aberta. */
const sideways = () => {
  const body = document.querySelector("[data-panel] main") ?? document.querySelector("main")!;
  return Math.max(document.documentElement.scrollWidth - innerWidth, body.scrollWidth - body.clientWidth);
};

// Em grupos pequenos: cada rodada do Lab traz páginas novas, e um teste só para todas sempre acaba passando do tempo.
const ALL = [...PAGES.pt, ...PAGES.en];
const GROUP = 12;
for (let from = 0; from < ALL.length; from += GROUP)
  test(`em 320 px, nada passa da borda, de ${from + 1} a ${Math.min(from + GROUP, ALL.length)}`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    for (const path of ALL.slice(from, from + GROUP)) {
      await page.goto(path);
      expect(await page.evaluate(sideways), path).toBeLessThanOrEqual(0);
    }
  });

for (const [locale, paths] of Object.entries(PAGES))
  for (const colorScheme of ["light", "dark"] as const)
    test.describe(`${locale} ${colorScheme}`, () => {
      test.use({ colorScheme, contextOptions: { reducedMotion: "reduce" }, locale: locale === "pt" ? "pt-BR" : "en-US" });
      for (const path of paths)
        test(path, async ({ page }) => {
          await page.goto(path);
          await expect(page.locator("html")).toHaveAttribute("lang", locale === "pt" ? "pt-BR" : "en");
          await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
          await expect(page.getByRole("main")).toHaveCount(1);
          // O experimento chega depois da página: a conferência é com ele na tela.
          if (/\/lab\/(?!cred)/.test(path)) await expect(page.locator(".lab-stage :is(canvas, svg)").first()).toBeVisible();
          expect(await page.evaluate(sideways)).toBeLessThanOrEqual(0);
          const { violations } = await new AxeBuilder({ page })
            .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
            .analyze();
          expect(violations.map(({ id, nodes }) => `${id}: ${nodes.map((node) => node.target).join(" | ")}`)).toEqual([]);
        });
    });
