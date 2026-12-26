/** O que interessa de um e-mail recebido pelo Resend. */
export type Received = {
  from: string;
  to: string[];
  cc: string[] | null;
  reply_to: string[] | null;
  /** Para quem ele chegou de fato: cobre a cópia oculta. */
  received_for: string[];
  subject: string;
  html: string | null;
  text: string | null;
  headers: Record<string, string> | null;
};

/** Só o endereço, sem o nome: `Ana <ana@exemplo.com>` vira `ana@exemplo.com`. */
export const addressOf = (value: string) => (/<([^<>]+)>\s*$/.exec(value)?.[1] ?? value).trim().toLowerCase();

/** O domínio inteiro cai no mesmo webhook: só segue o que é para a caixa. */
export function isFor(address: string, { to, cc, received_for }: Pick<Received, "to" | "cc" | "received_for">) {
  return [...to, ...(cc ?? []), ...(received_for ?? [])].some((one) => addressOf(one) === address);
}

/** O nome que a pessoa usa, ou o endereço dela quando não há nome legível. */
function senderName({ from, headers }: Pick<Received, "from" | "headers">) {
  const name = (headers?.from ?? from).replace(/<[^<>]*>\s*$/, "").replace(/["\\<>\r\n]/g, "").trim();
  return !name || name.includes("=?") ? addressOf(from) : name;
}

/**
 * O e-mail pronto para seguir. Ele precisa sair do nosso domínio, senão é barrado como falso:
 * quem escreveu aparece no nome, e responder vai direto para essa pessoa.
 */
export function forwardOf(email: Received, box: string) {
  const { subject, html, text, reply_to, from } = email;
  return {
    from: `"${senderName(email)} via ${box.split("@")[0]}" <${box}>`,
    replyTo: reply_to?.length ? reply_to : [addressOf(from)],
    subject: subject?.trim() || "(sem assunto)",
    ...(html ? { html } : {}),
    text: text || (html ? undefined : "(sem texto)"),
  };
}
