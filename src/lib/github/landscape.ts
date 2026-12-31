/** O ano visto de lado, em blocos: cada semana ocupa duas colunas, e quanto mais código, mais alto o pico. */
export const COLUMNS = 2;
const TALLEST = 15;
/** Debaixo do título os picos são mais baixos. Com o passar dos meses a serra anda para a esquerda, e o texto não pode ficar por cima dela. */
const ceiling = (column: number) => Math.round(7 + (TALLEST - 7) * Math.min(1, Math.max(0, (column - 50) / 18)));
/** De quantos blocos para cima há neve. */
const SNOW = 11;

type Cells = Map<number, number[]>;
export type Landscape = ReturnType<typeof landscapeOf>;

/** Sorteio com números inteiros: o servidor e o navegador precisam chegar ao mesmo desenho. */
export const dice = (at: number) => {
  let mixed = Math.imul(at + 11, 2_654_435_761);
  mixed = Math.imul(mixed ^ (mixed >>> 15), 2_246_822_519);
  return ((mixed ^ (mixed >>> 13)) >>> 0) % 100;
};

function relief(weeks: number[], most: number, part: number, slope: number, shift = 0) {
  const heights = new Array<number>(weeks.length * COLUMNS).fill(0);
  weeks.forEach((count, week) => {
    if (!count) return;
    const middle = week * COLUMNS + 0.5 + shift;
    const top = Math.max(1, Math.round((count / most) ** 0.55 * ceiling(middle) * part));
    heights.forEach((height, column) => (heights[column] = Math.max(height, Math.round(top - Math.max(0, Math.abs(column - middle) - 0.5) * slope))));
  });
  return heights;
}

/** Os blocos de uma fileira que se encostam viram um traço só. O chão fica no zero e a altura é negativa, como o SVG conta. */
function draw(cells: Cells) {
  let path = "";
  for (const [row, columns] of cells) {
    const sorted = [...new Set(columns)].sort((a, b) => a - b);
    for (let at = 0; at < sorted.length; ) {
      let end = at + 1;
      while (sorted[end] === sorted[end - 1] + 1) end++;
      path += `M${sorted[at]} ${-row - 1}h${end - at}v1h${at - end}z`;
      at = end;
    }
  }
  return path;
}

export function landscapeOf(counts: number[]) {
  const weeks = Array.from({ length: Math.ceil(counts.length / 7) }, (_, week) => counts.slice(week * 7, week * 7 + 7).reduce((sum, count) => sum + count, 0));
  const most = Math.max(1, ...weeks);
  const land = relief(weeks, most, 1, 1.25);

  const grounds = { grass: new Map(), dirt: new Map(), stone: new Map(), snow: new Map(), leaves: new Map(), bark: new Map() } satisfies Record<string, Cells>;
  const put = (kind: keyof typeof grounds, column: number, row: number) => {
    const cells: Cells = grounds[kind];
    if (column >= 0 && column < land.length) cells.set(row, [...(cells.get(row) ?? []), column]);
  };
  let tree = -9;
  land.forEach((height, column) => {
    for (let row = 0; row < height; row++) {
      const deep = height - 1 - row;
      put(height > SNOW && deep < height - SNOW + (column % 2) ? "snow" : deep === 0 ? "grass" : deep < 3 ? "dirt" : "stone", column, row);
    }
    // Árvore só em terreno plano, e com espaço entre uma e outra.
    if (!height || height >= SNOW || land[column + 1] !== height || column - tree < 5 || dice(column + height * 7) > 55) return;
    tree = column;
    put("bark", column, height);
    for (const [x, y] of [[-1, 1], [0, 1], [1, 1], [-1, 2], [0, 2], [1, 2], [0, 3]]) put("leaves", column + x, height + y);
  });

  const ridge = (part: number, slope: number, shift: number) => {
    const cells: Cells = new Map();
    relief(weeks, most, part, slope, shift).forEach((height, column) => {
      const rough = height > 1 ? height - (dice(column >> 1) % 2) : 0;
      for (let row = 0; row < rough; row++) cells.set(row, [...(cells.get(row) ?? []), column]);
    });
    return draw(cells);
  };

  return {
    weeks,
    columns: land.length,
    /** O topo de cada semana, em blocos. */
    tops: weeks.map((_, week) => Math.max(land[week * COLUMNS], land[week * COLUMNS + 1])),
    ridges: [ridge(0.84, 0.42, -3), ridge(0.72, 0.6, 4)],
    ground: Object.fromEntries(Object.entries(grounds).map(([kind, cells]) => [kind, draw(cells)])) as Record<keyof typeof grounds, string>,
  };
}
