/** Por que um sensor não ligou. Cada motivo tem uma frase própria na tela. */
export const TROUBLES = ["denied", "missing", "busy", "insecure", "failed"] as const;
export type Trouble = (typeof TROUBLES)[number];

export class SenseError extends Error {
  readonly trouble: Trouble;
  constructor(trouble: Trouble) {
    super(trouble);
    this.trouble = trouble;
  }
}

const NAMES: Record<string, Trouble> = {
  NotAllowedError: "denied",
  SecurityError: "denied",
  NotFoundError: "missing",
  OverconstrainedError: "missing",
  NotReadableError: "busy",
  AbortError: "busy",
};

export function troubleOf(error: unknown): Trouble {
  if (error instanceof SenseError) return error.trouble;
  const name = typeof error === "object" && error !== null && "name" in error ? String(error.name) : "";
  return NAMES[name] ?? "failed";
}

/** Fora do HTTPS, o navegador nem oferece os sensores. */
export function needSafety() {
  if (!isSecureContext) throw new SenseError("insecure");
}

export type Opening = {
  /** Cancelado: a pessoa desistiu, saiu da página ou trocou de aba. */
  signal: AbortSignal;
  /** A permissão já veio e falta baixar algo. De 0 a 1. */
  progress(part: number): void;
  /** O sensor parou sozinho: câmera desconectada, por exemplo. */
  lost(): void;
};
export type Sensor = { stop(): void };
