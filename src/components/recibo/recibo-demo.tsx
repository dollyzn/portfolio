"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { useReducedMotion } from "@/lib/pipo/use-awake";
import { FIELDS, PROOFS, read, rowsOf, type Field, type Reading } from "@/lib/recibo/read";
import { cn } from "@/lib/utils";

const STEP = 420;
const LABELS = new Set(["Valor", "Tipo", "Nome", "CPF", "CNPJ", "Chave Pix"]);
const SECTIONS = new Set(["Destino", "Origem"]);

/**
 * O caminho do comprovante ao recibo, com a mesma leitura do app. Cada valor
 * achado acende na folha e voa para o lugar dele no recibo.
 */
export function ReciboDemo() {
  const t = useTranslations("demos.recibo");
  const id = useId();
  const still = useReducedMotion();
  const papers = useRef<HTMLDivElement>(null);
  const [sample, setSample] = useState(0);
  /** Quantos campos já chegaram. `null`: ninguém pediu a leitura ainda. */
  const [step, setStep] = useState<number | null>(null);
  const [what, setWhat] = useState<string>(t("what.0"));

  const cells = PROOFS[sample];
  const reading = read(cells);
  const order = FIELDS.filter((field) => reading[field]);
  const arrived = new Set(order.slice(0, step ?? 0));
  const done = step === order.length;
  const busy = step !== null && !done;

  useEffect(() => {
    if (!busy) return;
    const timer = setTimeout(() => setStep(step + 1), STEP);
    return () => clearTimeout(timer);
  }, [busy, step]);

  // O valor sai de onde estava na folha.
  const landed = step ? order[step - 1] : undefined;
  useLayoutEffect(() => {
    if (!landed || still) return;
    const find = (side: string) => papers.current?.querySelector(`[data-${side}="${landed}"]`);
    const [from, to] = [find("from")?.getBoundingClientRect(), find("to")];
    if (!from || !to) return;
    const end = to.getBoundingClientRect();
    to.animate([{ transform: `translate(${from.left - end.left}px, ${from.top - end.top}px) scale(${from.height / end.height})` }, { transform: "none" }], { duration: 620, easing: "cubic-bezier(0.16, 1, 0.3, 1)" });
  }, [landed, still]);

  const start = () => {
    if (busy) return;
    const next = done ? (sample + 1) % PROOFS.length : sample;
    setSample(next);
    setWhat(t(`what.${next as 0 | 1}`));
    setStep(still ? FIELDS.filter((field) => read(PROOFS[next])[field]).length : 0);
  };

  const says = step === null ? "ready" : busy ? "reading" : reading.receiverId ? "found" : "hidden";

  return (
    <div role="group" aria-label={t("name")} className="rounded-3xl bg-surface p-3.5 sm:p-7">
      <div ref={papers} className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:gap-7">
        <Proof rows={rowsOf(cells)} reading={reading} arrived={arrived} label={t("proof")} />
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3 lg:order-3 lg:col-span-2">
          <button type="button" aria-disabled={busy} onClick={start} className="button bg-[#0b6b61] text-white hover:brightness-110 max-sm:w-full max-sm:px-3">
            {t(step === null ? "read" : busy ? "busy" : "again")}
          </button>
          <p role="status" className="min-w-0 flex-1 basis-64 text-[0.9375rem] text-soft max-sm:min-h-[4.5rem]">
            {t(`says.${says}`)}
          </p>
        </div>
        <Receipt reading={reading} arrived={arrived} done={done} what={what} label={t("receipt")} />
      </div>
      <div className="mt-5 grid items-end gap-x-7 gap-y-3 border-t pt-5 lg:grid-cols-2">
        <p className="text-sm text-soft">{t("note")}</p>
        <div>
          <label htmlFor={id} className="text-[0.9375rem]">
            {t("whatLabel")}
          </label>
          <input id={id} value={what} maxLength={60} onChange={(event) => setWhat(event.target.value)} className="field mt-1.5" />
        </div>
      </div>
    </div>
  );
}

