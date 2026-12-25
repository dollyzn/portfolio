"use client";

import Image from "next/image";
import { useEffect, useId, useRef, useState } from "react";
import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { MotionButton } from "@/components/home/motion-button";
import { Change } from "@/components/pipo/pipo-stage";
import { BRAND, CounterScene, KitchenScene, PhoneScene, QueueScene, StockScene, useMoney } from "@/components/pipo/tour-scenes";
import { Walker } from "@/components/pipo/walker";
import { Modal } from "@/components/ui/modal";
import type { Screen } from "@/content";
import { readingTime, type Mood } from "@/lib/pipo/story";
import { FIRST, FLAVORS, NUMBER, STOPS, total, type Order } from "@/lib/pipo/tour";
import { useAwake } from "@/lib/pipo/use-awake";
import { cn } from "@/lib/utils";

/** O tempo da maquininha. */
const PAYING = 1900;
const LAST = STOPS.length - 1;

const MOODS = { phone: "happy", due: "speaking", paying: "searching", paid: "happy", queue: "speaking", kitchen: "working", stock: "listening", approved: "happy", declined: "speaking" } satisfies Record<string, Mood>;

/**
 * O pedido 12, do celular ao estoque, com o Pipo de guia. Um botão só leva
 * tudo adiante; as etapas também abrem direto. Cada parada tem a tela real a
 * um clique.
 */
export function PipoTour({ screens }: { screens: Screen[] }) {
  const t = useTranslations("demos.tour");
  const home = useTranslations("home");
  const money = useMoney();
  const ref = useRef<HTMLDivElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const awake = useAwake(ref);
  const [at, setAt] = useState(0);
  const [order, setOrder] = useState(FIRST);
  const [pay, setPay] = useState<"due" | "paying" | "paid">("due");
  const [answer, setAnswer] = useState<"approved" | "declined" | null>(null);

  const stop = STOPS[at];
  const now = stop === "counter" ? pay : stop === "stock" ? (answer ?? stop) : stop;
  const line = t(`say.${now}`);

  useEffect(() => {
    if (pay !== "paying") return;
    const timer = setTimeout(() => setPay("paid"), PAYING);
    return () => clearTimeout(timer);
  }, [pay]);

  // Falou, descansou. Só fica de ouvido em pé enquanto espera uma resposta.
  const [rested, setRested] = useState<string | null>(null);
  useEffect(() => {
    if (now === "stock" || now === "paying") return;
    const timer = setTimeout(() => setRested(now), readingTime(line));
    return () => clearTimeout(timer);
  }, [now, line]);
  const mood = rested === now ? "idle" : MOODS[now];

  const go = (to: number) => {
    setAt(to);
    setRested(null);
    // Pulou o balcão: já veio pago.
    setPay(to > 1 ? "paid" : "due");
    setAnswer(null);
  };
  const forward = () => {
    if (now === "due") return setPay("paying");
    if (now === "paying") return;
    if (now === "stock") return setAnswer("approved");
    if (at < LAST) return go(at + 1);
    setOrder(FIRST);
    go(0);
  };

  const action = answer ? "again" : (now as "phone" | "due" | "paying" | "paid" | "queue" | "kitchen" | "stock");
  const status = now === "paying" ? "due" : answer ? "stock" : (now as "phone" | "due" | "paid" | "queue" | "kitchen" | "stock");
  const left = at < 3;
  const middle = `${((at + 0.5) / STOPS.length) * 100}cqw`;
  const spot = `clamp(0px, ${middle} - var(--size) / 2, 100cqw - var(--size))`;

  return (
    <div ref={ref} role="group" aria-label={t("name")} className="rounded-3xl bg-surface p-3.5 sm:p-7">
      <p role="status" className="sr-only">
        {line}
      </p>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-8">
        <Ticket order={order} status={t(`status.${status}`)} value={money(total(order))} />
        <div key={stop} className="pop-in grid min-h-[22.5rem] grid-cols-1 items-center sm:min-h-[19.5rem]">
          {stop === "phone" && <PhoneScene order={order} onOrder={setOrder} />}
          {stop === "counter" && <CounterScene order={order} pay={pay} />}
          {stop === "queue" && <QueueScene order={order} />}
          {stop === "kitchen" && <KitchenScene order={order} />}
          {stop === "stock" && <StockScene order={order} restocked={answer === "approved"} />}
        </div>
      </div>

      <div
        className="@container relative mt-4 flex flex-col [--size:4.5rem] md:h-32 md:justify-end md:[--size:6rem]"
        style={{ "--left": `calc(${spot} + var(--size) + 0.75rem)`, "--right": `calc(100cqw - ${spot} + 0.75rem)` } as React.CSSProperties}
      >
        {/* No celular a fala fica por cima dele, de ponta a ponta. */}
        <div className={cn("flex min-h-24 items-end md:absolute md:inset-y-0 md:items-center", left ? "md:left-(--left) md:right-0" : "md:left-0 md:right-(--right) md:justify-end")}>
          <div key={now} aria-hidden className={cn("pop-in rounded-2xl border bg-raised px-3.5 py-2.5 leading-snug max-md:w-full md:max-w-96", left ? "md:rounded-bl-sm" : "md:rounded-br-sm")} style={{ transitionDelay: at > 0 && !["paying", "paid", "approved", "declined"].includes(now) ? "500ms" : undefined }}>
            <p className="text-[0.9375rem] md:text-base">{line}</p>
            {now === "stock" && <Change className="mt-1.5 text-sm" />}
          </div>
        </div>
        <Walker left={spot} spot={at} mood={mood} awake={awake} size={96} scale="scale-75 md:scale-100" className="mt-1.5" />
      </div>

      <ol aria-label={t("steps")} className="mt-1 grid grid-cols-5">
        {STOPS.map((id, index) => (
          <li key={id} className="relative">
            {/* O caminho até aqui. */}
            <span aria-hidden className={cn("absolute top-0 h-0.5 bg-line", index === 0 ? "left-1/2 right-0" : index === LAST ? "left-0 right-1/2" : "inset-x-0")} />
            <span aria-hidden className={cn("absolute left-0 top-0 h-0.5 w-full origin-left bg-[#c2661f] transition-transform duration-700", index === 0 && "hidden", index <= at ? "scale-x-50" : "scale-x-0")} />
            <span aria-hidden className={cn("absolute left-1/2 top-0 h-0.5 w-1/2 origin-left bg-[#c2661f] transition-transform duration-700", index < at ? "scale-x-100" : "scale-x-0")} />
            <button
              type="button"
              aria-current={index === at ? "step" : undefined}
              onClick={() => go(index)}
              className={cn("relative flex min-h-11 w-full flex-col items-center rounded-lg pt-3 text-xs max-[22rem]:text-[0.6875rem] max-[22rem]:tracking-tighter sm:text-[0.9375rem]", index === at ? "font-medium" : "text-soft hover:text-ink")}
            >
              <span aria-hidden className={cn("absolute -top-[5px] size-3 rounded-full border-2 transition-colors duration-500", index <= at ? "border-[#c2661f] bg-[#c2661f]" : "border-quiet bg-surface")} />
              {t(`stop.${id}`)}
            </button>
          </li>
        ))}
      </ol>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button ref={next} type="button" aria-disabled={now === "paying"} onClick={forward} className={cn("button whitespace-nowrap hover:brightness-110 max-sm:flex-1 max-sm:px-4", BRAND)}>
          {t(`do.${action}`)}
        </button>
        {now === "stock" ? (
          <button
            type="button"
            className="button button-quiet max-sm:px-4"
            onClick={() => {
              setAnswer("declined");
              // Este botão some com a resposta: o foco passa para o do lado.
              next.current?.focus({ preventScroll: true });
            }}
          >
            {t("decline")}
          </button>
        ) : (
          at > 0 && !answer && (
            <button
              type="button"
              className="button button-quiet max-sm:px-4"
              onClick={() => {
                if (at === 1) next.current?.focus({ preventScroll: true });
                go(at - 1);
              }}
            >
              {t("back")}
            </button>
          )
        )}
        <span className="flex items-center gap-1 max-sm:w-full max-sm:justify-between sm:ml-auto">
          <RealScreen screen={screens[at]} />
          <MotionButton pause={home("pause")} play={home("play")} />
        </span>
      </div>
      <p className="mt-3 text-sm text-soft">{t("note")}</p>
    </div>
  );
}

