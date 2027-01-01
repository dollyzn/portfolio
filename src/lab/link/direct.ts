/** Dois canais na mesma conexão: o certo, em ordem e sem perda, e o ligeiro, que não espera ninguém. */
const SURE = "certo";
const FAST = "ligeiro";
/** O que um canal pode acumular sem enviar. Passou disso, o ligeiro pula a vez. */
const BACKLOG = 64_000;

/** Um passo da apresentação. `turn` é a tentativa: o que sobrou de uma anterior não conta. */
type Sign = { turn: number } & ({ offer: string } | { answer: string } | { ice: RTCIceCandidateInit } | { again: true });

export function readSign(raw: string): Sign | null {
  try {
    const said = JSON.parse(raw) as Record<string, unknown>;
    const { turn, offer, answer, ice, again } = said;
    if (!Number.isSafeInteger(turn)) return null;
    const at = turn as number;
    if (typeof offer === "string") return { turn: at, offer };
    if (typeof answer === "string") return { turn: at, answer };
    if (again === true) return { turn: at, again };
    const { candidate, sdpMid, sdpMLineIndex } = (ice ?? {}) as Record<string, unknown>;
    if (typeof candidate !== "string" || candidate.length > 1000) return null;
    return { turn: at, ice: { candidate, sdpMid: typeof sdpMid === "string" ? sdpMid : null, sdpMLineIndex: typeof sdpMLineIndex === "number" ? sdpMLineIndex : null } };
  } catch {
    return null;
  }
}

type Options = {
  /** Quem propõe é sempre o mesmo aparelho: assim as duas propostas nunca se cruzam. */
  first: boolean;
  stun: string | null;
  /** Manda um passo da apresentação pelo serviço de encontro. */
  sign(data: string): void;
  onPacket(raw: unknown): void;
  /** Abriu ou fechou. */
  onChange(): void;
};

/** A conexão direta entre os dois aparelhos, pelo WebRTC. */
export function createDirect({ first, stun, sign, onPacket, onChange }: Options) {
  let peer: RTCPeerConnection | null = null;
  let sure: RTCDataChannel | null = null;
  let fast: RTCDataChannel | null = null;
  let turn = 0;
  /** Caminhos que chegaram antes da proposta. */
  let early: RTCIceCandidateInit[] = [];
  const say = (said: Sign) => sign(JSON.stringify(said));
  const drop = () => {
    for (const channel of [sure, fast]) if (channel) channel.onmessage = channel.onopen = channel.onclose = null;
    if (peer) peer.onicecandidate = peer.ondatachannel = peer.onconnectionstatechange = null;
    peer?.close();
    peer = sure = fast = null;
    early = [];
  };
  const adopt = (channel: RTCDataChannel) => {
    if (channel.label === SURE) sure = channel;
    else if (channel.label === FAST) fast = channel;
    else return channel.close();
    channel.onmessage = ({ data }) => onPacket(data);
    channel.onopen = channel.onclose = onChange;
  };
  const build = () => {
    drop();
    const mine = turn;
    const made = new RTCPeerConnection({ iceServers: stun ? [{ urls: stun }] : [] });
    made.onicecandidate = ({ candidate }) => candidate?.candidate && say({ turn: mine, ice: candidate.toJSON() });
    made.ondatachannel = ({ channel }) => adopt(channel);
    made.onconnectionstatechange = onChange;
    peer = made;
    return made;
  };
  const offer = async () => {
    turn++;
    const made = build();
    adopt(made.createDataChannel(SURE, { ordered: true }));
    adopt(made.createDataChannel(FAST, { ordered: false, maxRetransmits: 0 }));
    await made.setLocalDescription(await made.createOffer());
    if (peer === made) say({ turn, offer: made.localDescription!.sdp });
  };
  const settle = async (made: RTCPeerConnection) => {
    for (const ice of early.splice(0)) await made.addIceCandidate(ice).catch(() => {});
  };
  const hear = async (said: Sign) => {
    if ("again" in said) return first ? offer() : undefined;
    if ("offer" in said) {
      if (first || said.turn <= turn) return;
      turn = said.turn;
      const waiting = early;
      const made = build();
      early = waiting;
      await made.setRemoteDescription({ type: "offer", sdp: said.offer });
      await settle(made);
      await made.setLocalDescription(await made.createAnswer());
      if (peer === made) say({ turn, answer: made.localDescription!.sdp });
      return;
    }
    if ("answer" in said) {
      if (!peer || said.turn !== turn || peer.signalingState !== "have-local-offer") return;
      await peer.setRemoteDescription({ type: "answer", sdp: said.answer });
      return settle(peer);
    }
    if (said.turn < turn) return;
    if (said.turn === turn && peer?.remoteDescription) await peer.addIceCandidate(said.ice);
    else if (early.length < 40) early.push(said.ice);
  };
  // A apresentação anda um passo de cada vez, na ordem em que chegou. Um passo torto não derruba os outros.
  let line = Promise.resolve();
  const queue = (step: () => Promise<unknown> | undefined) => void (line = line.then(step).then(() => {}, () => {}));
  return {
    get open() {
      return sure?.readyState === "open" && fast?.readyState === "open" && peer?.connectionState !== "failed";
    },
    get state() {
      return peer?.connectionState ?? "closed";
    },
    /** Tenta abrir. Quem não propõe pede ao outro que proponha. */
    start: () => queue(async () => (first ? offer() : say({ turn, again: true }))),
    hear(raw: string) {
      const said = readSign(raw);
      if (said) queue(() => hear(said));
    },
    send(data: string, lossy: boolean) {
      const channel = lossy ? fast : sure;
      if (channel?.readyState !== "open" || (lossy && channel.bufferedAmount > BACKLOG)) return;
      try {
        channel.send(data);
      } catch {
        // O canal fechou no meio: o correio manda de novo pelo outro caminho.
      }
    },
    stop: drop,
  };
}
