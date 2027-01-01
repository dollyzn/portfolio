"use client";

import { useEffect, useId, useState, useSyncExternalStore, type FormEvent } from "react";
import dynamic from "next/dynamic";
import { Link2, LoaderCircle, Plus, Smartphone, Unplug } from "lucide-react";
import { useTranslations } from "next-intl";
import { Qr } from "@/components/lab/pairing";
import type { Ring } from "@/components/lab/use-crowd";
import { inviteOf } from "@/components/lab/use-link";
import { diagnosing } from "@/lab/audio/vitals";
import { readCode, seatsOf } from "@/lab/link/protocol";

const CrowdVitals = dynamic(() => import("./crowd-vitals"), { ssr: false });
const noop = () => () => {};

/** O convite para uma roda de aparelhos. Continua à mão depois que ela começa: sempre cabe mais um, até encher. */
export function Gathering<M>({ ring, toy, why }: { ring: Ring<M>; toy: string; why: string }) {
  const t = useTranslations("lab.pair");
  const g = useTranslations("lab.crowd");
  const field = useId();
  const { view, invite } = ring;
  const { state, mates } = view;
  const [asked, setAsked] = useState<"card" | "code" | "closed" | null>(null);
  /** Com a roda formada, o convite só aparece a pedido. */
  const [more, setMore] = useState(false);
  const [typed, setTyped] = useState("");
  const [wrong, setWrong] = useState(false);
  const [copied, setCopied] = useState(false);
  const watched = useSyncExternalStore(noop, diagnosing, () => false);
  const open = asked ?? (invite ? "card" : "closed");
  const canShare = typeof navigator.share === "function" && matchMedia("(pointer: coarse)").matches;
  const met = state === "in" && mates.length > 0;
  const full = mates.length + 1 >= seatsOf(toy);

  useEffect(() => {
    if (!met) return;
    document.documentElement.dataset.labLinked = "";
    return () => void delete document.documentElement.dataset.labLinked;
  }, [met]);

  const close = () => {
    ring.leave();
    setAsked("closed");
    setMore(false);
    setTyped("");
    setWrong(false);
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const code = readCode(typed);
    setWrong(!code);
    if (code) ring.join({ code });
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
  const vitals = watched && state !== "off" && <CrowdVitals read={ring.read} />;
  const spinner = <LoaderCircle aria-hidden className="size-4.5 shrink-0 motion-safe:animate-spin" />;
  const call = (
    <div className="flex items-center gap-4">
      {view.room && <Qr text={inviteOf(view.room)} label={t("qr")} />}
      <div className="min-w-0">
        <p>{g("scan")}</p>
        {view.code && (
          <>
            <p className="mt-2 text-soft">{t("orType")}</p>
            <p data-code={view.code} className="mt-0.5 whitespace-nowrap text-2xl font-medium tracking-[0.08em] max-sm:text-xl">
              <span aria-hidden>
                {view.code.slice(0, 3)} {view.code.slice(3)}
              </span>
              <span className="sr-only">{t("spell", { code: [...view.code].join(" ") })}</span>
            </p>
          </>
        )}
      </div>
    </div>
  );
  const share = (
    <button type="button" onClick={() => void send()} className="button button-quiet min-h-11 px-4.5">
      <Link2 aria-hidden className="size-4.5" />
      <span aria-live="polite">{t(copied ? "copied" : canShare ? "share" : "copy")}</span>
    </button>
  );

  if (met) {
    const lost = mates.some(({ path }) => !path);
    return (
      <>
        {vitals}
        {more && !full && (
          <section aria-label={g("title")} className="w-[25rem] max-w-full rounded-3xl border border-line bg-raised p-4.5 text-[0.9375rem] leading-snug">
            {call}
            <div className="mt-3 flex flex-wrap gap-2">
              {share}
              <button type="button" onClick={() => setMore(false)} className="button min-h-11 px-4.5 hover:bg-surface">
                {g("hide")}
              </button>
            </div>
          </section>
        )}
        <div data-ring={mates.length + 1} className="flex max-w-full flex-wrap items-center gap-x-1 rounded-3xl border border-line bg-raised py-1 pl-4 pr-1 text-[0.9375rem]">
          <p role="status" className="mr-2 flex items-center gap-2">
            {lost ? spinner : <Smartphone aria-hidden className="size-4.5 text-accent" />}
            {lost ? g("away") : g("count", { count: mates.length + 1 })}
          </p>
          {!full && !more && (
            <button type="button" onClick={() => setMore(true)} className="button min-h-11 px-4 hover:bg-surface">
              <Plus aria-hidden className="size-4.5" />
              {g("more")}
            </button>
          )}
          <button type="button" onClick={close} className="button min-h-11 px-4 hover:bg-surface">
            <Unplug aria-hidden className="size-4.5" />
            {g("leave")}
          </button>
        </div>
      </>
    );
  }
  if (state === "off" && open === "closed")
    return (
      <button type="button" onClick={() => setAsked("card")} className="button button-quiet text-[0.9375rem]">
        <Smartphone aria-hidden className="size-4.5" />
        {g("use")}
      </button>
    );

  return (
    <section aria-label={g("title")} data-pairing={state} className="w-[25rem] max-w-full rounded-3xl border border-line bg-raised p-4.5 text-[0.9375rem] leading-snug">
      {vitals}
      {state === "off" && (
        <>
          <p className="font-medium">{invite ? t("invited") : g("title")}</p>
          <p className="mt-1">{why}</p>
          <p className="mt-1.5 text-soft">{g("privacy")}</p>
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
              <button type="button" onClick={() => (invite ? ring.join({ room: invite }) : ring.open())} className="button button-primary min-h-11 px-4.5">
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
      {state === "opening" && (
        <p role="status" className="flex items-center gap-2 font-medium">
          {spinner}
          {t("opening")}
        </p>
      )}
      {state === "in" && (
        <>
          <p role="status" className="sr-only">
            {g("waiting")}
          </p>
          {call}
        </>
      )}
      {state === "over" && (
        <p role="status" className="font-medium">
          {view.why === "full" ? g("full") : t("why", { why: view.why ?? "other" })}
        </p>
      )}
      {state !== "off" && (
        <div className="mt-3 flex flex-wrap gap-2">
          {state === "in" && share}
          {state === "over" && (
            <button type="button" onClick={ring.open} className="button button-primary min-h-11 px-4.5">
              {t("again")}
            </button>
          )}
          <button type="button" onClick={close} className="button min-h-11 px-4.5 hover:bg-surface">
            {state === "over" ? g("alone") : t("cancel")}
          </button>
        </div>
      )}
    </section>
  );
}
