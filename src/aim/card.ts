export type Card = { frame: string; title: string; score: string; label: string; details: string; address: string };

const SIZE = { width: 1200, height: 630 };

const load = (source: string) =>
  new Promise<HTMLImageElement>((done, fail) => {
    const image = new Image();
    image.onload = () => done(image);
    image.onerror = fail;
    image.src = source;
  });

/** O resultado numa imagem do tamanho que os sites de conversa mostram. */
export async function drawCard({ frame, title, score, label, details, address }: Card): Promise<Blob> {
  const { width, height } = SIZE;
  const canvas = document.createElement("canvas");
  Object.assign(canvas, SIZE);
  const g = canvas.getContext("2d");
  if (!g) throw new Error("Sem canvas 2D");
  g.fillStyle = "#0b0d11";
  g.fillRect(0, 0, width, height);
  // Sem a cena, o fundo liso serve.
  const scene = await load(frame).catch(() => null);
  if (scene) {
    const zoom = Math.max(width / scene.width, height / scene.height);
    g.drawImage(scene, (width - scene.width * zoom) / 2, (height - scene.height * zoom) / 2, scene.width * zoom, scene.height * zoom);
  }
  const shade = g.createLinearGradient(0, 0, width, 0);
  shade.addColorStop(0, "rgba(11,13,17,.94)");
  shade.addColorStop(0.55, "rgba(11,13,17,.72)");
  shade.addColorStop(1, "rgba(11,13,17,.1)");
  g.fillStyle = shade;
  g.fillRect(0, 0, width, height);

  const family = getComputedStyle(document.body).fontFamily;
  const write = (text: string, y: number, size: number, color: string, weight = 500) => {
    g.fillStyle = color;
    // Nome comprido encolhe em vez de sair da imagem.
    for (let fit = size; fit > 20; fit -= 2) {
      g.font = `${weight} ${fit}px ${family}`;
      if (g.measureText(text).width <= width - 160) break;
    }
    g.fillText(text, 80, y);
  };
  write(title, 128, 40, "#c9d2e0");
  write(score, 330, 176, "#ffffff", 600);
  write(label, 392, 38, "#c9d2e0");
  write(details, 484, 40, "#ffffff");
  write(address, 552, 32, "#8db4ff");
  return new Promise((done, fail) => canvas.toBlob((blob) => (blob ? done(blob) : fail(new Error("Sem imagem"))), "image/png"));
}
