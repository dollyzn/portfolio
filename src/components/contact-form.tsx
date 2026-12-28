"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { useLocale, useTranslations } from "next-intl";
import type { TurnstileInstance } from "@marsidev/react-turnstile";
import { LoaderCircle } from "lucide-react";
import { submitContact } from "@/app/actions/contact";
import { EMPTY_DRAFT, Letter, SEALED, type Draft } from "@/components/letter";
import { Reveal } from "@/components/ui/reveal";
import { ContactTurnstile } from "@/components/ui/turnstile";
import {
  CONTACT_FIELD_ORDER,
  CONTACT_INTENTS,
  contactSubmissionSchema,
  letterOf,
  mailtoOf,
  fieldErrorsFromZod,
  type ContactField,
  type ContactFieldErrorCode,
  type ContactFieldErrors,
  type ContactPayload,
} from "@/lib/contact";
import { site } from "@/lib/site";
import { cn } from "@/lib/utils";

const TEXT_FIELDS = [
  { name: "name", type: "text", autoComplete: "name", max: 80 },
  { name: "email", type: "email", autoComplete: "email", max: 120 },
  { name: "company", type: "text", autoComplete: "organization", max: 80 },
] as const;

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Some devagar antes de dar o lugar ao que vem depois. */
const fadeOut = (node: HTMLElement | null) => {
  if (!node || still() || document.hidden) return Promise.resolve();
  return node.animate({ opacity: 0, translate: "0 -0.75rem" }, { duration: 200, easing: "ease-in", fill: "forwards" }).finished.then(() => {}, () => {});
};

/** No celular a carta não aparece durante o envio, e não há o que esperar. */
const letterClosing = (since: number) => {
  if (still() || document.hidden || innerWidth < 640) return Promise.resolve();
  return new Promise<void>((resolve) => setTimeout(resolve, since + SEALED - performance.now()));
};

