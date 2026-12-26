/**
 * Saiu uma versão nova com o site aberto: a aba pede arquivos da antiga, que
 * podem não estar mais no servidor. Recarregar resolve.
 */
export const isMissingFile = (error: unknown) => error instanceof Error && error.name === "ChunkLoadError";

const KEY = "nsantos:recarregou";
/** Se faltou de novo logo depois de recarregar, o problema é outro: insistir seria um ciclo sem fim. */
const COOLDOWN = 30_000;
const TRIES = 8;
const PAUSE = 1500;

/** Só uma recarga por vez, mesmo com duas partes da página pedindo. */
let running: Promise<false> | undefined;

/** Recarrega a página se for o caso. Só responde quando não adiantou, e aí é sempre `false`. */
export function renew(error: unknown): Promise<false> {
  if (!isMissingFile(error)) return Promise.resolve(false);
  running ??= attempt().finally(() => (running = undefined));
  return running;
}

async function attempt(): Promise<false> {
  try {
    if (Date.now() - Number(sessionStorage.getItem(KEY) ?? 0) < COOLDOWN) return false;
  } catch {
    // Sem onde anotar a tentativa, não dá para garantir que é uma só.
    return false;
  }
  for (let left = TRIES; left > 0; left--) {
    // No meio da troca o servidor some por uns segundos: recarregar ali cairia no erro do navegador.
    const up = await fetch(location.href, { method: "HEAD", cache: "no-store" }).then((answer) => answer.ok, () => false);
    if (up) {
      sessionStorage.setItem(KEY, String(Date.now()));
      location.reload();
      return new Promise(() => {});
    }
    await new Promise((done) => setTimeout(done, PAUSE));
  }
  return false;
}