/** O pedido na mão do visitante, em todas as paradas. No celular, uma linha. */
function Ticket({ order, status, value }: { order: Order; status: string; value: string }) {
  const t = useTranslations("demos.tour");
  return (
    <div className="flex items-center gap-x-2.5 rounded-2xl border bg-raised px-4 py-2.5 lg:flex-col lg:items-stretch lg:self-center lg:p-5">
      <p className="flex-none font-medium lg:text-lg">{t("order", { number: NUMBER })}</p>
      <p key={status} className="pop-in truncate text-[0.9375rem] text-soft max-[22rem]:hidden">
        {status}
      </p>
      <ul className="mt-4 grid gap-1 border-t border-dashed pt-4 max-lg:hidden">
        {FLAVORS.filter((flavor) => order[flavor] > 0).map((flavor) => (
          <li key={flavor} className="tabular-nums">
            {order[flavor]}× {t(`flavor.${flavor}`)}
          </li>
        ))}
      </ul>
      <p className="ml-auto flex-none font-medium tabular-nums lg:ml-0 lg:mt-4 lg:border-t lg:border-dashed lg:pt-4 lg:text-xl">{value}</p>
    </div>
  );
}

/** A prova: o print da tela de verdade desta etapa. */
function RealScreen({ screen }: { screen: Screen }) {
  const t = useTranslations("demos.tour");
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  return (
    <>
      <button type="button" className="link min-h-11 px-2 text-[0.9375rem]" onClick={() => dialog.current?.showModal()}>
        {t("real")}
      </button>
      <Modal ref={dialog} labelledBy={id} className="w-[min(62rem,calc(100vw-1.5rem))]">
        <div className="flex items-center justify-between gap-4 py-2.5 pl-5 pr-2.5">
          <h2 id={id} className="text-lg">
            {screen.tab}
          </h2>
          <button type="button" className="icon-button" onClick={() => dialog.current?.close()}>
            <X aria-hidden className="size-5" />
            <span className="sr-only">{t("close")}</span>
          </button>
        </div>
        {/* No celular a tela rola de lado: encolhida, não daria para ler. */}
        <div tabIndex={0} role="group" aria-labelledby={id} className="max-h-[calc(100dvh-7rem)] overflow-auto border-t">
          {(["light", "dark"] as const).map((theme) => (
            <Image key={theme} src={`/react-menu/${screen.image}-${theme}.webp`} alt={screen.alt} width={970} height={700} loading="lazy" className={cn("h-auto w-full min-w-[40rem]", theme === "light" ? "theme-light" : "theme-dark")} />
          ))}
        </div>
      </Modal>
    </>
  );
}
