/** Só a impressão digital do código: quem abrir este arquivo atrás da resposta vai ter que jogar como todo mundo. */
const CODE = { print: 0x9aac5f90, size: 6 };
/** Entre a primeira letra e a última, em ms. Não vale ir tentando com calma. */
const WITHIN = 5000;

/** FNV-1a de 32 bits. */
export const fingerprint = (text: string) => [...text].reduce((hash, letter) => Math.imul(hash ^ letter.charCodeAt(0), 0x01000193) >>> 0, 0x811c9dc5);

/** Recebe uma tecla por vez, como nos GTA de PC: sem caixa de texto e sem avisar se está perto. */
export function createCheat({ print, size } = CODE) {
  let typed: { letter: string; at: number }[] = [];
  return (letter: string, at: number) => {
    typed = [...typed, { letter: letter.toLowerCase(), at }].slice(-size);
    const done = typed.length === size && at - typed[0].at <= WITHIN && fingerprint(typed.map(({ letter }) => letter).join("")) === print;
    if (done) typed = [];
    return done;
  };
}
