import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "./fixtures";

const PAGES = {
  pt: ["/", "/sobre", "/react-menu", "/recibo-livre", "/experiencia", "/tecnologias", "/mira", "/contato", "/colofao"],
  en: ["/en", "/en/about", "/en/react-menu", "/en/recibo-livre", "/en/experience", "/en/technologies", "/en/aim", "/en/contact", "/en/colophon"],
};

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
          expect(await page.evaluate(() => {
            const body = document.querySelector("main")!;
            return Math.max(document.documentElement.scrollWidth - innerWidth, body.scrollWidth - body.clientWidth);
          })).toBeLessThanOrEqual(0);
          const { violations } = await new AxeBuilder({ page })
            .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
            .analyze();
          expect(violations.map(({ id, nodes }) => `${id}: ${nodes.map((node) => node.target).join(" | ")}`)).toEqual([]);
        });
    });
