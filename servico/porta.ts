/**
 * O que o nginx faz na VPS, para testar no próprio computador: um endereço só, com o
 * site atrás dele e `/encontro` indo para o serviço. Os testes de tela passam por aqui.
 *
 *   PORT=3211 SITE=3210 ENCONTRO=3004 node servico/porta.ts
 */
import { createServer, request, type IncomingMessage } from "node:http";
import { MEETING_PATH } from "../src/lab/link/protocol.ts";

const { PORT = "3211", SITE = "3210", ENCONTRO = "3004" } = process.env;
const send = (asked: IncomingMessage, port: string) => request({ host: "127.0.0.1", port, method: asked.method, path: asked.url, headers: asked.headers });

createServer((asked, reply) => {
  const onward = send(asked, asked.url?.startsWith(MEETING_PATH) ? ENCONTRO : SITE);
  onward.on("response", (answer) => {
    reply.writeHead(answer.statusCode ?? 502, answer.headers);
    answer.pipe(reply);
  });
  onward.on("error", () => (reply.headersSent ? reply.destroy() : reply.writeHead(502).end()));
  reply.on("close", () => onward.destroy());
  asked.pipe(onward);
})
  .on("upgrade", (asked, socket, head) => {
    const onward = send(asked, ENCONTRO);
    const close = () => void (socket.destroy(), onward.destroy());
    onward.on("upgrade", (answer, other, first) => {
      const lines = Object.entries(answer.headers).map(([name, value]) => `${name}: ${value}`);
      socket.write(`HTTP/1.1 101 Switching Protocols\r\n${lines.join("\r\n")}\r\n\r\n`);
      if (first.length) socket.write(first);
      if (head.length) other.write(head);
      socket.pipe(other).pipe(socket);
      other.on("error", close).on("close", close);
      socket.on("close", () => other.destroy());
    });
    onward.on("response", (answer) => socket.end(`HTTP/1.1 ${answer.statusCode} ${answer.statusMessage}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`));
    onward.on("error", close);
    socket.on("error", close);
    onward.end();
  })
  .listen(Number(PORT), () => console.info(`Porta ${PORT}: site na ${SITE}, encontro na ${ENCONTRO}.`));