function Proof({ rows, reading, arrived, label }: { rows: ReturnType<typeof rowsOf>; reading: Reading; arrived: Set<Field>; label: string }) {
  const fieldOf = new Map(FIELDS.flatMap((field) => (reading[field] ? [[reading[field].from, field] as const] : [])));
  return (
    <figure lang="pt-BR" aria-label={label} className="paper p-4.5 sm:p-7">
      <p className="mb-4 flex justify-between gap-3 border-b pb-3 font-mono text-xs text-soft max-[24rem]:text-[0.6875rem] max-[24rem]:tracking-tighter">
        comprovante.pdf <span>EXEMPLO</span>
      </p>
      <dl className="grid grid-cols-[minmax(0,1fr)_max-content] gap-x-4 max-[24rem]:gap-x-2.5 sm:grid-cols-2">
        {rows.map((row) =>
          row.map((cell) => {
            const field = fieldOf.get(cell);
            const Tag = LABELS.has(cell.text) ? "dt" : "dd";
            return (
              <Tag
                key={`${cell.x}-${cell.y}`}
                className={cn(
                  "min-w-0 leading-snug",
                  row.length === 1 && !LABELS.has(cell.text) && cell.y > 690 && "col-span-2",
                  LABELS.has(cell.text) ? "mt-2.5 text-xs text-soft" : "text-[0.9375rem] max-[24rem]:text-[0.8125rem]",
                  cell.x > 200 && "whitespace-nowrap max-[24rem]:text-xs max-[24rem]:tracking-tight",
                  row.length === 1 && cell.y < 690 && "col-start-1 col-span-2",
                  SECTIONS.has(cell.text) && "mt-4 border-t pt-3 font-medium",
                  cell.y === rows[0][0].y && "text-base font-medium sm:text-lg",
                )}
              >
                <span data-from={field} className={cn("-mx-1 inline-block rounded px-1 transition-colors duration-300", field && arrived.has(field) && "bg-[#0b6b61]/14 text-[#075048]")}>
                  {cell.text}
                </span>
              </Tag>
            );
          }),
        )}
      </dl>
    </figure>
  );
}

function Receipt({ reading, arrived, done, what, label }: { reading: Reading; arrived: Set<Field>; done: boolean; what: string; label: string }) {
  const value = (field: Field, className?: string) =>
    arrived.has(field) ? (
      <span data-to={field} className={cn("relative z-2 inline-block origin-top-left", className)}>
        {reading[field]!.text}
      </span>
    ) : done ? (
      <span className="pop-in inline-block text-[#9a4a10]">a completar</span>
    ) : (
      <span className={cn("inline-block w-28 max-w-full rounded bg-(--line) text-transparent select-none", className)} aria-hidden>
        –
      </span>
    );
  return (
    <figure lang="pt-BR" aria-label={label} className="paper flex flex-col p-4.5 lg:order-2 sm:p-7">
      <div className="flex items-start gap-3">
        <span className="grid size-9 flex-none place-items-center rounded-xl bg-[#0b6b61] text-white">
          <Check aria-hidden className="size-4.5" />
        </span>
        <p className="leading-tight">
          <span className="block font-medium">Recibo de pagamento</span>
          <span className="mt-0.5 block text-sm text-soft">{value("moment")}</span>
        </p>
      </div>
      <p className="mt-5 text-xs font-medium text-[#0b6b61]">Valor recebido</p>
      <p className="mt-0.5 text-3xl font-medium tracking-tight tabular-nums sm:text-4xl">{value("amount")}</p>
      <dl className="mt-5 grid border-y text-[0.9375rem] leading-snug sm:grid-cols-2">
        {(["payer", "receiver"] as const).map((who, at) => (
          <div key={who} className={cn("min-w-0 py-3.5", at === 0 ? "sm:pr-3" : "max-sm:border-t sm:border-l sm:pl-4")}>
            <dt className="mb-1 text-xs font-medium text-[#0b6b61]">{at === 0 ? "Pago por" : "Recebido por"}</dt>
            <dd>{value(who, "font-medium")}</dd>
            <dd className="mt-0.5 text-sm text-soft">{value(`${who}Id`)}</dd>
          </div>
        ))}
      </dl>
      <div className="border-b py-3.5">
        <p className="mb-1 text-xs font-medium text-[#0b6b61]">Serviços e produtos</p>
        <p className="flex min-h-6 items-baseline justify-between gap-4 text-[0.9375rem] max-[24rem]:text-[0.8125rem]">
          <span className="min-w-0 font-medium [overflow-wrap:break-word]">{done && (what.trim() || <span className="font-normal text-[#9a4a10]">a completar</span>)}</span>
          {done && <span className="pop-in flex-none tabular-nums">{reading.amount!.text}</span>}
        </p>
      </div>
      <div className="mt-auto pt-12">
        <p className="max-w-64 border-t border-ink pt-2 text-sm leading-snug">
          <span className="block min-h-5 font-medium">{done && reading.receiver!.text}</span>
          <span className="text-soft">Espaço para a assinatura do Gov.br</span>
        </p>
      </div>
    </figure>
  );
}
