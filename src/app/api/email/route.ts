import { Resend, type WebhookEventPayload } from "resend";
import { addressOf, forwardOf, isFor } from "@/lib/inbox";
import { site } from "@/lib/site";

const say = (status: number, text: string) => new Response(text, { status });

/**
 * O Resend avisa aqui que chegou um e-mail, e ele segue para a caixa pessoal.
 * Resposta fora do 200 faz o Resend tentar de novo por algumas horas.
 */
export async function POST(request: Request) {
  const { RESEND_API_KEY: key, RESEND_WEBHOOK_SECRET: secret, INBOX_FORWARD_TO: to } = process.env;
  // Seguir para a própria caixa giraria em círculo.
  if (!key || !secret || !to || addressOf(to) === site.email) return say(503, "not configured");
  const resend = new Resend(key);

  let event: WebhookEventPayload;
  try {
    // A assinatura é do texto exato que chegou: nada de ler como JSON antes.
    event = resend.webhooks.verify({
      payload: await request.text(),
      headers: {
        id: request.headers.get("svix-id") ?? "",
        timestamp: request.headers.get("svix-timestamp") ?? "",
        signature: request.headers.get("svix-signature") ?? "",
      },
      webhookSecret: secret,
    });
  } catch {
    return say(400, "invalid signature");
  }

  if (event.type !== "email.received" || !isFor(site.email, event.data)) return say(200, "ignored");

  const id = event.data.email_id;
  // O aviso vem sem o corpo e sem os anexos. As imagens do texto ficam como anexo: o Gmail não abre as embutidas.
  const [email, files] = await Promise.all([
    resend.emails.receiving.get(id, { html_format: "cid" }),
    event.data.attachments.length ? resend.emails.receiving.attachments.list({ emailId: id, limit: 100 }) : null,
  ]);
  if (email.error || files?.error) {
    console.error("[email] ler", (email.error ?? files?.error)?.message);
    return say(502, "could not read");
  }

  const { error } = await resend.emails.send(
    {
      ...forwardOf(email.data, site.email),
      to,
      attachments: files?.data?.data.map(({ filename, content_type, content_id, download_url }) => ({
        filename: filename ?? "anexo",
        path: download_url,
        contentType: content_type,
        contentId: content_id?.replace(/^<|>$/g, "") || undefined,
      })),
    } as Parameters<typeof resend.emails.send>[0],
    // O mesmo aviso pode chegar duas vezes; o e-mail, não.
    { idempotencyKey: `forward-${id}` },
  );
  if (error) {
    console.error("[email] encaminhar", error.message);
    return say(502, "could not forward");
  }
  return say(200, "forwarded");
}
