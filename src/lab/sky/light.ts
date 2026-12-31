/** Há quantos anos saiu a luz das estrelas mais conhecidas, pela ordem de brilho do catálogo. Só as de distância bem medida. */
const YEARS: Record<number, number> = {
  0: 8.6, 1: 310, 2: 37, 3: 4.4, 4: 25, 5: 43, 6: 860, 7: 11.5, 8: 140, 9: 550, 10: 390, 11: 17, 12: 320, 13: 65, 14: 250, 15: 550, 16: 34, 17: 25, 18: 280, 20: 4.4,
  21: 79, 22: 430, 23: 51, 24: 89, 26: 250, 27: 134, 28: 113, 30: 101, 33: 83, 34: 510, 36: 123, 38: 104, 43: 109, 46: 430, 48: 180, 49: 66, 50: 130, 51: 96, 53: 59,
  54: 97, 55: 200, 57: 131, 59: 49, 60: 90, 62: 36, 67: 75, 69: 83, 74: 54,
};
/** O ano em que a luz saiu, arredondado quando a distância não é tão certa. */
export function lightOfStar(id: number, year: number) {
  const years = YEARS[id];
  if (!years) return null;
  const left = year - years;
  return { years, left: years > 90 ? Math.round(left / 10) * 10 : Math.round(left) };
}
