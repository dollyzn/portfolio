import { expect, test } from "./fixtures";

const BEACON = "https://static.cloudflareinsights.com/beacon.min.js";
const REPORT = "https://cloudflareinsights.com/cdn-cgi/rum";

test("fora do endereço de verdade, nenhuma visita é contada", async ({ page }) => {
  await page.goto("/contato");
  await page.waitForLoadState("networkidle");
  await expect(page.locator("script[data-cf-beacon]")).toHaveCount(0);
});

test("em nsantos.dev, a política de segurança deixa o contador carregar e enviar", async ({ page, baseURL }) => {
  // O endereço de verdade respondido pelo servidor do teste, e um contador de mentira no lugar do real.
  await page.route("https://nsantos.dev/**", async (route) => {
    const { pathname, search } = new URL(route.request().url());
    await route.fulfill({ response: await route.fetch({ url: `${baseURL}${pathname}${search}` }) });
  });
  await page.route(BEACON, (route) => route.fulfill({ contentType: "text/javascript", headers: { "Access-Control-Allow-Origin": "*" }, body: `fetch("${REPORT}", { method: "POST", body: "{}" })` }));
  await page.route(REPORT, (route) => route.fulfill({ status: 204, headers: { "Access-Control-Allow-Origin": "*" } }));
  const report = page.waitForRequest(REPORT);
  await page.goto("https://nsantos.dev/contato");
  await report;
  await expect(page.locator("script[data-cf-beacon]")).toHaveCount(1);
  // O que a página ainda estiver buscando não pode derrubar o teste no fim.
  await page.unrouteAll({ behavior: "ignoreErrors" });
});
