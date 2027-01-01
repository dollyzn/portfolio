"use client";

import { useEffect, useId, useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { Link2, LoaderCircle, MonitorSmartphone, Unplug } from "lucide-react";
import { useTranslations } from "next-intl";
import { encode } from "uqr";
import { inviteOf, type Pair } from "@/components/lab/use-link";
import { diagnosing } from "@/lab/audio/vitals";
import { readCode } from "@/lab/link/protocol";
import { cn } from "@/lib/utils";

const LinkVitals = dynamic(() => import("./link-vitals"), { ssr: false });

/** O convite em desenho. Sempre escuro no claro: muita câmera não lê o contrário. */
export function Qr({ text, label }: { text: string; label: string }) {
  const { data, size } = encode(text, { ecc: "M", border: 3 });
  const path = data.flatMap((row, y) => row.flatMap((dark, x) => (dark ? [`M${x} ${y}h1v1h-1z`] : []))).join("");
  return (
    <svg role="img" aria-label={label} viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges" className="size-44 shrink-0 rounded-2xl bg-white max-sm:size-36">
      <path d={path} fill="#111" />
    </svg>
  );
}

const noop = () => () => {};

/**
 * O convite para um segundo aparelho, do primeiro clique até a despedida. Nada se conecta
 * antes de a pessoa ler que um aparelho pode ver o IP do outro.
 */
export function Pairing<M>({ pair, why, children, tone = "quiet" }: { pair: Pair<M>; /** O que muda com dois aparelhos. */ why: string; /** O que aparece com os dois ligados. */ children?: ReactNode; tone?: "quiet" | "primary" }) {
  const t = useTranslations("lab.pair");
  const field = useId();
  const { view, invite } = pair;
  const { state } = view;
  const [asked, setAsked] = useState<"card" | "code" | "closed" | null>(null);
  const [typed, setTyped] = useState("");
  const [wrong, setWrong] = useState(false);
  const [copied, setCopied] = useState(false);
  const watched = useSyncExternalStore(noop, diagnosing, () => false);
  const open = asked ?? (invite ? "card" : "closed");
  const canShare = typeof navigator.share === "function" && matchMedia("(pointer: coarse)").matches;

  // Com os dois ligados, a explicação do começo sai da frente.
  const linked = state === "on" || state === "away";
  useEffect(() => {
    if (!linked) return;
    document.documentElement.dataset.labLinked = "";
    return () => void delete document.documentElement.dataset.labLinked;
  }, [linked]);

  const close = () => {
    pair.leave();
    setAsked("closed");
    setTyped("");
    setWrong(false);
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const code = readCode(typed);
    setWrong(!code);
    if (code) pair.join({ code });
  };
  const send = async () => {
    const url = inviteOf(view.room!);
    if (canShare) return navigator.share({ url }).catch(() => {});
    await navigator.clipboard.writeText(url).then(
      () => setCopied(true),
      () => {},
    );
    setTimeout(() => setCopied(false), 2500);
  };
  const vitals = watched && state !== "off" && <LinkVitals read={pair.read} />;
  const spinner = <LoaderCircle aria-hidden className="size-4.5 shrink-0 motion-safe:animate-spin" />;

  if (linked)
    return (
      <>
        {vitals}
        {children}
        <div className="flex max-w-full flex-wrap items-center gap-x-3 gap-y-1 rounded-3xl border border-line bg-raised py-1 pl-4 pr-1 text-[0.9375rem]">
          <p role="status" className="flex items-center gap-2">
            {state === "away" ? spinner : <MonitorSmartphone aria-hidden className="size-4.5 text-accent" />}
            <span className={cn(state === "on" && "max-sm:sr-only")}>{t(state)}</span>
          </p>
          <button type="button" onClick={close} className="button min-h-11 px-4 hover:bg-surface max-sm:pl-1">
            <Unplug aria-hidden className="size-4.5" />
            {t("leave")}
          </button>
        </div>
      </>
    );

  if (state === "off" && open === "closed")
    return (
      <button type="button" onClick={() => setAsked("card")} className={cn("button text-[0.9375rem]", tone === "primary" ? "button-primary" : "button-quiet")}>
        <MonitorSmartphone aria-hidden className="size-4.5" />
        {t("use")}
      </button>
    );

  const ended = state === "over" || state === "alone";
  return (
    <section aria-label={t("title")} data-pairing={state} className="w-[25rem] max-w-full rounded-3xl border border-line bg-raised p-4.5 text-[0.9375rem] leading-snug">
      {vitals}
      {state === "off" && (
        <>
          <p className="font-medium">{invite ? t("invited") : t("title")}</p>
          <p className="mt-1">{why}</p>
          <p className="mt-1.5 text-soft">{t("privacy")}</p>
          {open === "code" ? (
            <form onSubmit={submit} className="mt-3">
              <label htmlFor={field} className="font-medium">
                {t("code")}
              </label>
              <div className="mt-1.5 flex gap-2">
                <input
                  id={field}
                  value={typed}
                  onChange={({ target }) => setTyped(target.value.toUpperCase())}
                  autoFocus
                  maxLength={9}
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  aria-invalid={wrong}
                  aria-describedby={wrong ? `${field}-erro` : undefined}
                  className="h-11.5 w-36 min-w-0 flex-1 rounded-full border border-quiet bg-page px-4 text-lg tracking-[0.15em]"
                />
                <button type="submit" className="button button-primary">
                  {t("enter")}
                </button>
              </div>
              {wrong && (
                <p role="alert" id={`${field}-erro`} className="mt-1.5">
                  {t("codeBad")}
                </p>
              )}
              <button type="button" onClick={() => setAsked(invite ? "card" : "closed")} className="button mt-2 min-h-11 px-4 hover:bg-surface">
                {t("cancel")}
              </button>
            </form>
          ) : (
            <div className="mt-3.5 flex flex-wrap gap-2">
              <button type="button" onClick={() => (invite ? pair.join({ room: invite }) : pair.open())} className="button button-primary min-h-11 px-4.5">
                {t(invite ? "enter" : "make")}
              </button>
              {!invite && (
                <button type="button" onClick={() => setAsked("code")} className="button button-quiet min-h-11 px-4.5">
                  {t("have")}
                </button>
              )}
              <button type="button" onClick={close} className="button min-h-11 px-4.5 hover:bg-surface">
                {t("close")}
              </button>
            </div>
          )}
        </>
      )}
      {(state === "opening" || state === "meeting") && (
        <p role="status" className="flex items-center gap-2 font-medium">
          {spinner}
          {t(state)}
        </p>
      )}
      {state === "waiting" && view.room && (
        <div className="flex items-center gap-4">
          <Qr text={inviteOf(view.room)} label={t("qr")} />
          <div className="min-w-0">
            <p role="status" className="sr-only">
              {t("waiting")}
            </p>
            <p>{t("scan")}</p>
            <p className="mt-2 text-soft">{t("orType")}</p>
            {view.code && (
              <p data-code={view.code} className="mt-0.5 whitespace-nowrap text-2xl font-medium tracking-[0.08em] max-sm:text-xl">
                <span aria-hidden>
                  {view.code.slice(0, 3)} {view.code.slice(3)}
                </span>
                <span className="sr-only">{t("spell", { code: [...view.code].join(" ") })}</span>
              </p>
            )}
          </div>
        </div>
      )}
      {ended && (
        <p role="status" className="font-medium">
          {state === "alone" ? t("alone") : t("why", { why: view.why ?? "other" })}
        </p>
      )}
      {state !== "off" && (
        <div className="mt-3 flex flex-wrap gap-2">
          {state === "waiting" && (
            <button type="button" onClick={() => void send()} className="button button-quiet min-h-11 px-4.5">
              <Link2 aria-hidden className="size-4.5" />
              <span aria-live="polite">{t(copied ? "copied" : canShare ? "share" : "copy")}</span>
            </button>
          )}
          {ended && (
            <button type="button" onClick={pair.open} className="button button-primary min-h-11 px-4.5">
              {t("again")}
            </button>
          )}
          <button type="button" onClick={close} className="button min-h-11 px-4.5 hover:bg-surface">
            {t(ended ? "back" : "cancel")}
          </button>
        </div>
      )}
    </section>
  );
}
