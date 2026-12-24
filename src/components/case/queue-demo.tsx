"use client";

import { useId, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { buildProductionQueue, MAX_KITCHEN_LOOKAHEAD, type PendingUnit } from "@/lib/kitchen/production-queue";

const FLAVORS = ["carne", "queijo", "frango", "calabresa"] as const;
type Flavor = (typeof FLAVORS)[number];

const TINT: Record<Flavor, string> = {
  carne: "bg-[#f3d3c1] text-[#4a200c] dark:bg-[#4a2412] dark:text-[#f8d9c8]",
  queijo: "bg-[#fbe9a5] text-[#4a3800] dark:bg-[#463808] dark:text-[#fbe9a5]",
  frango: "bg-[#f5e1c4] text-[#4b3212] dark:bg-[#43331a] dark:text-[#f5e1c4]",
  calabresa: "bg-[#f8c7c1] text-[#5c120b] dark:bg-[#541a15] dark:text-[#f8c7c1]",
};

type Ticket = { number: number; flavors: Flavor[] };

const START: Ticket[] = [
  { number: 1, flavors: ["carne", "queijo"] },
  { number: 2, flavors: ["frango"] },
  { number: 3, flavors: ["carne"] },
  { number: 4, flavors: ["queijo", "queijo"] },
  { number: 5, flavors: ["calabresa"] },
  { number: 6, flavors: ["carne", "frango"] },
];

const pick = () => FLAVORS[Math.floor(Math.random() * FLAVORS.length)];
const shuffled = (): Ticket[] =>
  START.map(({ number }) => ({ number, flavors: Array.from({ length: 1 + Math.floor(Math.random() * 2) }, pick) }));

const toUnits = (tickets: Ticket[]): PendingUnit[] =>
  tickets.flatMap((ticket, orderIndex) =>
    ticket.flavors.map((flavor, at) => ({
      orderId: `o${ticket.number}`,
      orderNumber: ticket.number,
      orderIndex,
      lineId: ticket.number * 10 + at,
      itemId: flavor,
      name: flavor,
      addons: [],
      notes: null,
      remaining: 1,
    })),
  );

export function QueueDemo() {
  const t = useTranslations("demos.queue");
  const names = useTranslations("demos.queue.flavors");
  const format = useFormatter();
  const id = useId();
  const [tickets, setTickets] = useState(START);
  const [lookahead, setLookahead] = useState(3);
  const units = toUnits(tickets);
  const batches = buildProductionQueue(units, lookahead);

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-5">
        <div className="w-full max-w-sm">
          <label htmlFor={id} className="font-semibold">
            {t("lookahead")} <output htmlFor={id}>{t("orders", { count: lookahead })}</output>
          </label>
          <input
            id={id}
            type="range"
            min={0}
            max={MAX_KITCHEN_LOOKAHEAD}
            value={lookahead}
            aria-valuetext={t("orders", { count: lookahead })}
            onChange={(event) => setLookahead(Number(event.target.value))}
            className="mt-2 h-8 w-full accent-accent"
          />
        </div>
        <button type="button" className="button button-quiet" onClick={() => setTickets(shuffled())}>
          {t("shuffle")}
        </button>
      </div>
      <div className="mt-6 grid gap-8 md:grid-cols-2">
        <div>
          <h3 className="text-lg">{t("incoming")}</h3>
          <ol className="mt-3 grid gap-2">
            {tickets.map((ticket) => (
              <li key={ticket.number} className="flex flex-wrap items-center gap-2 rounded-xl bg-raised px-4 py-2.5">
                <span className="mr-auto font-semibold">{t("order", { number: ticket.number })}</span>
                {ticket.flavors.map((flavor, at) => (
                  <span key={at} className={`rounded-lg px-2.5 py-0.5 font-medium ${TINT[flavor]}`}>
                    {names(flavor)}
                  </span>
                ))}
              </li>
            ))}
          </ol>
        </div>
        <div>
          <h3 className="text-lg">{t("batches")}</h3>
          <ol className="mt-3 grid gap-2">
            {batches.map((batch) => (
              <li
                key={`${batch.key}-${batch.units[0].lineId}`}
                className={`pop-in flex items-baseline justify-between gap-4 rounded-xl px-4 py-2.5 ${TINT[batch.name as Flavor]}`}
              >
                <span className="text-xl font-semibold">
                  {batch.quantity}× {names(batch.name as Flavor)}
                </span>
                <span>{format.list([...new Set(batch.units.map((unit) => `#${unit.orderNumber}`))])}</span>
              </li>
            ))}
          </ol>
          <p role="status" className="mt-3 font-semibold">
            {t("summary", { count: batches.length, units: units.length })}
          </p>
        </div>
      </div>
    </div>
  );
}
