import { expect, test } from "./fixtures";

test("cada página tem a própria imagem de compartilhamento, leve", async ({ request, baseURL }) => {
  const paths = ["/", "/sobre", "/react-menu", "/recibo-livre", "/robos", "/github", "/experiencia", "/tecnologias", "/mira", "/mira/como-foi-feito", "/contato", "/colofao", "/lab", "/lab/creditos", "/lab/janela", "/lab/maestro", "/lab/cor-do-mundo", "/lab/liquido", "/lab/sopro", "/lab/outro-lado-do-mundo", "/lab/duas-janelas", "/lab/digital-do-teclado", "/lab/nao-pisque", "/lab/camera-do-tempo", "/lab/teatro-de-sombras", "/lab/banda-de-uma-voz", "/lab/assobio", "/lab/cofre", "/lab/ceu-de-agora", "/lab/letras-com-peso", "/lab/da-sala-a-pista", "/lab/piano-que-responde", "/lab/cabine", "/lab/corpo-na-pista", "/lab/retrato-de-uma-linha", "/lab/origami", "/lab/lanterna", "/lab/piano-a-dois", "/lab/caretas", "/lab/bilhete-no-vidro", "/lab/domino", "/lab/vaga-lumes", "/lab/chamada-desenhada", "/lab/mesmo-vidro", "/lab/grilos", "/lab/disco-desenhado", "/lab/coisas-com-vida", "/lab/pingue-pongue-no-escuro", "/lab/telefone-de-lata", "/lab/trem-da-madrugada", "/lab/kintsugi", "/lab/nao-faca-nada", "/lab/papel-vivo", "/lab/mesa-de-som", "/lab/farol", "/lab/fogueira", "/en", "/en/about", "/en/aim", "/en/lab", "/en/lab/window"];
  const images = new Set<string>();
  for (const path of paths) {
    const html = await (await request.get(path, { headers: { "Accept-Language": "pt-BR" } })).text();
    const url = html.match(/<meta property="og:image" content="([^"]+)"/)?.[1];
    expect(url, path).toBeTruthy();
    images.add(url!);
    const image = await request.get(new URL(new URL(url!).pathname, baseURL).href);
    expect(image.headers()["content-type"], path).toBe("image/jpeg");
    // Acima de uns 300 KB, o WhatsApp pode deixar o link sem imagem.
    expect((await image.body()).length, path).toBeLessThan(300_000);
  }
  expect(images.size).toBe(paths.length);
});
