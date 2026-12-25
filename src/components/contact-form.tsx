"use client";

import { useId, useRef, useState, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { TurnstileInstance } from "@marsidev/react-turnstile";
import { LoaderCircle } from "lucide-react";
import { submitContact } from "@/app/actions/contact";
import { ContactTurnstile } from "@/components/ui/turnstile";
import {
  CONTACT_FIELD_ORDER,
  CONTACT_INTENTS,
  contactSubmissionSchema,
  letterOf,
  mailtoOf,
  fieldErrorsFromZod,
  type ContactField,
  type ContactFieldErrors,
  type ContactPayload,
} from "@/lib/contact";
import { site } from "@/lib/site";

const TEXT_FIELDS = [
  { name: "name", type: "text", autoComplete: "name", max: 80 },
  { name: "email", type: "email", autoComplete: "email", max: 120 },
  { name: "company", type: "text", autoComplete: "organization", max: 80 },
] as const;

export function ContactForm() {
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
    setLost(null);
    setCopied(false);
    setStatus("sending");
    try {
      const result = await submitContact(data);
      if (result.ok) {
        setStatus("sent");
        requestAnimationFrame(() => done.current?.focus());
        return;
      }
      setProblem(t(`errors.${result.error}`));
      if (result.fields) showErrors(result.fields);
      if (result.error !== "validation") setLost(parsed.data);
    } catch {
      setProblem(t("errors.generic"));
      setLost(parsed.data);
    }
    // O que a pessoa escreveu fica no formulário; só a verificação recomeça.
    setStatus("idle");
    setToken("");
    turnstile.current?.reset();
  };

  if (status === "sent")
    return (
      <div role="status" className="rounded-3xl bg-surface p-8">
        <h3 ref={done} tabIndex={-1} className="text-2xl outline-none">
          {t("successTitle")}
        </h3>
        <p className="mt-2 text-soft">{t("successBody")}</p>
        <button type="button" className="button button-quiet mt-6" onClick={() => { setStatus("idle"); setToken(""); }}>
          {t("sendAnother")}
        </button>
      </div>
    );

  const describe = (field: ContactField) => ({
    id: `${id}-${field}`,
    "aria-invalid": Boolean(errors[field]) || undefined,
    "aria-describedby": errors[field] ? `${id}-${field}-error` : undefined,
    onInput: () => errors[field] && setErrors({ ...errors, [field]: undefined }),
  });
  const error = (field: ContactField) =>
    errors[field] && (
      <p id={`${id}-${field}-error`} className="mt-1.5 text-[0.95rem] font-medium text-danger">
        {t(`fieldErrors.${errors[field]}`)}
      </p>
    );

  return (
    <form ref={form} noValidate onSubmit={submit} aria-busy={status === "sending"} className="grid grid-cols-1 gap-5 sm:grid-cols-2">
      <input type="hidden" name="locale" value={locale} />
      <div className="sr-only" aria-hidden>
        <label htmlFor={`${id}-website`}>{t("honeypot")}</label>
        <input id={`${id}-website`} name="website" tabIndex={-1} autoComplete="off" />
      </div>

      <fieldset className="sm:col-span-2">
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

      <div className="sm:col-span-2">
        <Label htmlFor={`${id}-message`}>{t("message")}</Label>
        <textarea name="message" rows={5} maxLength={2000} required className="field field-sizing-content min-h-36 resize-y" {...describe("message")} />
        {error("message")}
      </div>

      <div id={`${id}-token`} tabIndex={-1} className="outline-none sm:col-span-2">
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
          {status === "sending" && <LoaderCircle aria-hidden className="size-4 animate-spin" />}
          {status === "sending" ? t("sending") : t("submit")}
        </button>
        <p role="alert" className="font-medium text-danger">
          {problem}
        </p>
      </div>
      {lost && (
        <div className="rounded-3xl bg-surface p-5 sm:col-span-2 sm:p-6">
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
    </form>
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
