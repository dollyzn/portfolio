import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import sharp from "sharp";
import { LogoMark } from "@/components/ui/icons";
import { fontPath } from "@/fonts/path";
import type { AppLocale, AppPath } from "@/i18n/routing";
import { experimentAt, EXPERIMENTS, slugOf } from "@/lab/experiments";
import { site } from "@/lib/site";
import { SHARE_SIZE } from "./file";

/** Onde mora o título e a descrição de cada página. */
const TEXTS = {
  "/sobre": "about",
  "/react-menu": "case",
  "/recibo-livre": "recibo",
  "/robos": "robots",
  "/github": "github",
  "/experiencia": "experience",
  "/tecnologias": "tech",
  "/mira": "aim",
  "/mira/como-foi-feito": "making",
  "/contato": "contact",
  "/colofao": "colophon",
  "/lab": "lab",
  "/lab/creditos": "credits",
} as const satisfies Record<Exclude<AppPath, "/" | (typeof EXPERIMENTS)[number]["path"]>, string>;

const sceneOf = (path: AppPath) => (path.startsWith("/lab/") ? experimentAt(slugOf(path)) : undefined);

async function wordsOf(locale: AppLocale, path: Exclude<AppPath, "/">) {
  const experiment = sceneOf(path);
  const t = await getTranslations({ locale, namespace: experiment ? `lab.items.${experiment.id}` : TEXTS[path as keyof typeof TEXTS] });
  // A cena já explica metade: ao lado dela basta a frase do cartão da galeria.
  return { title: t("title"), body: t(experiment ? "line" : "metaDescription") };
}

/** Fotos das próprias telas. O gerador não lê webp. */
const PICTURES: Partial<Record<AppPath, string>> = { "/sobre": "sobre", "/react-menu": "react-menu", "/recibo-livre": "recibo-livre", "/robos": "robos", "/github": "github", "/mira": "mira", "/mira/como-foi-feito": "como-foi-feito" };

const INK = "#f2f2ef";
const SOFT = "#b4b4ae";
const PAGE = "#0e0e10";

const picture = async (name: string) => `data:image/jpeg;base64,${await readFile(join(process.cwd(), "src/share", `${name}.jpg`), "base64")}`;

/** Título e descrição, com o logo em cima. */
function Words({ title, body, width }: { title: string; body: string; width: number }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width, height: "100%", padding: "64px 0 60px 72px" }}>
      <LogoMark width={46} height={72} />
      <div style={{ display: "flex", flexDirection: "column" }}>
        <span style={{ fontSize: 76, fontWeight: 500, lineHeight: 1.06, letterSpacing: -3.4 }}>{title}</span>
        <span style={{ marginTop: 22, fontSize: 30, lineHeight: 1.36, color: SOFT }}>{body}</span>
        <span style={{ marginTop: 30, fontSize: 26, color: "#7db0ff" }}>{site.url.replace("https://", "")}</span>
      </div>
    </div>
  );
}

export async function renderShare(locale: AppLocale, path: AppPath) {
  const meta = await getTranslations({ locale, namespace: "meta" });
  const { title, body } = path === "/" ? { title: site.name, body: `${meta("role")}. ${meta("ogBody")}` } : await wordsOf(locale, path);
  const scene = sceneOf(path);
  const name = scene ? `lab/${scene.id}` : PICTURES[path];
  const image = name && (await picture(name));

  const frame = (children: ReactNode) => <div style={{ display: "flex", position: "relative", width: "100%", height: "100%", background: PAGE, color: INK, fontFamily: "Geist" }}>{children}</div>;

  /* eslint-disable @next/next/no-img-element, jsx-a11y/alt-text -- isto vira uma imagem, não uma página */
  const layout = !image ? (
    frame(<Words title={title} body={body} width={940} />)
  ) : scene ? (
    frame(
      <>
        <img src={image} width={760} height={630} style={{ position: "absolute", left: 440, top: 0 }} />
        <div style={{ position: "absolute", left: 440, top: 0, width: 760, height: 630, background: "linear-gradient(to right, rgba(14,14,16,1) 4%, rgba(14,14,16,0.8) 18%, rgba(14,14,16,0) 46%)" }} />
        <Words title={title} body={body} width={580} />
      </>,
    )
  ) : path.startsWith("/mira") ? (
    frame(
      <>
        <img src={image} width={1200} height={630} style={{ position: "absolute", left: 0, top: 0 }} />
        <div style={{ position: "absolute", left: 0, top: 0, width: 1200, height: 630, background: "linear-gradient(to right, rgba(14,14,16,0.97) 34%, rgba(14,14,16,0) 74%)" }} />
        <Words title={title} body={body} width={620} />
      </>,
    )
  ) : path === "/sobre" ? (
    frame(
      <>
        <Words title={title} body={body} width={550} />
        <img src={image} width={630} height={630} style={{ position: "absolute", left: 570, top: 0 }} />
      </>,
    )
  ) : (
    frame(
      <>
        <Words title={title} body={body} width={630} />
        <div style={{ position: "absolute", left: 684, top: 0, width: 456, height: 630, display: "flex", alignItems: "center" }}>
          <img src={image} width={456} style={{ borderRadius: 34 }} />
        </div>
      </>,
    )
  );
  /* eslint-enable @next/next/no-img-element, jsx-a11y/alt-text */

  const [regular, medium] = await Promise.all([readFile(fontPath("Regular")), readFile(fontPath("Medium"))]);
  const png = new ImageResponse(layout, {
    ...SHARE_SIZE,
    fonts: [
      { name: "Geist", data: regular, weight: 400 },
      { name: "Geist", data: medium, weight: 500 },
    ],
  });
  // Em JPG fica várias vezes menor: aplicativo de mensagem ignora imagem pesada.
  const jpg = await sharp(await png.arrayBuffer()).jpeg({ quality: 86, mozjpeg: true }).toBuffer();
  return new Response(new Uint8Array(jpg), { headers: { "Content-Type": "image/jpeg" } });
}