/** A apresentação, o formulário e a carta que ele vai escrevendo. */
export function ContactForm({ children }: { children: ReactNode }) {
  const t = useTranslations("contact");
  const locale = useLocale();
  const id = useId();
  const form = useRef<HTMLFormElement>(null);
  const turnstile = useRef<TurnstileInstance>(undefined);
  const done = useRef<HTMLHeadingElement>(null);
  const [token, setToken] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "sent">("idle");
  const [errors, setErrors] = useState<ContactFieldErrors>({});
  const [problem, setProblem] = useState<string | null>(null);
  /** O que a pessoa escreveu, quando o site não conseguiu entregar. */
  const [lost, setLost] = useState<ContactPayload | null>(null);
  const [copied, setCopied] = useState(false);
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [writing, setWriting] = useState<string | null>(null);
  const [postmark, setPostmark] = useState("");
  const sent = useRef<HTMLDivElement>(null);
  const intents = useRef<HTMLFieldSetElement>(null);
  /** Uma carta nova depois da primeira: o formulário volta com movimento. */
  const [again, setAgain] = useState(false);

  const copyToLetter = () => {
    if (form.current) setDraft(Object.fromEntries(new FormData(form.current)) as Draft);
  };

  // Ao recarregar, o navegador devolve o que já estava escrito sem avisar ninguém.
  useEffect(() => {
    const frame = requestAnimationFrame(copyToLetter);
    return () => cancelAnimationFrame(frame);
  }, []);

  const showErrors = (fields: ContactFieldErrors) => {
    setErrors(fields);
    const first = CONTACT_FIELD_ORDER.find((field) => fields[field]);
    if (first) document.getElementById(`${id}-${first}`)?.focus();
  };

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (status === "sending") return;
    const data = new FormData(event.currentTarget);
    data.set("cf-turnstile-response", token);
    const parsed = contactSubmissionSchema.safeParse({ ...Object.fromEntries(data), token });
    if (!parsed.success) {
      setProblem(t("errors.validation"));
      showErrors(fieldErrorsFromZod(parsed.error));
      return;
    }
    setErrors({});
    setProblem(null);
    setCopied(false);
    setStatus("sending");
    const since = performance.now();
    try {
      const result = await submitContact(data);
      if (result.ok) {
        setPostmark(new Date().toLocaleDateString(locale === "en" ? "en-GB" : "pt-BR"));
        await fadeOut(form.current);
        // O foco só pode ir para o título depois que ele existe.
        flushSync(() => {
          setLost(null);
          setStatus("sent");
        });
        done.current?.focus();
        return;
      }
      await letterClosing(since);
      setProblem(t(`errors.${result.error}`));
      if (result.fields) showErrors(result.fields);
      setLost(result.error === "validation" ? null : parsed.data);
    } catch {
      await letterClosing(since);
      setProblem(t("errors.generic"));
      setLost(parsed.data);
    }
    // O que a pessoa escreveu fica no formulário; só a verificação recomeça.
    setStatus("idle");
    setToken("");
  };

  /** Recomeçar a verificação trava a tela por uns quadros: só quando a carta e o aviso já pararam. */
  const verifyAgain = () => {
    setTimeout(() => turnstile.current?.reset(), 400);
  };

  const restart = async () => {
    await fadeOut(sent.current);
    form.current?.reset();
    for (const fade of form.current?.getAnimations() ?? []) fade.cancel();
    flushSync(() => {
      setAgain(true);
      setStatus("idle");
      setToken("");
      setDraft(EMPTY_DRAFT);
    });
    intents.current?.querySelector("input")?.focus();
  };

  const describe = (field: ContactField) => ({
    id: `${id}-${field}`,
    "aria-invalid": Boolean(errors[field]) || undefined,
    "aria-describedby": errors[field] ? `${id}-${field}-error` : undefined,
    onInput: () => errors[field] && setErrors({ ...errors, [field]: undefined }),
  });
  const error = (field: ContactField) => <FieldError id={`${id}-${field}-error`} code={errors[field]} />;

  const fields = (
    <form
      ref={form}
      // Escondido em vez de desmontado: tirar e pôr a verificação trava a tela no meio da cena.
      hidden={status === "sent"}
      noValidate
      onSubmit={submit}
      onInput={copyToLetter}
      onFocus={(event) => setWriting((event.target as unknown as HTMLInputElement).name || null)}
      onBlur={() => setWriting(null)}
      aria-busy={status === "sending"}
      className={cn("grid grid-cols-1 gap-5 sm:col-span-2 sm:grid-cols-2 lg:col-span-1 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:grid-rows-[auto_auto_auto_1fr]", again && "swap-in")}
    >
      <input type="hidden" name="locale" value={locale} />
      <div className="sr-only" aria-hidden>
        <label htmlFor={`${id}-website`}>{t("honeypot")}</label>
        <input id={`${id}-website`} name="website" tabIndex={-1} autoComplete="off" />
      </div>

      <fieldset ref={intents} className="sm:col-span-2">
        <legend className="mb-2 font-semibold">{t("intentLabel")}</legend>
        <div className="flex flex-wrap gap-2">
          {CONTACT_INTENTS.map((intent) => (
            <label
              key={intent}
              className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-4 has-checked:border-accent has-checked:bg-surface has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-accent"
            >
              <input type="radio" name="intent" value={intent} defaultChecked={intent === "project"} className="size-4 accent-accent outline-none" />
              {t(`intents.${intent}`)}
            </label>
          ))}
        </div>
      </fieldset>

      {TEXT_FIELDS.map(({ name, type, autoComplete, max }) => (
        <div key={name} className={name === "company" ? "sm:col-span-2" : undefined}>
          <Label htmlFor={`${id}-${name}`} hint={name === "company" ? t("optional") : undefined}>
            {t(name)}
          </Label>
          <input name={name} type={type} autoComplete={autoComplete} maxLength={max} required={name !== "company"} className="field" {...describe(name)} />
          {error(name)}
        </div>
      ))}

      <div className="flex flex-col sm:col-span-2">
        <Label htmlFor={`${id}-message`}>{t("message")}</Label>
        <textarea name="message" rows={5} maxLength={2000} required className="field field-sizing-content min-h-36 resize-y lg:field-sizing-fixed lg:flex-1 lg:resize-none" {...describe("message")} />
        {error("message")}
      </div>

      <div id={`${id}-token`} tabIndex={-1} className="min-h-16 outline-none sm:col-span-2">
        <ContactTurnstile
          widgetRef={turnstile}
          onSuccessAction={(value) => {
            setToken(value);
            if (value) setErrors((now) => ({ ...now, token: undefined }));
          }}
        />
        {error("token")}
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-3 sm:col-span-2">
        <button type="submit" aria-disabled={status === "sending"} className="button button-primary">
          {/* Os dois textos ocupam o mesmo lugar: o botão não muda de largura no meio do envio. */}
          <span className="grid place-items-center *:col-start-1 *:row-start-1 *:transition-[opacity,visibility] *:duration-200">
            <span className={cn(status === "sending" && "invisible opacity-0")}>{t("submit")}</span>
            <span className={cn("flex items-center gap-2", status !== "sending" && "invisible opacity-0")}>
              <LoaderCircle aria-hidden className="size-4 animate-spin" />
              {t("sending")}
            </span>
          </span>
        </button>
        <p role="alert" className="font-medium text-danger">
          {problem && <span className="swap-in block">{problem}</span>}
        </p>
      </div>
      {/* O espaço de cima vem de dentro, para não sobrar um vão com o aviso fechado. */}
      <Reveal open={Boolean(lost)} className="-mt-5 sm:col-span-2">
        {lost && (
          <div className="mt-5 rounded-3xl bg-surface p-5 sm:p-6">
            <p className="font-semibold">{t("lost.title")}</p>
            <p className="mt-1 text-soft">{t.rich("lost.body", { email: () => <span className="whitespace-nowrap text-ink">{site.email}</span> })}</p>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <a href={mailtoOf(lost, t(`intents.${lost.intent}`))} className="button button-primary">
                {t("lost.open")}
              </a>
              {/* Nem todo computador tem um programa de e-mail: copiar funciona em qualquer um. */}
              <button
                type="button"
                onClick={() => navigator.clipboard?.writeText(letterOf(lost)).then(() => setCopied(true), () => setCopied(false))}
                className="button button-quiet"
              >
                {t("lost.copy")}
              </button>
              <span role="status" className="text-soft">
                {copied && t("lost.copied")}
              </span>
            </div>
          </div>
        )}
      </Reveal>
    </form>
  );

  return (
    <div className="mx-auto grid w-full max-w-[104rem] flex-1 grid-cols-1 gap-x-16 gap-y-10 sm:grid-cols-2 sm:max-lg:content-start lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:grid-rows-[auto_1fr] lg:gap-y-8">
      <div>{children}</div>
      {fields}
      {status === "sent" && (
        <div ref={sent} role="status" className="swap-in self-center sm:col-span-2 lg:col-span-1 lg:col-start-2 lg:row-start-2">
          <h2 ref={done} tabIndex={-1} className="text-[2.5rem] outline-none">
            {t("successTitle")}
          </h2>
          <p className="mt-3 max-w-[34ch] text-lg text-soft">{t("successBody")}</p>
          <button type="button" className="button button-quiet mt-7" onClick={restart}>
            {t("sendAnother")}
          </button>
        </div>
      )}
      {/* Com teto: quando o aviso de erro estica o formulário, a carta não cresce junto. */}
      <div className="grid max-sm:has-data-[letter=sent]:h-96 sm:col-start-2 sm:row-start-1 sm:min-h-72 lg:col-start-1 lg:row-start-2 lg:max-h-[calc(100dvh-27.5rem)] xl:max-h-[calc(100dvh-25.75rem)] lg:min-h-80">
        <Letter draft={draft} writing={writing} status={status} postmark={postmark} onRest={verifyAgain} />
      </div>
    </div>
  );
}

/** Guarda o último texto, para o aviso fechar com ele em vez de sumir antes. */
function FieldError({ id, code }: { id: string; code?: ContactFieldErrorCode }) {
  const t = useTranslations("contact.fieldErrors");
  const [last, setLast] = useState(code);
  if (code && code !== last) setLast(code);
  return (
    <Reveal open={Boolean(code)}>
      <p id={id} className="pt-1.5 text-[0.95rem] font-medium text-danger">
        {last && t(last)}
      </p>
    </Reveal>
  );
}

function Label({ htmlFor, hint, children }: { htmlFor: string; hint?: string; children: ReactNode }) {
  return (
    <label htmlFor={htmlFor} className="mb-1.5 block font-semibold">
      {children}
      {hint && <span className="font-normal text-soft"> ({hint})</span>}
    </label>
  );
}
