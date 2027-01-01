/** O campo, pintado uma vez por tamanho: como ele é no escuro e como ele fica com luz em cima. */
export type Field = { night: HTMLCanvasElement; lit: HTMLCanvasElement; front: HTMLCanvasElement; frontLit: HTMLCanvasElement; /** Onde a folha em que eu pouso termina. */ perch: { x: number; y: number }; horizon: number; stars: number[] };

const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
type Blade = { x: number; y: number; tall: number; lean: number; wide: number; tone: number };

function blade(c: CanvasRenderingContext2D, { x, y, tall, lean, wide }: Blade) {
  const [tipX, tipY] = [x + lean * tall, y - tall];
  const [midX, midY] = [x + lean * tall * 0.24, y - tall * 0.62];
  c.beginPath();
  c.moveTo(x - wide, y);
  c.quadraticCurveTo(midX - wide * 0.7, midY, tipX, tipY);
  c.quadraticCurveTo(midX + wide * 0.8, midY, x + wide, y);
  c.fill();
}

/** `foot` é onde os botões começam: o que importa acontece acima. */
export function paintField(width: number, height: number, foot: number, sharp: number): Field {
  const sheet = () => {
    const canvas = Object.assign(document.createElement("canvas"), { width: Math.round(width * sharp), height: Math.round(height * sharp) });
    const c = canvas.getContext("2d")!;
    c.scale(sharp, sharp);
    return [canvas, c] as const;
  };
  const [night, n] = sheet();
  const [lit, l] = sheet();
  const [front, f] = sheet();
  const [frontLit, g] = sheet();
  const random = seeded(4711);
  const horizon = Math.round(foot * 0.56);
  const size = Math.min(1.25, Math.max(0.62, Math.min(width / 1100, foot / 620)));

  const sky = n.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, "#02050f");
  sky.addColorStop(0.55, "#071426");
  sky.addColorStop(1, "#123038");
  n.fillStyle = sky;
  n.fillRect(0, 0, width, horizon + 2);
  // A faixa da Via Láctea, de um canto ao outro.
  const stars: number[] = [];
  n.save();
  n.translate(width * 0.5, horizon * 0.42);
  n.rotate(-0.42);
  for (let puff = 0; puff < 26; puff++) {
    const [x, y, r] = [(random() - 0.5) * width * 1.3, (random() - 0.5) * horizon * 0.26, horizon * (0.3 + random() * 0.3)];
    const cloud = n.createRadialGradient(x, y, 0, x, y, r);
    cloud.addColorStop(0, `rgba(${120 + random() * 50}, ${140 + random() * 40}, 190, 0.03)`);
    cloud.addColorStop(1, "rgba(120, 140, 190, 0)");
    n.fillStyle = cloud;
    n.fillRect(x - r, y - r, r * 2, r * 2);
  }
  n.restore();
  for (let star = 0; star < (width * horizon) / 2600; star++) {
    const [x, y, much] = [random() * width, random() ** 1.3 * horizon, random() ** 5];
    n.fillStyle = `rgba(${205 + random() * 50}, ${220 + random() * 30}, 255, ${0.16 + much * 0.7})`;
    n.beginPath();
    n.arc(x, y, 0.45 + much * 1.1, 0, 7);
    n.fill();
    if (much > 0.45) stars.push(x, y, 0.8 + much);
  }

  // A mata no fundo: copas redondas, mais escuras na frente.
  for (const [base, tall, dark, warm] of [[horizon, 0.3, "#081c22", "#1d3b22"], [horizon + 3, 0.19, "#04110f", "#2c4a1c"]] as const) {
    const path = new Path2D();
    path.moveTo(-20, base + 30);
    let x = -20;
    while (x < width + 40) {
      const wide = (26 + random() * 52) * size;
      const up = horizon * tall * (0.45 + random() * 0.75);
      path.lineTo(x, base - up * 0.62);
      path.bezierCurveTo(x + wide * 0.1, base - up * 1.05, x + wide * 0.8, base - up * 1.1, x + wide, base - up * 0.55);
      x += wide;
    }
    path.lineTo(width + 40, base + 30);
    n.fillStyle = dark;
    n.fill(path);
    l.fillStyle = warm;
    l.fill(path);
  }

  const soil = n.createLinearGradient(0, horizon, 0, height);
  soil.addColorStop(0, "#071a17");
  soil.addColorStop(0.35, "#04100d");
  soil.addColorStop(1, "#010403");
  n.fillStyle = soil;
  n.fillRect(0, horizon, width, height);
  l.fillStyle = "#24401a";
  l.fillRect(0, horizon, width, height);

  // O capim do fundo para a frente: cada fileira mais alta, mais larga e mais rala.
  const greens = ["#3f6a22", "#5b8a2b", "#7fa537", "#a3bd4b", "#c9cf6b"];
  const rows = 15;
  for (let row = 0; row < rows; row++) {
    const near = row / (rows - 1);
    const y = horizon + 4 + (height - horizon) * near ** 1.5 * 0.92;
    const gap = (3.4 + near * 13) * size;
    for (let x = -10; x < width + 10; x += gap * (0.5 + random())) {
      const one: Blade = { x, y: y + random() * 12 * near, tall: (11 + near * 88) * size * (0.55 + random() * 0.8), lean: (random() - 0.5) * 0.75, wide: (0.6 + near * 2.5) * size, tone: Math.floor(random() * greens.length) };
      n.fillStyle = `rgba(${9 - near * 7}, ${34 - near * 26}, ${27 - near * 22}, 0.9)`;
      blade(n, one);
      l.fillStyle = greens[one.tone];
      l.globalAlpha = 0.55 + near * 0.45;
      blade(l, one);
      // Uma flor de capim aqui e ali.
      if (near > 0.3 && random() < 0.035) {
        const [hx, hy] = [one.x + one.lean * one.tall, one.y - one.tall];
        for (const [c, tint] of [[n, "#0c2420"], [l, "#f0e2a2"]] as const) {
          c.fillStyle = tint;
          for (let seed = 0; seed < 6; seed++) {
            c.beginPath();
            c.ellipse(hx - one.lean * seed * 3 * size + (seed % 2 ? 2 : -2) * size, hy + seed * 3.4 * size, 1.5 * size, 2.9 * size, one.lean + (seed % 2 ? 0.5 : -0.5), 0, 7);
            c.fill();
          }
        }
      }
    }
  }
  l.globalAlpha = 1;

  // A frente: folhas enormes, quase pretas, que cortam a luz. Uma delas é o meu poleiro.
  const perch = { x: width * 0.5, y: horizon + (foot - horizon) * 0.5 };
  const tall = height - perch.y + 26 * size;
  const mine: Blade = { x: perch.x - 0.2 * tall, y: height + 26 * size, tall, lean: 0.2, wide: 12 * size, tone: 2 };
  const fronts: Blade[] = [mine];
  for (let x = -40; x < width + 40; x += (34 + random() * 62) * size) {
    const away = Math.abs(x - perch.x) / width;
    fronts.push({ x, y: height + 20, tall: Math.min((height - foot) * 0.55 + (70 + random() * 170) * size * (0.35 + away * 1.5), height * 0.6), lean: (random() - 0.5) * 0.5, wide: (6 + random() * 9) * size, tone: Math.floor(random() * 4) });
  }
  for (const one of fronts) {
    f.fillStyle = one === mine ? "#06140d" : "#010403";
    blade(f, one);
    const shine = g.createLinearGradient(one.x - one.wide, 0, one.x + one.wide + one.lean * one.tall * 0.4, 0);
    shine.addColorStop(0, "#23431a");
    shine.addColorStop(0.5, greens[1 + (one.tone % 3)]);
    shine.addColorStop(1, "#33561f");
    g.fillStyle = shine;
    blade(g, one);
    // A nervura do meio.
    g.strokeStyle = "rgba(235, 240, 160, 0.55)";
    g.lineWidth = Math.max(0.8, one.wide * 0.1);
    g.beginPath();
    g.moveTo(one.x, one.y);
    g.quadraticCurveTo(one.x + one.lean * one.tall * 0.24, one.y - one.tall * 0.62, one.x + one.lean * one.tall, one.y - one.tall);
    g.stroke();
  }
  return { night, lit, front, frontLit, perch, horizon, stars };
}
