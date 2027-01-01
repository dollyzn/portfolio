import { createSocket, type Socket } from "node:dgram";

const COOKIE = 0x2112a442;
/** Perguntas por segundo, de um endereço e de todos juntos. */
const EACH = 20;
const ALL = 500;

/**
 * A resposta de um STUN: o endereço de onde a pergunta veio. É só disso que um aparelho
 * atrás de um roteador precisa para contar ao outro como ser achado (RFC 8489).
 */
export function answerStun(asked: Buffer, address: string, port: number): Buffer | null {
  // Só a pergunta mais simples, bem formada. Qualquer outra coisa fica sem resposta.
  if (asked.length < 20 || asked.length > 548 || asked.readUInt16BE(0) !== 0x0001 || asked.readUInt32BE(4) !== COOKIE || asked.readUInt16BE(2) !== asked.length - 20) return null;
  const parts = address.replace(/^::ffff:/, "").split(".").map(Number);
  if (parts.length !== 4 || parts.some((part) => !(part >= 0 && part < 256))) return null;
  const reply = Buffer.alloc(32);
  reply.writeUInt16BE(0x0101, 0);
  reply.writeUInt16BE(12, 2);
  // O número da pergunta volta igual.
  asked.copy(reply, 4, 4, 20);
  reply.writeUInt16BE(0x0020, 20);
  reply.writeUInt16BE(8, 22);
  reply.writeUInt8(0x01, 25);
  reply.writeUInt16BE(port ^ (COOKIE >>> 16), 26);
  reply.writeUInt32BE((Buffer.from(parts).readUInt32BE(0) ^ COOKIE) >>> 0, 28);
  return reply;
}

/** Abre a porta UDP. Nada do que chega é guardado: a contagem por endereço zera a cada segundo. */
export function openStun(port: number): Promise<Socket> {
  const socket = createSocket("udp4");
  let counts = new Map<string, number>();
  let total = 0;
  const reset = setInterval(() => void ([counts, total] = [new Map(), 0]), 1000);
  reset.unref();
  socket.on("message", (asked, { address, port: from }) => {
    const times = (counts.get(address) ?? 0) + 1;
    if (times > EACH || ++total > ALL) return;
    counts.set(address, times);
    const reply = answerStun(asked, address, from);
    if (reply) socket.send(reply, from, address);
  });
  socket.on("close", () => clearInterval(reset));
  return new Promise((done, failed) => {
    socket.once("error", failed);
    socket.bind(port, () => {
      socket.off("error", failed);
      // Um erro de rede em uma resposta não derruba o serviço.
      socket.on("error", () => {});
      done(socket);
    });
  });
}
