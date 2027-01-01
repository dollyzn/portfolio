/**
 * O avatar queima em fogo azul e o que está embaixo aparece. Um canvas maior que
 * ele, para as fagulhas saírem do círculo. Só gasta quadro enquanto queima.
 */
const LENGTH = 780;
/** Quanto o canvas passa do avatar, para cada lado. O CSS dele usa o mesmo número. */
const MARGIN = 0.6;
/** Largura da faixa em chamas, na escala do campo de queima (0 a 1). */
const EDGE = 0.2;

type Ember = { x: number; y: number; vx: number; vy: number; age: number; life: number; size: number };

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const smooth = (value: number) => value * value * (3 - 2 * value);

const GRID = 32;
const seeds = Float32Array.from({ length: GRID * GRID }, () => Math.random());
/** Ruído suave que se repete sem emenda. */
function noise(x: number, y: number) {
  const [left, top] = [Math.floor(x), Math.floor(y)];
  const [fx, fy] = [smooth(x - left), smooth(y - top)];
  const at = (col: number, row: number) => seeds[(((row % GRID) + GRID) % GRID) * GRID + (((col % GRID) + GRID) % GRID)];
  const upper = at(left, top) + (at(left + 1, top) - at(left, top)) * fx;
  const lower = at(left, top + 1) + (at(left + 1, top + 1) - at(left, top + 1)) * fx;
  return upper + (lower - upper) * fy;
}

/** Devolve quem acende e apaga: 1 queima tudo, 0 traz de volta. Dá para mudar de ideia no meio. */
export function mountBurn(canvas: HTMLCanvasElement, image: HTMLImageElement) {
  const context = canvas.getContext("2d");
  // Sem canvas não há fogo: a foto troca de uma vez, e a página não cai junto.
  if (!context) return { to: (next: 0 | 1) => void (image.style.opacity = next ? "0" : ""), stop() {} };
  return burnWith(context, canvas, image);
}

