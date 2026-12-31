/**
 * A saúde do som: o que o painel de diagnóstico mostra e o que faz o desenho ceder
 * quando o aparelho não dá conta. Nada aqui sai do navegador.
 */
export const diagnosing = () => typeof location !== "undefined" && new URLSearchParams(location.search).has("diagnostico");

type Trouble = { at: number; what: "slip" | "late" | "missing"; ms: number };
const fresh = () => ({
  audio: null as AudioContext | null,
  /** Antes e depois do limite, para ver os picos. Só existem com o painel aberto. */
  taps: null as { before: AnalyserNode; after: AnalyserNode } | null,
  voices: 0,
  mostVoices: 0,
  made: 0,
  slips: 0,
  lost: 0,
  late: 0,
  missing: 0,
  /** Folga da agenda e o pior atraso do relógio dela, em ms. */
  ahead: 0,
  timer: 0,
  /** Nível do desenho e leituras da câmera por segundo. */
  level: 0,
  readings: 0,
  troubles: [] as Trouble[],
  /** De 0 a 1, quanto do som preparado antes já está pronto. Vazio onde não há. */
  clips: null as number | null,
});
export let vitals = fresh();
export const resetVitals = () => void (vitals = fresh());

export function trouble(what: Trouble["what"], ms: number) {
  if (what === "slip") [vitals.slips, vitals.lost] = [vitals.slips + 1, vitals.lost + ms];
  else vitals[what]++;
  vitals.troubles = [...vitals.troubles.slice(-5), { at: vitals.audio?.currentTime ?? 0, what, ms }];
}

/** O relógio do som para quando a placa fica sem amostras. Medido contra o da página, cada parada aparece como um degrau. */
export function createSlip(window = 30) {
  let floor = Infinity;
  let recent: number[] = [];
  return {
    /** Os dois relógios e o bloco da placa, em segundos. Devolve quanto o som perdeu, ou zero. */
    feed(wall: number, sound: number, block = 0.01) {
      // O relógio do som anda aos pulos, do tamanho do bloco: vale a menor distância das últimas leituras.
      recent = [...recent, wall - sound].slice(-window);
      if (recent.length < window) return 0;
      const now = Math.min(...recent);
      const lost = now - floor;
      if (lost < 0) floor = now;
      // Perdas pequenas se somam até passar da dúvida de meio bloco.
      if (!(lost > 0.008 + block / 2)) return 0;
      floor = now;
      return lost;
    },
    reset() {
      floor = Infinity;
      recent = [];
    },
  };
}

const listeners = new Set<() => void>();
/** Avisa quando o som sofre. Quem desenha ou rastreia deve gastar menos: o som é o último a ceder. */
export function onStrain(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
export const strain = () => listeners.forEach((listener) => listener());

/** Conta as vozes de um contexto, só com o painel aberto. */
export function countVoices(audio: AudioContext) {
  const watch = <T extends AudioScheduledSourceNode>(node: T) => {
    const start = node.start.bind(node) as (...when: number[]) => void;
    node.start = (...when: number[]) => {
      vitals.made++;
      vitals.voices++;
      vitals.mostVoices = Math.max(vitals.mostVoices, vitals.voices);
      node.addEventListener("ended", () => vitals.voices--, { once: true });
      start(...when);
    };
    return node;
  };
  const [oscillator, buffer] = [audio.createOscillator.bind(audio), audio.createBufferSource.bind(audio)];
  audio.createOscillator = () => watch(oscillator());
  audio.createBufferSource = () => watch(buffer());
}
