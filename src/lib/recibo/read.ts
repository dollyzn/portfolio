/**
 * A leitura do Recibo Livre (`lib/extract-nubank.ts` de lá), com uma diferença:
 * aqui ela também diz de onde tirou cada valor, para a demonstração mostrar.
 */

/** Um pedaço de texto do PDF e o lugar dele na folha. O y cresce para cima. */
export type Cell = { x: number; y: number; text: string };

export const FIELDS = ["moment", "amount", "receiver", "receiverId", "payer", "payerId"] as const;
export type Field = (typeof FIELDS)[number];
type Found = { text: string; from: Cell };
export type Reading = Partial<Record<Field, Found>>;

const MONTHS = ["JAN", "FEV", "MAR", "ABR", "MAI", "JUN", "JUL", "AGO", "SET", "OUT", "NOV", "DEZ"];

/** Rótulo e valor ficam na mesma coluna, com o valor logo abaixo. */
function valueBelow(cells: Cell[], label: string, top: number, bottom: number) {
  const inside = cells.filter((cell) => cell.y < top && cell.y > bottom);
  const title = inside.find((cell) => cell.text === label);
  if (!title) return undefined;
  return inside.filter((cell) => Math.abs(cell.x - title.x) < 4 && cell.y < title.y).sort((a, b) => b.y - a.y)[0];
}

/** O CPF vem com parte escondida. Se a chave Pix for o próprio CPF, ela completa. */
function reveal(masked: string, key?: string) {
  if (key?.length !== masked.length) return masked;
  return [...masked].every((char, at) => char === "•" || char === key[at]) ? key : masked;
}

export function read(cells: Cell[]): Reading {
  const yOf = (text: string) => cells.find((cell) => cell.text === text)?.y ?? -Infinity;
  const to = yOf("Destino");
  const from = yOf("Origem");
  const found: Reading = {};
  const put = (field: Field, cell?: Cell, text = cell?.text) => {
    if (cell && text) found[field] = { text, from: cell };
  };
  const documentIn = (top: number, bottom: number) => valueBelow(cells, "CPF", top, bottom) ?? valueBelow(cells, "CNPJ", top, bottom);

  const moment = cells.find((cell) => /^\d{2} [A-Z]{3} \d{4} - \d{2}:\d{2}/.test(cell.text));
  if (moment) {
    const [day, month, year, , time] = moment.text.split(" ");
    put("moment", moment, `${day}/${String(MONTHS.indexOf(month) + 1).padStart(2, "0")}/${year}, às ${time.slice(0, 5)}`);
  }
  put("amount", valueBelow(cells, "Valor", Infinity, to));
  put("receiver", valueBelow(cells, "Nome", to, from));
  put("payer", valueBelow(cells, "Nome", from, -Infinity));

  // Documento pela metade não serve para um recibo: esse a pessoa completa.
  const putId = (field: Field, cell?: Cell, text = cell?.text) => text?.includes("•") || put(field, cell, text);
  putId("payerId", documentIn(from, -Infinity));
  const id = documentIn(to, from);
  putId("receiverId", id, id && reveal(id.text, valueBelow(cells, "Chave Pix", to, from)?.text));
  return found;
}

const LEFT = 42;
const RIGHT = 267;

function proof({ moment, amount, receiver, receiverId, key, payer, payerLabel, payerId }: Record<"moment" | "amount" | "receiver" | "receiverId" | "key" | "payer" | "payerLabel" | "payerId", string>): Cell[] {
  const at = (x: number, y: number, text: string) => ({ x, y, text });
  return [
    at(LEFT, 717, "Comprovante de transferência"),
    at(LEFT, 695, moment),
    at(LEFT, 658, "Valor"),
    at(LEFT, 641, amount),
    at(RIGHT, 658, "Tipo"),
    at(RIGHT, 641, "Pix"),
    at(LEFT, 604, "Destino"),
    at(LEFT, 574, "Nome"),
    at(LEFT, 558, receiver),
    at(RIGHT, 574, "CPF"),
    at(RIGHT, 558, receiverId),
    at(LEFT, 532, "Chave Pix"),
    at(LEFT, 516, key),
    at(LEFT, 436, "Origem"),
    at(LEFT, 406, "Nome"),
    at(LEFT, 390, payer),
    at(RIGHT, 406, payerLabel),
    at(RIGHT, 390, payerId),
  ];
}

/** Gente, empresas e documentos inventados. No segundo, a chave Pix é um e-mail, então os CPFs seguem escondidos. */
export const PROOFS = [
  proof({ moment: "21 OUT 2026 - 14:53:06", amount: "R$ 180,00", receiver: "Maria Exemplo da Silva", receiverId: "•••.456.789-••", key: "123.456.789-09", payer: "Padaria Exemplo", payerLabel: "CNPJ", payerId: "11.222.333/0001-81" }),
  proof({ moment: "03 NOV 2026 - 09:12:40", amount: "R$ 1.250,00", receiver: "João Exemplo Lima", receiverId: "•••.222.333-••", key: "joao@exemplo.com", payer: "Ana Exemplo Souza", payerLabel: "CPF", payerId: "•••.654.321-••" }),
];

/** As linhas da folha, de cima para baixo, para desenhar na tela. */
export function rowsOf(cells: Cell[]) {
  return [...new Set(cells.map((cell) => cell.y))].sort((a, b) => b - a).map((y) => cells.filter((cell) => cell.y === y).sort((a, b) => a.x - b.x));
}