function burnWith(context: CanvasRenderingContext2D, canvas: HTMLCanvasElement, image: HTMLImageElement) {
  let side = 0;
  let whole = 0;
  let picture: Uint8ClampedArray;
  let field: Float32Array;
  let sheet: ImageData;
  let burnt = 0;
  let target = 0;
  let frame = 0;
  let last = 0;
  let embers: Ember[] = [];

  /** Refeito a cada vez que acende: o tamanho da letra, e do avatar, muda com a janela. */
  function measure() {
    side = Math.round(image.clientWidth * Math.min(2, devicePixelRatio));
    whole = Math.round(side * (1 + MARGIN * 2));
    canvas.width = canvas.height = whole;
    const copy = new OffscreenCanvas(side, side).getContext("2d", { willReadFrequently: true })!;
    copy.drawImage(image, 0, 0, side, side);
    picture = copy.getImageData(0, 0, side, side).data;
    sheet = new ImageData(side, side);
    field = new Float32Array(side * side);
    for (let y = 0; y < side; y++)
      for (let x = 0; x < side; x++) {
        const [u, v] = [x / side, y / side];
        // Esticado na vertical: vira língua de fogo, e não mancha.
        const rough = noise(u * 9, v * 2.6) * 0.62 + noise(u * 21 + 7, v * 8) * 0.38;
        // O fogo pega embaixo e sobe: o ruído só entorta a linha.
        field[y * side + x] = clamp(((1 - v) * 0.6 + rough * 0.4 - 0.12) / 0.88);
      }
  }

  function draw(now: number) {
    const line = burnt * (1 + EDGE) - EDGE;
    const half = side / 2;
    const out = sheet.data;
    for (let y = 0; y < side; y++)
      for (let x = 0; x < side; x++) {
        const at = y * side + x;
        const to = at * 4;
        // Meio pixel de borda suave no círculo.
        const round = clamp(half - Math.hypot(x + 0.5 - half, y + 0.5 - half) + 0.5);
        const ahead = (field[at] - line) / EDGE;
        if (!round || ahead <= 0) {
          out[to + 3] = 0;
          continue;
        }
        if (ahead >= 1) {
          out.set([picture[to], picture[to + 1], picture[to + 2], round * 255], to);
          continue;
        }
        // Do lado queimado para o inteiro: branco, ciano, azul, e o papel escurecendo.
        const flicker = noise((x / side) * 14, (y / side) * 5 + now / 60) * 0.55;
        const heat = clamp(1 - ahead * 1.25 + flicker * (1 - ahead));
        const char = clamp((ahead - 0.45) / 0.55);
        out[to] = picture[to] * char + 235 * heat ** 3.2;
        out[to + 1] = picture[to + 1] * char + 246 * heat ** 1.7;
        out[to + 2] = picture[to + 2] * char + 255 * heat ** 0.75;
        out[to + 3] = 255 * round * clamp(ahead * 5);
      }
    context.clearRect(0, 0, whole, whole);
    const inset = (whole - side) / 2;
    context.putImageData(sheet, inset, inset);
    context.save();
    context.shadowColor = "#3d9bff";
    context.shadowBlur = side * 0.06;
    for (const ember of embers) {
      const fade = 1 - ember.age / ember.life;
      context.globalAlpha = fade;
      context.fillStyle = fade > 0.6 ? "#d8f3ff" : "#5cb6ff";
      context.beginPath();
      context.arc(ember.x, ember.y, ember.size * (0.4 + fade * 0.6), 0, 7);
      context.fill();
    }
    context.restore();
  }

  function spark() {
    // Nasce em um ponto da linha do fogo.
    for (let attempt = 0; attempt < 12; attempt++) {
      const [x, y] = [Math.floor(Math.random() * side), Math.floor(Math.random() * side)];
      const ahead = (field[y * side + x] - (burnt * (1 + EDGE) - EDGE)) / EDGE;
      if (ahead < 0 || ahead > 0.5 || Math.hypot(x - side / 2, y - side / 2) > side / 2) continue;
      const inset = (whole - side) / 2;
      embers.push({ x: x + inset, y: y + inset, vx: (Math.random() - 0.5) * side * 0.5, vy: -side * (0.45 + Math.random() * 0.75), age: 0, life: 0.35 + Math.random() * 0.45, size: side * (0.012 + Math.random() * 0.016) });
      return;
    }
  }

  function step(now: number) {
    const seconds = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
    last = now;
    const moving = burnt !== target;
    burnt = target > burnt ? Math.min(target, burnt + (seconds * 1000) / LENGTH) : Math.max(target, burnt - (seconds * 1000) / LENGTH);
    if (moving && Math.random() < seconds * 55) spark();
    embers = embers.filter((ember) => (ember.age += seconds) < ember.life);
    for (const ember of embers) {
      ember.x += (ember.vx + Math.sin(ember.age * 14 + ember.size) * side * 0.12) * seconds;
      ember.y += ember.vy * seconds;
    }
    draw(now);
    if (burnt !== target || embers.length) frame = requestAnimationFrame(step);
    else rest();
  }

  /** Parado: quem aparece é a própria imagem, ou nada dela. */
  function rest() {
    frame = 0;
    last = 0;
    context.clearRect(0, 0, whole, whole);
    image.style.opacity = burnt ? "0" : "";
  }

  return {
    to(next: 0 | 1, /** Sem fogo: ninguém está vendo. */ now = false) {
      // Chamado a cada movimento do mouse: o que já está feito, ou a caminho, não se refaz.
      if (!now && target === next && (frame || burnt === next)) return;
      target = next;
      if (now || !image.complete || !image.naturalWidth || matchMedia("(prefers-reduced-motion: reduce)").matches) {
        cancelAnimationFrame(frame);
        burnt = next;
        embers = [];
        return rest();
      }
      if (frame || burnt === target) return;
      measure();
      draw(performance.now());
      // Daqui até o fim quem desenha o avatar é o canvas.
      image.style.opacity = "0";
      frame = requestAnimationFrame(step);
    },
    stop: () => cancelAnimationFrame(frame),
  };
}
